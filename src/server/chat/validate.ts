import "server-only";
import { isCharacterId } from "@/characters/characters";
import {
  hasText,
  MAX_MESSAGE_LENGTH,
  MAX_REPLY_LENGTH,
  MAX_VISITOR_MESSAGES,
  type ChatMessage,
  type ChatRequest,
} from "@/lib/chat-api";

const REQUEST_KEYS = new Set(["character", "messages", "token"]);
const MAX_TOKEN_LENGTH = 200;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMessage(value: unknown, index: number): ChatMessage | null {
  if (!isPlainObject(value) || Object.keys(value).length !== 2) return null;
  const role = index % 2 === 0 ? "user" : "assistant";
  const { content } = value;
  if (value.role !== role || typeof content !== "string") return null;
  if (!hasText(content) || !content.isWellFormed()) return null;
  if (content.length > (role === "user" ? MAX_MESSAGE_LENGTH : MAX_REPLY_LENGTH)) return null;
  return { role, content };
}

/**
 * Accepts only a known character, alternating messages that start and end with the visitor, and a token.
 * Any other field, such as `model` or `system`, makes the whole request invalid.
 */
export function parseChatRequest(value: unknown): ChatRequest | null {
  if (!isPlainObject(value) || Object.keys(value).some((key) => !REQUEST_KEYS.has(key))) return null;
  const { character, messages, token } = value;
  if (!isCharacterId(character) || !Array.isArray(messages)) return null;
  if (messages.length % 2 === 0 || messages.length > MAX_VISITOR_MESSAGES * 2 - 1) return null;
  if (token !== undefined && (typeof token !== "string" || token.length > MAX_TOKEN_LENGTH)) return null;

  const parsed: ChatMessage[] = [];
  for (const [index, message] of messages.entries()) {
    const valid = parseMessage(message, index);
    if (!valid) return null;
    parsed.push(valid);
  }
  return token === undefined ? { character, messages: parsed } : { character, messages: parsed, token };
}

/** Reads a JSON body, giving up as soon as it is larger than allowed. The content-length header is not trusted. */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    return undefined;
  }
}
