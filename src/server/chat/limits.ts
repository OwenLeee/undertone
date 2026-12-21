import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import {
  DAILY_CAP_NANO_USD,
  MESSAGES_PER_DAY,
  MESSAGES_PER_WINDOW,
  MONTHLY_CAP_NANO_USD,
  STORE_TIMEOUT_MS,
  WINDOW_SECONDS,
} from "./config";
import { createMemory } from "./memory";

/** The store is slow, down, or gave an answer we do not understand. Live chat must not run. */
export class StoreUnavailable extends Error {}

export type Reservation = { keys: [day: string, month: string]; amount: number };

/** `wait`: too many messages just now. `day_used`: this address has had its live replies for today. */
export type Count =
  | { allowed: true }
  | { allowed: false; why: "wait"; retryAfterSeconds: number }
  | { allowed: false; why: "day_used" };

export type Limits = {
  countMessage(caller: string): Promise<Count>;
  /** Sets money aside before a call. Returns null when it would pass a cap. */
  reserve(nanoUsd: number, now: number): Promise<Reservation | null>;
  /** Replaces the amount set aside with what the call really cost. */
  settle(reservation: Reservation, nanoUsd: number): Promise<void>;
};

/* Checking both caps and adding to both counters is one step in Redis, so requests sent together cannot pass a cap.
   Upstash bills every command inside a script, so the expiry is only set on a new counter. */
const RESERVE = `
local amount = tonumber(ARGV[1])
local day = tonumber(redis.call("GET", KEYS[1]) or "0")
local month = tonumber(redis.call("GET", KEYS[2]) or "0")
if day + amount > tonumber(ARGV[2]) or month + amount > tonumber(ARGV[3]) then return 0 end
redis.call("INCRBY", KEYS[1], ARGV[1])
redis.call("INCRBY", KEYS[2], ARGV[1])
if day == 0 then redis.call("EXPIRE", KEYS[1], 172800) end
if month == 0 then redis.call("EXPIRE", KEYS[2], 3024000) end
return 1`;

const SETTLE = `
for _, key in ipairs(KEYS) do
  if redis.call("EXISTS", key) == 1 then redis.call("INCRBY", key, ARGV[1]) end
end
return 1`;

async function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new StoreUnavailable("timeout")), ms);
  });
  try {
    return await Promise.race([work, deadline]);
  } catch (error) {
    throw error instanceof StoreUnavailable ? error : new StoreUnavailable("error");
  } finally {
    clearTimeout(timer);
  }
}

type Options = { url: string; token: string; prefix?: string; timeoutMs?: number };

export function createLimits({ url, token, prefix = "undertone", timeoutMs = STORE_TIMEOUT_MS }: Options): Limits {
  const redis = new Redis({ url, token, retry: false, enableTelemetry: false, enableAutoPipelining: false });
  // The library's own memory is off: it knows one limit at a time, and never forgets anyone.
  const allowance = (name: string, max: number, limiter: ReturnType<typeof Ratelimit.slidingWindow>) => {
    const settings = { redis, limiter, prefix: `${prefix}:${name}`, analytics: false, timeout: timeoutMs };
    const ratelimit = new Ratelimit({ ...settings, ephemeralCache: false });
    return async (caller: string) => {
      const result = await withDeadline(ratelimit.limit(caller), timeoutMs * 2);
      const { success, limit, remaining, reset, reason } = result;
      // By default the library lets a request through when the store is slow. Here that means "store down".
      // A counted message always leaves fewer than the full allowance, so any other answer is not a count.
      if (reason === "timeout" || limit !== max || !Number.isSafeInteger(remaining) || remaining >= max) {
        throw new StoreUnavailable("rate limit unknown");
      }
      return { success, used: max - remaining, reset };
    };
  };
  const countShort = allowance("rate", MESSAGES_PER_WINDOW, Ratelimit.slidingWindow(MESSAGES_PER_WINDOW, `${WINDOW_SECONDS} s`));
  const countDay = allowance("day", MESSAGES_PER_DAY, Ratelimit.fixedWindow(MESSAGES_PER_DAY, "1 d"));

  // Both refusals are remembered here, so a flood from one address stops costing store commands.
  const waiting = createMemory<true>();
  const dayUsed = createMemory<{ sent: number; windowEnds: number }>();

  const wait = (until: number, now: number): Count => ({
    allowed: false,
    why: "wait",
    retryAfterSeconds: Math.max(1, Math.ceil((until - now) / 1000)),
  });

  return {
    async countMessage(caller) {
      const now = Date.now();
      const refusal = waiting.get(caller, now);
      if (refusal) return wait(refusal.until, now);

      const window = dayUsed.get(caller, now)?.value;
      if (window) {
        // Only written answers from here, which cost nothing, so this server can count them by itself.
        if (window.windowEnds <= now) Object.assign(window, { sent: 0, windowEnds: now + WINDOW_SECONDS * 1000 });
        window.sent += 1;
        return window.sent > MESSAGES_PER_WINDOW ? wait(window.windowEnds, now) : { allowed: false, why: "day_used" };
      }

      // The short limit comes first, so the messages it refuses don't use up the day.
      const short = await countShort(caller);
      if (!short.success) {
        waiting.set(caller, true, short.reset, now);
        return wait(short.reset, now);
      }
      const day = await countDay(caller);
      if (!day.success) {
        dayUsed.set(caller, { sent: short.used, windowEnds: short.reset }, day.reset, now);
        return { allowed: false, why: "day_used" };
      }
      return { allowed: true };
    },

    async reserve(nanoUsd, now) {
      const date = new Date(now).toISOString();
      const keys: Reservation["keys"] = [
        `${prefix}:spend:${date.slice(0, 10)}`,
        `${prefix}:spend:${date.slice(0, 7)}`,
      ];
      const args = [nanoUsd, DAILY_CAP_NANO_USD, MONTHLY_CAP_NANO_USD].map(String);
      const result = await withDeadline(redis.eval(RESERVE, keys, args), timeoutMs);
      if (result === 1) return { keys, amount: nanoUsd };
      if (result === 0) return null;
      throw new StoreUnavailable("unexpected answer");
    },

    async settle({ keys, amount }, nanoUsd) {
      if (nanoUsd !== amount) await withDeadline(redis.eval(SETTLE, keys, [String(nanoUsd - amount)]), timeoutMs);
    },
  };
}
