import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChatRoom } from "@/components/ChatRoom";
import { newChat, type Chat } from "@/lib/session";
import type { Player } from "@/lib/usePlayer";
import nextConfig from "../../next.config";

const player = { playing: null, timeOf: () => 0, onFrame: () => () => {} } as unknown as Player;
const nothing = () => {};

/** The words on the screen, and its HTML, for a chat in a given state. */
function show(change: Partial<Chat>) {
  const chat = { ...newChat("tess", "k", true), ...change };
  const html = renderToStaticMarkup(
    <ChatRoom id="tess" chat={chat} player={player} onBack={nothing} onDraft={nothing} onSend={nothing} onNewChat={nothing} />,
  );
  return { html, words: html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ") };
}

const SAVED = "Your message is saved for when live chat is back.";

describe("the written questions", () => {
  it("say the message is saved for as long as the hidden box holds one", () => {
    expect(show({ mode: "scripted", why: "offline", draft: "Hello" }).words).toContain(SAVED);
    expect(show({ mode: "scripted", why: "offline", draft: "Hello", notice: "Try again in 4 minutes." }).words).toContain(
      `Try again in 4 minutes. ${SAVED}`,
    );
    expect(show({ mode: "scripted", why: "offline", draft: " " }).words).not.toContain(SAVED);
  });

  it.each([
    ["budget", "Live chat has used up its budget for now."],
    ["day_used", "Live chat has reached today's limit for this network."],
    ["offline", "Live chat isn't running right now."],
  ] as const)("say why live chat is off: %s", (why, words) => {
    expect(show({ mode: "scripted", why }).words).toContain(words);
  });
});

describe("the message box", () => {
  const sendIsOff = (html: string) => /<button class="send"[^>]*disabled/.test(html);

  it("shows everything given back, says how much is too long, and won't send it", () => {
    const { html, words } = show({ draft: "a".repeat(301), notice: "That didn't send." });
    expect(html).toContain("a".repeat(301));
    expect(words).toContain("That didn't send. That's 1 character too long to send in one message.");
    expect(sendIsOff(html)).toBe(true);
    expect(sendIsOff(show({ draft: "a".repeat(300) }).html)).toBe(false);
  });

  it("says that unsent words go along to a new chat", () => {
    const words = "What you wrote is ready to send in a new one.";
    expect(show({ expired: true, draft: "Hello" }).words).toContain(words);
    expect(show({ sent: 20, draft: "Hello" }).words).toContain(words);
    expect(show({ expired: true }).words).not.toContain(words);
  });
});

it("lets browsers keep the voices for a day", async () => {
  const rules = await nextConfig.headers!();
  expect(rules.find((rule) => rule.source === "/voices/:file")?.headers).toEqual([
    { key: "Cache-Control", value: "public, max-age=86400" },
  ]);
});
