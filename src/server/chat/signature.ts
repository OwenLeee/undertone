import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { CharacterId } from "@/characters/characters";
import type { ChatMessage } from "@/lib/chat-api";
import { SIGNATURE_LIFETIME_MS } from "./config";

/*
 * A token is `chatId.expiry.signature`. The signature covers the character, the chat id, the expiry and
 * every message so far, so the browser can hold the conversation but cannot change a word of it.
 * It does not stop someone returning to an older signed point; the rate and spending limits cover that.
 */
type Signed = { character: CharacterId; messages: ChatMessage[] };

function mac(secret: string, chatId: string, expiresAt: number, { character, messages }: Signed): Buffer {
  const content = JSON.stringify([chatId, expiresAt, character, messages.map((m) => [m.role, m.content])]);
  return createHmac("sha256", secret).update(`undertone-chat-v1\n${content}`).digest();
}

export function newChatId(): string {
  return randomBytes(16).toString("base64url");
}

export function signChat(secret: string, chatId: string, chat: Signed, now: number): string {
  const expiresAt = now + SIGNATURE_LIFETIME_MS;
  return `${chatId}.${expiresAt}.${mac(secret, chatId, expiresAt, chat).toString("base64url")}`;
}

/** Returns the chat id when the token is genuine and unexpired, otherwise null. */
export function verifyChat(secret: string, token: string, chat: Signed, now: number): string | null {
  const match = /^([\w-]{22})\.(\d{13})\.([\w-]{43})$/.exec(token);
  if (!match) return null;
  const [, chatId, expiry, signature] = match as unknown as [string, string, string, string];
  const expiresAt = Number(expiry);
  if (expiresAt <= now) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = mac(secret, chatId, expiresAt, chat);
  return given.length === expected.length && timingSafeEqual(given, expected) ? chatId : null;
}
