import { describe, expect, it } from "vitest";
import { converse, says, SECRET, testChat } from "../support/chat";

describe("earlier replies can't be forged", () => {
  async function started(now?: () => number) {
    const chat = testChat(now ? { now } : {});
    const talk = await converse(chat.post, "tess", ["Hello", "How are you?"]);
    const before = chat.calls.length;
    const next = (change: Partial<typeof talk>) => {
      const sent = { ...talk, ...change };
      return chat.post({ ...sent, messages: [...sent.messages, says("And then?")] });
    };
    return { chat, talk, next, extraCalls: () => chat.calls.length - before };
  }

  it("accepts an untouched conversation", async () => {
    const { next, extraCalls } = await started();
    expect((await next({})).status).toBe(200);
    expect(extraCalls()).toBe(1);
  });

  it.each([
    ["one letter of an old reply", 1],
    ["one letter of an old visitor message", 0],
  ])("refuses a change to %s", async (_, index) => {
    const { talk, next, extraCalls } = await started();
    const messages = talk.messages.map((m, i) => (i === index ? { ...m, content: `${m.content}!` } : m));
    const response = await next({ messages });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "chat_expired" });
    expect(extraCalls()).toBe(0);
  });

  it("refuses the same history told to another character", async () => {
    const { next, extraCalls } = await started();
    expect((await next({ character: "rafi" })).status).toBe(409);
    expect(extraCalls()).toBe(0);
  });

  it("refuses a signature from another chat, even with the same words", async () => {
    const { chat, talk, next, extraCalls } = await started();
    const other = await converse(chat.post, "tess", ["Something else", "How are you?"]);
    const used = extraCalls();
    expect((await next({ token: other.token })).status).toBe(409);
    const twin = await converse(chat.post, "tess", ["Hello", "How are you?"]);
    const [twinId] = twin.token.split(".");
    const [, expiry, signature] = talk.token.split(".");
    expect((await next({ token: `${twinId}.${expiry}.${signature}` })).status).toBe(409);
    expect(extraCalls()).toBe(used + 2); // only the honest twin chat reached Claude
  });

  it("refuses an expired signature, and one with a later expiry written in", async () => {
    let time = 1_800_000_000_000;
    const { talk, next, extraCalls } = await started(() => time);
    time += 30 * 60 * 1000 - 1;
    expect((await next({})).status).toBe(200);
    time += 1;
    expect((await next({})).status).toBe(409);
    const [id, , signature] = talk.token.split(".");
    expect((await next({ token: `${id}.${time + 60_000}.${signature}` })).status).toBe(409);
    expect(extraCalls()).toBe(1); // the one sent just in time
  });

  it("checks the whole signature, not only its start", async () => {
    const { talk, next, extraCalls } = await started();
    for (const place of [12, 22, 32]) {
      const at = talk.token.length - 43 + place;
      const token = talk.token.slice(0, at) + (talk.token[at] === "A" ? "B" : "A") + talk.token.slice(at + 1);
      expect((await next({ token })).status).toBe(409);
    }
    expect(extraCalls()).toBe(0);
  });

  it("refuses a first message that arrives with a signature", async () => {
    const { chat, talk, extraCalls } = await started();
    expect((await chat.post({ character: "tess", messages: [says("Hi")], token: talk.token })).status).toBe(409);
    expect(extraCalls()).toBe(0);
  });

  it("refuses reordered, shortened and unsigned histories", async () => {
    const { chat, talk, next } = await started();
    const [a, b, c, d] = talk.messages as [never, never, never, never];
    expect((await next({ messages: [c, d, a, b] })).status).toBe(409);
    expect((await next({ messages: [a, b] })).status).toBe(409);
    expect((await chat.post({ character: "tess", messages: [...talk.messages, says("Hi")] })).status).toBe(409);
    expect((await next({ token: "nonsense" })).status).toBe(409);
  });

  it("does not accept a signature made with another secret", async () => {
    const { talk } = await started();
    const elsewhere = testChat({ secret: `${SECRET}-other` });
    const response = await elsewhere.post({ ...talk, messages: [...talk.messages, says("Hi")] });
    expect(response.status).toBe(409);
  });
});
