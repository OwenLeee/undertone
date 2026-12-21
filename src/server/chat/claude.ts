import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { CharacterId } from "@/characters/characters";
import { hasText, MAX_REPLY_LENGTH, type ChatMessage } from "@/lib/chat-api";
import { CLAUDE_TIMEOUT_MS, INPUT_NANO_USD, MAX_OUTPUT_TOKENS, MODEL, OUTPUT_NANO_USD } from "./config";
import { DEFLECTION, systemPrompt } from "./prompt";

export type Usage = { inputTokens: number; outputTokens: number };
/** `usage` is null when the API reported something that cannot be a token count. */
export type ClaudeReply = { text: string; usage: Usage | null };

export type Claude = (character: CharacterId, messages: ChatMessage[]) => Promise<ClaudeReply>;

/** Claude failed. `billed` is false only when the API answered with an error, which costs nothing. */
export class ClaudeUnavailable extends Error {
  constructor(
    readonly kind: string,
    readonly billed: boolean,
  ) {
    super(kind);
  }
}

export function costOf({ inputTokens, outputTokens }: Usage): number {
  return inputTokens * INPUT_NANO_USD + outputTokens * OUTPUT_NANO_USD;
}

/** The most a call can cost. A token is at least one byte, so counting bytes never guesses too low. */
export function worstCaseCost(character: CharacterId, messages: ChatMessage[]): number {
  const bytes = [systemPrompt(character), ...messages.map((m) => m.content)].reduce(
    (sum, text) => sum + Buffer.byteLength(text) + 16,
    0,
  );
  return costOf({ inputTokens: bytes, outputTokens: MAX_OUTPUT_TOKENS });
}

/** Keeps plain text of a sensible length. The page shows it as text, so markup stays visible and harmless. */
export function tidyReply(raw: string, cutShort = false): string {
  let text = raw.toWellFormed().replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, " ").trim();
  if (text.length > MAX_REPLY_LENGTH || cutShort) {
    text = text.slice(0, MAX_REPLY_LENGTH);
    const end = Math.max(text.lastIndexOf(". "), text.lastIndexOf("? "), text.lastIndexOf("! "));
    if (end > 0 && !/[.?!]$/.test(text)) text = text.slice(0, end + 1);
    text = text.toWellFormed();
  }
  return hasText(text) ? text : DEFLECTION;
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

export function createClaude(apiKey: string, options: { fetch?: typeof fetch; baseURL?: string } = {}): Claude {
  // No retries: each attempt could be billed, and only one was reserved.
  const client = new Anthropic({ apiKey, authToken: null, maxRetries: 0, timeout: CLAUDE_TIMEOUT_MS, ...options });

  return async (character, messages) => {
    try {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Short small talk. Thinking would share max_tokens and could leave no room for the reply.
        thinking: { type: "disabled" },
        output_config: { effort: "low" },
        system: systemPrompt(character),
        messages: messages.map(({ role, content }) => ({ role, content })),
      });
      const { input_tokens: inputTokens, output_tokens: outputTokens } = response.usage;
      const usage = isCount(inputTokens) && isCount(outputTokens) ? { inputTokens, outputTokens } : null;
      if (response.stop_reason === "refusal") return { text: DEFLECTION, usage };
      const text = response.content.map((block) => (block.type === "text" ? block.text : "")).join("");
      return { text: tidyReply(text, response.stop_reason === "max_tokens"), usage };
    } catch (error) {
      if (error instanceof Anthropic.APIError && typeof error.status === "number") {
        throw new ClaudeUnavailable(`claude_${error.status}`, false);
      }
      throw new ClaudeUnavailable("claude_unreachable", true);
    }
  };
}
