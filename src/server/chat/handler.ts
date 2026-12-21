import "server-only";
import type { CharacterId } from "@/characters/characters";
import type { ChatErrorCode, ChatErrorResponse, ChatResponse } from "@/lib/chat-api";
import { callerId, isSameOrigin } from "./caller";
import { ClaudeUnavailable, costOf, worstCaseCost, type Claude, type Usage } from "./claude";
import { MAX_BODY_BYTES } from "./config";
import { StoreUnavailable, type Limits } from "./limits";
import { CANNOT_ANSWER, writtenAnswer } from "./scripted";
import { newChatId, signChat, verifyChat } from "./signature";
import { parseChatRequest, readJson } from "./validate";

/** All that is ever logged about a message. There is no field that could hold what anyone wrote. */
export type LogEntry = {
  at: string;
  result: string;
  status: number;
  character?: CharacterId;
  inputTokens?: number;
  outputTokens?: number;
};

export type ChatDeps = {
  secret: string | null;
  /** Null when the key, the store or the secret is missing. */
  live: { limits: Limits; claude: Claude } | null;
  onVercel: boolean;
  log: (entry: LogEntry) => void;
  now?: () => number;
};

type Outcome =
  | { kind: "live"; text: string; usage: Usage | null }
  | { kind: "scripted"; why: NonNullable<ChatResponse["why"]>; result: string }
  | { kind: "slow_down"; retryAfterSeconds: number };

const STATUS: Record<ChatErrorCode, number> = {
  bad_request: 400,
  forbidden: 403,
  chat_expired: 409,
  slow_down: 429,
  no_reply: 503,
  failed: 500,
};

function json(body: ChatResponse | ChatErrorResponse, status: number, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function createChatHandler({ secret, live, onVercel, log, now = Date.now }: ChatDeps) {
  async function askClaude(
    { limits, claude }: NonNullable<ChatDeps["live"]>,
    caller: string,
    character: CharacterId,
    messages: Parameters<Claude>[1],
  ): Promise<Outcome> {
    try {
      const count = await limits.countMessage(caller);
      if (!count.allowed) {
        return count.why === "wait"
          ? { kind: "slow_down", retryAfterSeconds: count.retryAfterSeconds }
          : { kind: "scripted", why: "day_used", result: "day_used" };
      }

      const reservation = await limits.reserve(worstCaseCost(character, messages), now());
      if (!reservation) return { kind: "scripted", why: "budget", result: "budget_used" };

      // If settling fails, or the real cost is unknown, the larger reserved amount simply stays counted.
      const settle = (cost: number) => limits.settle(reservation, cost).catch(() => {});
      try {
        const { text, usage } = await claude(character, messages);
        if (usage) await settle(costOf(usage));
        return { kind: "live", text, usage };
      } catch (error) {
        const failure = error instanceof ClaudeUnavailable ? error : new ClaudeUnavailable("claude_error", true);
        if (!failure.billed) await settle(0);
        return { kind: "scripted", why: "failed", result: failure.kind };
      }
    } catch (error) {
      if (error instanceof StoreUnavailable) return { kind: "scripted", why: "failed", result: "store_down" };
      throw error;
    }
  }

  return async function handleChat(request: Request): Promise<Response> {
    let character: CharacterId | undefined;
    const refuse = (code: ChatErrorCode, { retryAfterSeconds, result = code }: { retryAfterSeconds?: number; result?: string } = {}) => {
      log({ at: new Date(now()).toISOString(), result, status: STATUS[code], character });
      return retryAfterSeconds === undefined
        ? json({ error: code }, STATUS[code])
        : json({ error: code, retryAfterSeconds }, STATUS[code], { "Retry-After": String(retryAfterSeconds) });
    };

    try {
      if (!isSameOrigin(request.headers)) return refuse("forbidden");
      const chat = parseChatRequest(await readJson(request, MAX_BODY_BYTES));
      if (!chat) return refuse("bad_request");
      character = chat.character;
      const { messages, token } = chat;

      let chatId: string | null = null;
      if (secret) {
        if (messages.length === 1) chatId = token === undefined ? newChatId() : null;
        else if (token) chatId = verifyChat(secret, token, { character, messages: messages.slice(0, -1) }, now());
        if (!chatId) return refuse("chat_expired");
      }

      const outcome: Outcome =
        live && secret
          ? await askClaude(live, callerId(request.headers, secret, onVercel), character, messages)
          : { kind: "scripted", why: "offline", result: "not_set_up" };
      if (outcome.kind === "slow_down") return refuse("slow_down", outcome);

      const written = writtenAnswer(character, messages[messages.length - 1]!.content);
      // One failure isn't the end of live chat, so the visitor keeps their words and can try again.
      if (outcome.kind === "scripted" && outcome.why === "failed" && !written) {
        return refuse("no_reply", { result: outcome.result });
      }
      const reply = outcome.kind === "live" ? outcome.text : (written ?? CANNOT_ANSWER);
      const next = secret && chatId
        ? signChat(secret, chatId, { character, messages: [...messages, { role: "assistant", content: reply }] }, now())
        : null;

      const entry = { at: new Date(now()).toISOString(), status: 200, character };
      if (outcome.kind === "live") {
        log({ ...entry, result: "live", ...outcome.usage });
        return json({ reply, token: next, mode: "live" }, 200);
      }
      log({ ...entry, result: outcome.result });
      return json({ reply, token: next, mode: "scripted", why: outcome.why }, 200);
    } catch {
      // The cause is deliberately not logged: an error message could quote the chat.
      return refuse("failed");
    }
  };
}
