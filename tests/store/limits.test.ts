import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DAILY_CAP_NANO_USD, MONTHLY_CAP_NANO_USD } from "@/server/chat/config";
import { createLimits, type Limits } from "@/server/chat/limits";
import { readReply, says, testChat } from "../support/chat";
import { startRedisRest } from "../support/redis-rest";

let rest: Awaited<ReturnType<typeof startRedisRest>>;
let limits: Limits;
let prefix: string;

beforeAll(async () => {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("Set REDIS_URL to a throwaway Redis. The README shows how to start one.");
  rest = await startRedisRest(url);
});
afterAll(() => rest?.stop());
beforeEach(() => {
  prefix = `undertone-test:${randomUUID()}`;
  limits = createLimits({ url: rest.url, token: "test", prefix, timeoutMs: 5000 });
});

const NOW = Date.UTC(2027, 0, 15, 12);
const spent = async (period: string) => Number(await rest.redis.get(`${prefix}:spend:${period}`));
const hello = { character: "tess", messages: [says("Hello")] };

describe("30 messages in 10 minutes", () => {
  it("refuses message 31, says when to come back, and does not call Claude", async () => {
    const chat = testChat({ limits });
    for (let i = 0; i < 30; i++) expect((await chat.post(hello)).status).toBe(200);
    const refused = await chat.post(hello);
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(chat.calls).toHaveLength(30);
  });

  it("holds when many are sent at once, from many chats, by a script with a faked Origin and faked addresses", async () => {
    const chat = testChat({ limits });
    const responses = await Promise.all(
      Array.from({ length: 80 }, (_, i) => chat.post(hello, { "x-forwarded-for": `10.0.0.${i}`, "user-agent": `bot ${i}` })),
    );
    expect(responses.filter((r) => r.status === 200)).toHaveLength(30);
    expect(chat.calls).toHaveLength(30);
  });

  it("gives another visitor their own allowance", async () => {
    const chat = testChat({ limits });
    await Promise.all(Array.from({ length: 31 }, () => chat.post(hello)));
    expect((await chat.post(hello, { "x-real-ip": "198.51.100.1" })).status).toBe(200);
  });
});

describe("60 live replies a day", () => {
  const MINUTE = 60_000;
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NOW }));
  afterEach(() => void vi.useRealTimers());

  const setUp = () => {
    const chat = testChat({ limits });
    const post = (count: number) => Promise.all(Array.from({ length: count }, () => chat.post(hello)));
    const statuses = async (count: number) => (await post(count)).map((response) => response.status);
    /** Uses all 60, at noon and at 12:20, and moves on to 12:40. */
    const useTheDay = async () => {
      await post(30);
      vi.setSystemTime(NOW + 20 * MINUTE);
      await post(30);
      vi.setSystemTime(NOW + 40 * MINUTE);
      expect(chat.calls).toHaveLength(60);
    };
    return { chat, post, statuses, useTheDay };
  };
  const count = (statuses: number[], status: number) => statuses.filter((s) => s === status).length;

  it("gives written answers after that, and all live replies again from midnight UTC", async () => {
    const { chat, statuses, useTheDay } = setUp();
    await useTheDay();
    const response = await chat.post(hello);
    expect(response.status).toBe(200);
    expect(await readReply(response)).toMatchObject({ mode: "scripted", why: "day_used" });
    expect(await readReply(await chat.post(hello, { "x-real-ip": "198.51.100.1" }))).toMatchObject({ mode: "live" });
    expect(chat.calls).toHaveLength(61);

    vi.setSystemTime(Date.UTC(2027, 0, 15, 23, 59, 59));
    expect(await readReply(await chat.post(hello))).toMatchObject({ why: "day_used" });
    // A sliding day would still hold most of yesterday against them.
    vi.setSystemTime(Date.UTC(2027, 0, 16));
    expect(count(await statuses(30), 200)).toBe(30);
    expect(chat.calls).toHaveLength(91);
  });

  it("does not count messages the short limit refused", async () => {
    const { chat, statuses } = setUp();
    expect(count(await statuses(50), 200)).toBe(30);
    vi.setSystemTime(NOW + 20 * MINUTE);
    expect(count(await statuses(50), 200)).toBe(30);
    expect(chat.calls).toHaveLength(60);
  });

  it("still stops a flood after that, with the right wait and nothing more from the store", async () => {
    const { chat, statuses, useTheDay } = setUp();
    await useTheDay();
    expect(await statuses(1)).toEqual([200]);
    const before = rest.commands();
    expect(count(await statuses(50), 200)).toBe(29);
    vi.setSystemTime(NOW + 44 * MINUTE);
    const refused = await chat.post(hello);
    expect(await refused.json()).toEqual({ error: "slow_down", retryAfterSeconds: 6 * 60 });

    // The wait was true, and the next ten minutes hold thirty again.
    vi.setSystemTime(NOW + 50 * MINUTE);
    expect(count(await statuses(50), 200)).toBe(30);
    vi.setSystemTime(NOW + 59 * MINUTE);
    expect(await (await chat.post(hello)).json()).toEqual({ error: "slow_down", retryAfterSeconds: 60 });
    expect(rest.commands()).toBe(before);
    expect(chat.calls).toHaveLength(60);
  });

  it("asks the store twice at most when the flood reaches another server", async () => {
    const { useTheDay } = setUp();
    await useTheDay();
    const elsewhere = testChat({ limits: createLimits({ url: rest.url, token: "test", prefix, timeoutMs: 5000 }) });
    const before = rest.commands();
    for (let i = 0; i < 100; i++) await elsewhere.post(hello);
    expect(rest.commands() - before).toBe(2);
    expect(elsewhere.calls).toHaveLength(0);
  });
});

it("stops asking the store about someone who is over the short limit", async () => {
  const chat = testChat({ limits });
  await Promise.all(Array.from({ length: 31 }, () => chat.post(hello)));
  const before = rest.commands();
  const flood = await Promise.all(Array.from({ length: 50 }, () => chat.post(hello)));
  expect(flood.every((response) => response.status === 429)).toBe(true);
  expect(rest.commands()).toBe(before);
});

describe("spending caps for everyone", () => {
  it("cannot be passed by many requests at once", async () => {
    const amount = DAILY_CAP_NANO_USD / 20;
    const results = await Promise.all(Array.from({ length: 200 }, () => limits.reserve(amount, NOW)));
    expect(results.filter(Boolean)).toHaveLength(20);
    expect(await spent("2027-01-15")).toBe(DAILY_CAP_NANO_USD);
  });

  it("stops at the monthly cap even on a fresh day", async () => {
    for (let day = 1; day <= 9; day++) {
      expect(await limits.reserve(DAILY_CAP_NANO_USD, Date.UTC(2027, 0, day))).not.toBeNull();
    }
    expect(await spent("2027-01")).toBe(MONTHLY_CAP_NANO_USD);
    expect(await limits.reserve(1, Date.UTC(2027, 0, 10))).toBeNull();
    expect(await limits.reserve(1, Date.UTC(2027, 1, 1))).not.toBeNull();
  });

  it("replaces the reserved amount with the real cost", async () => {
    const reservation = await limits.reserve(1_000_000, NOW);
    await limits.settle(reservation!, 60_000);
    expect(await spent("2027-01-15")).toBe(60_000);
    expect(await spent("2027-01")).toBe(60_000);
  });

  it("lets every counter expire by itself", async () => {
    await limits.reserve(1, NOW);
    await limits.countMessage("someone");
    const keys = await rest.redis.keys(`${prefix}*`);
    expect(keys.length).toBeGreaterThanOrEqual(4);
    for (const key of keys) expect(await rest.redis.ttl(key)).toBeGreaterThan(0);
  });

  it("stores no address and no words", async () => {
    await testChat({ limits }).post({ character: "tess", messages: [says("marker-phrase")] });
    const keys = await rest.redis.keys(`${prefix}*`);
    const values = await Promise.all(keys.map((key) => rest.redis.get(key).catch(() => "")));
    expect(JSON.stringify([keys, values])).not.toMatch(/203\.0\.113\.7|marker-phrase|tess/);
  });

  it("switches to written answers when the budget is gone", async () => {
    const now = () => NOW;
    await limits.reserve(DAILY_CAP_NANO_USD, NOW);
    const chat = testChat({ limits, now });
    expect(await readReply(await chat.post(hello))).toMatchObject({ mode: "scripted", why: "budget" });
    expect(chat.calls).toHaveLength(0);
  });
});
