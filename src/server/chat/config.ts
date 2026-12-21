import "server-only";

/** Everything the chat may spend or accept. Amounts are whole nano-dollars, so no rounding can leak money. */
export const MODEL = "claude-haiku-5-5";
export const MAX_OUTPUT_TOKENS = 220;
export const INPUT_NANO_USD = 100; // $0.10 per million tokens, for prompts up to 100K tokens
export const OUTPUT_NANO_USD = 500; // $0.50 per million tokens

export const DAILY_CAP_NANO_USD = 500_000_000; // $0.50
export const MONTHLY_CAP_NANO_USD = 4_500_000_000; // $4.50

export const MESSAGES_PER_WINDOW = 30;
export const WINDOW_SECONDS = 600;
/** Live replies for one address, so that it can never use up the daily budget alone. A day starts at midnight UTC, like the budget. */
export const MESSAGES_PER_DAY = 60;

export const MAX_BODY_BYTES = 64 * 1024;
export const SIGNATURE_LIFETIME_MS = 30 * 60 * 1000;
export const STORE_TIMEOUT_MS = 1500;
export const CLAUDE_TIMEOUT_MS = 12_000;

export type LiveConfig = { anthropicKey: string; storeUrl: string; storeToken: string };

/** The signing secret, or null when it is missing or too short to be safe. */
export function signingSecret(env: NodeJS.ProcessEnv): string | null {
  const secret = env.CHAT_SIGNING_SECRET?.trim();
  return secret && secret.length >= 32 ? secret : null;
}

/** Live chat needs the key, the store and the signing secret. Without all of them the chat is scripted. */
export function liveConfig(env: NodeJS.ProcessEnv): LiveConfig | null {
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  const storeUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const storeToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!anthropicKey || !storeUrl || !storeToken || !signingSecret(env)) return null;
  return { anthropicKey, storeUrl, storeToken };
}
