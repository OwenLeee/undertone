import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHARACTERS } from "@/characters/characters";
import { ClaudeUnavailable, type Usage } from "@/server/chat/claude";
import { liveConfig } from "@/server/chat/config";
import { createLimits, StoreUnavailable } from "@/server/chat/limits";
import { CANNOT_ANSWER, writtenAnswer } from "@/server/chat/scripted";
import { openLimits, readReply, says, SECRET, testChat } from "../support/chat";

const question = CHARACTERS.caleb.questions[2];
const answer = writtenAnswer("caleb", question)!;
const ask = { character: "caleb", messages: [says(question)] };

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

/** A store that behaves badly in a chosen way. */
async function badStore(listener: RequestListener) {
  const server = createServer(listener);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return createLimits({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, token: "t", timeoutMs: 150 });
}

const json = (body: unknown, status = 200): RequestListener => (_, response) => {
  response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
};

describe("without a working store, Claude is never called", () => {
  it.each<[string, RequestListener]>([
    ["hangs", () => {}],
    ["answers with an error", json({ error: "ERR max requests limit exceeded" }, 400)],
    ["is broken", json("nope", 500)],
    ["answers with nonsense", json({ result: "Aborted" })],
    ["answers with nothing", json({ result: null })],
    ["drops the connection", (request) => request.socket.destroy()],
  ])("when the store %s", async (_, listener) => {
    const chat = testChat({ limits: await badStore(listener) });
    const response = await chat.post(ask);
    expect(response.status).toBe(200);
    expect(await readReply(response)).toMatchObject({ mode: "scripted", why: "failed", reply: answer });
    expect(chat.calls).toHaveLength(0);
    expect(chat.logs[0]).toMatchObject({ result: "store_down" });
  });

  it("when the store is switched off", async () => {
    const limits = createLimits({ url: "http://127.0.0.1:9", token: "t", timeoutMs: 150 });
    const chat = testChat({ limits });
    expect(await readReply(await chat.post(ask))).toMatchObject({ mode: "scripted" });
    expect(chat.calls).toHaveLength(0);
  });

  it("when only the spending check fails", async () => {
    const limits = { ...openLimits(), reserve: () => Promise.reject(new StoreUnavailable()) };
    const chat = testChat({ limits });
    expect(await readReply(await chat.post(ask))).toMatchObject({ mode: "scripted" });
    expect(chat.calls).toHaveLength(0);
  });

  it.each([["a word", "OK"], ["nothing", null], ["another number", 2], ["a list", [1]]])(
    "when the spending check answers with %s",
    async (_, result) => {
      const { reserve } = await badStore(json({ result }));
      await expect(reserve(1, 0)).rejects.toBeInstanceOf(StoreUnavailable);
      const chat = testChat({ limits: { ...openLimits(), reserve } });
      expect(await readReply(await chat.post(ask))).toMatchObject({ mode: "scripted", why: "failed" });
      expect(chat.calls).toHaveLength(0);
    },
  );

  it.each([[[null, null]], [[0]], [[true, true]], [[[1], [2]]], [[0.5, 30]], [[30, 30]], [[29, 60]], [[29, "30"]]])(
    "when a message limit answers %j",
    async (result) => {
      const { countMessage } = await badStore(json({ result }));
      await expect(countMessage("someone")).rejects.toBeInstanceOf(StoreUnavailable);
    },
  );

  it.each([[[null, 60]], [[-5, 60]], [[0.5, 60]], [[1, 30]], [[0, 60]]])("when only the daily limit answers oddly, with %j", async (result) => {
    const { countMessage } = await badStore((request, response) => {
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => json({ result: body.includes(":day:") ? result : [29, 30] })(request, response));
    });
    await expect(countMessage("someone")).rejects.toBeInstanceOf(StoreUnavailable);
  });

  it("gives up on a spending check that never answers", async () => {
    const limits = await badStore(() => {});
    await expect(limits.reserve(1, 0)).rejects.toBeInstanceOf(StoreUnavailable);
  }, 1000);

  it("treats the rate-limit library's let-through on timeout as the store being down", async () => {
    const limits = await badStore(() => {});
    await expect(limits.countMessage("someone")).rejects.toBeInstanceOf(StoreUnavailable);
  });
});

describe("live chat is off unless everything is set", () => {
  const env = {
    NODE_ENV: "test",
    ANTHROPIC_API_KEY: "k",
    UPSTASH_REDIS_REST_URL: "https://store.invalid",
    UPSTASH_REDIS_REST_TOKEN: "t",
    CHAT_SIGNING_SECRET: SECRET,
  } as const;

  it("turns on with all four settings", () => expect(liveConfig(env)).not.toBeNull());

  it.each(["ANTHROPIC_API_KEY", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "CHAT_SIGNING_SECRET"])(
    "stays off without %s",
    (name) => expect(liveConfig({ ...env, [name]: " " })).toBeNull(),
  );

  it("stays off with a short signing secret", () =>
    expect(liveConfig({ ...env, CHAT_SIGNING_SECRET: "short" })).toBeNull());

  it("still chats from the written answers, with no secret at all", async () => {
    const chat = testChat({ live: null, secret: null });
    const first = await readReply(await chat.post(ask));
    expect(first).toEqual({ reply: answer, token: null, mode: "scripted", why: "offline" });
    const messages = [...ask.messages, { role: "assistant", content: first.reply }, says("Tell me anything")];
    expect(await readReply(await chat.post({ ...ask, messages }))).toMatchObject({ reply: CANNOT_ANSWER });
  });
});

describe("when Claude fails", () => {
  const failing = (billed: boolean) => {
    const settle = vi.fn(async () => {});
    const claude = () => Promise.reject(new ClaudeUnavailable("claude_529", billed));
    return { settle, chat: testChat({ limits: { ...openLimits(), settle }, claude }) };
  };

  it("uses a written answer and gives back money that was not spent", async () => {
    const { chat, settle } = failing(false);
    expect(await readReply(await chat.post(ask))).toMatchObject({ mode: "scripted", reply: answer });
    expect(settle).toHaveBeenCalledWith(expect.anything(), 0);
  });

  it("keeps the reservation when the call may have been billed", async () => {
    const { chat, settle } = failing(true);
    await chat.post(ask);
    expect(settle).not.toHaveBeenCalled();
  });

  it("hands typed words back instead of answering them, without saying why", async () => {
    const { chat } = failing(false);
    const response = await chat.post({ ...ask, messages: [says("Something of my own")] });
    expect(response.status).toBe(503);
    expect(await response.text()).toBe('{"error":"no_reply"}');
    expect(chat.logs).toEqual([{ at: expect.any(String), status: 503, character: "caleb", result: "claude_529" }]);
  });

  it("says the budget is used up when it is", async () => {
    const chat = testChat({ limits: { ...openLimits(), reserve: async () => null } });
    expect(await readReply(await chat.post(ask))).toMatchObject({ mode: "scripted", why: "budget" });
    expect(chat.calls).toHaveLength(0);
  });

  it("answers from the list, without blame or a refusal, when this address has used its day", async () => {
    const chat = testChat({ limits: { ...openLimits(), countMessage: async () => ({ allowed: false, why: "day_used" }) } });
    expect(await readReply(await chat.post(ask))).toMatchObject({ mode: "scripted", why: "day_used", reply: answer });
    const typed = await chat.post({ ...ask, messages: [says("Something of my own")] });
    expect(typed.status).toBe(200);
    expect(await readReply(typed)).toMatchObject({ why: "day_used", reply: CANNOT_ANSWER, token: expect.any(String) });
    expect(chat.calls).toHaveLength(0);
    expect(chat.logs[0]).toMatchObject({ result: "day_used", status: 200 });
  });

  it("can carry on live after a written answer, because both are signed", async () => {
    let up = false;
    const claude = async () => {
      if (!up) throw new ClaudeUnavailable("claude_529", false);
      return { text: "Back again.", usage: { inputTokens: 1, outputTokens: 1 } };
    };
    const chat = testChat({ claude });
    const first = await readReply(await chat.post(ask));
    up = true;
    const messages = [...ask.messages, { role: "assistant", content: first.reply }, says("Still there?")];
    const second = await readReply(await chat.post({ ...ask, messages, token: first.token }));
    expect(second).toMatchObject({ mode: "live", reply: "Back again." });
  });
});

describe("when Claude answers", () => {
  const answering = async (usage: Usage | null) => {
    const settle = vi.fn(async () => {});
    const chat = testChat({ limits: { ...openLimits(), settle }, claude: async () => ({ text: "Hi.", usage }) });
    expect(await readReply(await chat.post(ask))).toMatchObject({ mode: "live", reply: "Hi." });
    return settle;
  };

  it("replaces the reservation with the real cost", async () => {
    const settle = await answering({ inputTokens: 500, outputTokens: 20 });
    expect(settle).toHaveBeenCalledExactlyOnceWith(expect.anything(), 60_000);
  });

  it("keeps the reservation when the real cost is unknown", async () => {
    expect(await answering(null)).not.toHaveBeenCalled();
  });
});
