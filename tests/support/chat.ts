import type { CharacterId } from "@/characters/characters";
import type { ChatMessage, ChatResponse } from "@/lib/chat-api";
import type { Claude } from "@/server/chat/claude";
import { createChatHandler, type ChatDeps, type LogEntry } from "@/server/chat/handler";
import type { Limits } from "@/server/chat/limits";

export const SECRET = "unit-test-signing-secret-0123456789abcdef";
export const SITE = "https://undertone.owenlee.dev";

export const openLimits = (): Limits => ({
  countMessage: async () => ({ allowed: true }),
  reserve: async (amount) => ({ keys: ["day", "month"], amount }),
  settle: async () => {},
});

type Options = Partial<Omit<ChatDeps, "live">> & { limits?: Limits; claude?: Claude; live?: null };

/** A chat endpoint with a counting stand-in for Claude, so tests can prove it was never called. */
export function testChat({ limits = openLimits(), claude, live, ...rest }: Options = {}) {
  const calls: { character: CharacterId; messages: ChatMessage[] }[] = [];
  const logs: LogEntry[] = [];
  const answer: Claude = claude ?? (async () => ({ text: "A reply.", usage: { inputTokens: 500, outputTokens: 20 } }));
  const handle = createChatHandler({
    secret: SECRET,
    live:
      live === null
        ? null
        : {
            limits,
            claude: async (character, messages) => {
              calls.push({ character, messages });
              return answer(character, messages);
            },
          },
    onVercel: true,
    log: (entry) => logs.push(entry),
    ...rest,
  });
  const post = (body: unknown, headers: Record<string, string> = {}) => handle(chatRequest(body, headers));
  return { calls, logs, handle, post };
}

export function chatRequest(body: unknown, headers: Record<string, string> = {}): Request {
  const all: Record<string, string> = {
    "content-type": "application/json",
    host: new URL(SITE).host,
    origin: SITE,
    "x-real-ip": "203.0.113.7",
    ...headers,
  };
  for (const [name, value] of Object.entries(all)) if (value === "") delete all[name];
  return new Request(`${SITE}/api/chat`, {
    method: "POST",
    headers: all,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

export const says = (content: string): ChatMessage => ({ role: "user", content });

export const readReply = async (response: Response) => (await response.json()) as ChatResponse;

/** Holds a real conversation and returns everything needed to send the next message. */
export async function converse(post: ReturnType<typeof testChat>["post"], character: CharacterId, lines: string[]) {
  let messages: ChatMessage[] = [];
  let token: string | undefined;
  for (const line of lines) {
    messages = [...messages, says(line)];
    const reply = await readReply(await post({ character, messages, ...(token && { token }) }));
    messages = [...messages, { role: "assistant", content: reply.reply }];
    token = reply.token ?? undefined;
  }
  return { character, messages, token: token! };
}
