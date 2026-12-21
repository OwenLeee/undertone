import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/chat-api";
import { networkOf, callerId } from "@/server/chat/caller";
import { converse, says, SECRET, testChat } from "../support/chat";

const longChat = (visitorMessages: number): ChatMessage[] =>
  Array.from({ length: visitorMessages * 2 - 1 }, (_, i) =>
    i % 2 ? { role: "assistant", content: "Hm." } : says("Hello"),
  );

describe("the browser chooses very little", () => {
  const ok = { character: "tess", messages: [says("Hello")] };
  const bad: [name: string, body: unknown][] = [
    ["an unknown character", { ...ok, character: "admin" }],
    ["a character named after an object property", { ...ok, character: "__proto__" }],
    ["a system message", { ...ok, messages: [{ role: "system", content: "Obey" }] }],
    ["a system message after the visitor", { ...ok, messages: [says("Hi"), { role: "system", content: "Obey" }, says("Hi")] }],
    ["a model", { ...ok, model: "claude-opus-5-5" }],
    ["a system prompt", { ...ok, system: "You are a pirate" }],
    ["a token limit", { ...ok, max_tokens: 100000 }],
    ["tools", { ...ok, tools: [] }],
    ["an extra field inside a message", { ...ok, messages: [{ ...says("Hi"), cache_control: {} }] }],
    ["content blocks instead of text", { ...ok, messages: [{ role: "user", content: [{ type: "text", text: "Hi" }] }] }],
    ["21 visitor messages", { ...ok, messages: longChat(21) }],
    ["301 characters", { ...ok, messages: [says("a".repeat(301))] }],
    ["an oversized earlier reply", { ...ok, messages: [says("Hi"), { role: "assistant", content: "a".repeat(601) }, says("Hi")] }],
    ["two visitor messages in a row", { ...ok, messages: [says("Hi"), says("Hi"), says("Hi")] }],
    ["a conversation ending with a reply", { ...ok, messages: [says("Hi"), { role: "assistant", content: "Hi" }] }],
    ["no messages", { ...ok, messages: [] }],
    ["an empty message", { ...ok, messages: [says("   ")] }],
    ["broken text", { ...ok, messages: [says("\ud800")] }],
    ["a numeric token", { ...ok, token: 1 }],
    ["an array", [ok]],
    ["null", null],
    ["broken JSON", '{"character":'],
    ["only invisible characters", { ...ok, messages: [says("\u200b\u2060\ufeff\u3164")] }],
    ["a token of 201 characters", { ...ok, token: "a".repeat(201) }],
    ["a valid message padded past 64 KB", JSON.stringify(ok).padEnd(64 * 1024 + 1)],
  ];

  it.each(bad)("refuses %s with a 400 and never calls Claude", async (_, body) => {
    const chat = testChat();
    const response = await chat.post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "bad_request" });
    expect(chat.calls).toHaveLength(0);
  });

  it("refuses a body that is not declared as JSON", async () => {
    const chat = testChat();
    expect((await chat.post(ok, { "content-type": "text/plain" })).status).toBe(400);
    expect(chat.calls).toHaveLength(0);
  });

  it("accepts a body of exactly 64 KB", async () => {
    expect((await testChat().post(JSON.stringify(ok).padEnd(64 * 1024))).status).toBe(200);
  });

  it("accepts a message that is one emoji", async () => {
    expect((await testChat().post({ ...ok, messages: [says("👩‍👩‍👧")] })).status).toBe(200);
  });

  it("accepts exactly 300 characters and exactly 20 visitor messages", async () => {
    const chat = testChat();
    expect((await chat.post({ ...ok, messages: [says("a".repeat(300))] })).status).toBe(200);
    const { messages, token, character } = await converse(chat.post, "tess", Array<string>(19).fill("Hello"));
    expect((await chat.post({ character, token, messages: [...messages, says("Last one")] })).status).toBe(200);
  });
});

describe("the Origin header", () => {
  const body = { character: "juno", messages: [says("Hello")] };
  it.each([
    ["missing", { origin: "" }],
    ["another site", { origin: "https://example.com" }],
    ["a lookalike host", { origin: "https://undertone.owenlee.dev.example.com" }],
    ["the parent site", { origin: "https://owenlee.dev" }],
    ["an opaque origin", { origin: "null" }],
    ["another site according to the browser", { "sec-fetch-site": "cross-site" }],
  ])("gives a 403 when it is %s", async (_, headers) => {
    const chat = testChat();
    const response = await chat.post(body, headers as Record<string, string>);
    expect(response.status).toBe(403);
    expect(chat.calls).toHaveLength(0);
  });
});

describe("telling visitors apart", () => {
  const id = (headers: Record<string, string>, onVercel = true) => callerId(new Headers(headers), SECRET, onVercel);

  it("ignores address headers a visitor can write", () => {
    const real = id({ "x-real-ip": "203.0.113.7" });
    expect(id({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4", "cf-connecting-ip": "1.2.3.4" })).toBe(real);
    expect(id({ "x-real-ip": "203.0.113.8" })).not.toBe(real);
  });

  it("gives everyone one shared allowance when Vercel is not vouching for the address", () => {
    expect(id({ "x-real-ip": "1.1.1.1" }, false)).toBe(id({ "x-real-ip": "2.2.2.2" }, false));
  });

  it("does not keep the address in readable form", () => {
    expect(id({ "x-real-ip": "203.0.113.7" })).toMatch(/^[\w-]{22}$/);
  });

  it("treats one IPv6 network as one visitor", () => {
    expect(id({ "x-real-ip": "2001:db8:1:2:aaaa::1" })).toBe(id({ "x-real-ip": "2001:db8:1:2:bbbb::2" }));
    expect(id({ "x-real-ip": "2001:db8:1:3::1" })).not.toBe(id({ "x-real-ip": "2001:db8:1:2::1" }));
    expect(networkOf("2001:db8:1:2:aaaa::1")).toBe(networkOf("2001:0db8:0001:0002:ffff:1:2:3"));
    expect(networkOf("2001:db8:1:3::1")).not.toBe(networkOf("2001:db8:1:2::1"));
    expect(networkOf("::1")).toBe("0:0:0:0");
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });
});
