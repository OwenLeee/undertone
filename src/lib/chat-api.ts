import type { CharacterId } from "@/characters/characters";

/** The contract between the browser and POST /api/chat, and the limits both sides show or enforce. */
export const MAX_VISITOR_MESSAGES = 20;
export const MAX_MESSAGE_LENGTH = 300;
export const MAX_REPLY_LENGTH = 600;

/** False for text with nothing to see, including text made only of invisible characters. */
export const hasText = (text: string) => /[^\s\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(text);

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ChatRequest = {
  character: CharacterId;
  /** Visitor and character messages in order, without the character's opening line. */
  messages: ChatMessage[];
  /** The server's signature over the conversation so far. Absent on the first message. */
  token?: string;
};

export type ChatResponse = {
  reply: string;
  /** Signs the conversation including this reply. Null when the server has no signing secret. */
  token: string | null;
  mode: "live" | "scripted";
  /**
   * Why the reply was written in advance: the budget is used up, this address has had its live
   * replies for today, live chat is not set up, or this one live reply failed.
   */
  why?: "budget" | "day_used" | "offline" | "failed";
};

/** `no_reply`: live chat failed this once, and there is no written answer to what was typed. */
export type ChatErrorCode = "bad_request" | "forbidden" | "chat_expired" | "slow_down" | "no_reply" | "failed";
export type ChatErrorResponse = { error: ChatErrorCode; retryAfterSeconds?: number };
