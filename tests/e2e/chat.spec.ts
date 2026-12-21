import { expect, test, type Page } from "@playwright/test";
import { SCRIPTED } from "../../playwright.config";
import { HOSTILE_REPLY } from "../support/hostile-reply.mjs";
import { open, press } from "./helpers";

async function openChat(page: Page, url = "/") {
  const problems = await open(page, url);
  await press(page, "Like");
  await press(page, "Chat with Tess");
  return problems;
}

async function say(page: Page, text: string) {
  await page.getByRole("textbox").fill(text);
  await page.getByRole("textbox").press("Enter");
}

const replies = (page: Page) => page.locator(".message.them:not(.typing) p");

test("a hostile reply appears as plain characters and nothing loads or runs", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "localhost") outside.push(request.url());
  });
  const problems = await openChat(page);
  await say(page, "attack please");
  await expect(replies(page).last()).toHaveText(HOSTILE_REPLY);
  expect(await page.locator(".log").locator("script, img, a").count()).toBe(0);
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
  expect(outside).toEqual([]);
  expect(problems).toEqual([]);
});

test("every page carries a strict policy with a new nonce, and the site sets no cookies", async ({ page, request, context }) => {
  const policies = await Promise.all([request.get("/"), request.get("/"), request.get("/nowhere")]).then((responses) =>
    responses.map((response) => response.headers()["content-security-policy"] ?? ""),
  );
  for (const policy of policies) {
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toMatch(/unsafe|https?:|\*/);
  }
  expect(new Set(policies).size).toBe(3);

  await openChat(page);
  await say(page, "Hello");
  await expect(replies(page)).toHaveCount(2);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  // The policy really blocks an injected script.
  await page.evaluate(() => {
    const script = document.createElement("div");
    script.innerHTML = '<img src="data:x" onerror="window.hacked = 1">';
    document.body.append(script);
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
});

test("the running server refuses other sites and malformed requests", async ({ request, baseURL }) => {
  const send = (data: unknown, origin = baseURL!) => request.post("/api/chat", { data, headers: { origin } });
  const good = { character: "tess", messages: [{ role: "user", content: "Hello" }] };
  expect((await send(good)).status()).toBe(200);
  expect((await send(good, "https://example.com")).status()).toBe(403);
  expect((await send({ ...good, model: "claude-opus-5-5" })).status()).toBe(400);
  expect((await request.get("/api/chat")).status()).toBe(405);
  expect((await request.get("/_next/image?url=%2Fbrand%2Ficon-512.png&w=640&q=75")).status()).toBe(404);
});

test("counts down the last messages and ends after twenty", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openChat(page);
  for (let i = 1; i <= 20; i++) {
    await say(page, `Message ${i}`);
    await expect(replies(page)).toHaveCount(i + 1);
    if (i === 15) await expect(page.locator(".note")).toHaveText("5 messages left in this chat.");
    if (i === 19) await expect(page.locator(".note")).toHaveText("Last message in this chat.");
  }
  await expect(page.getByText("That's 20 messages, so this chat ends here.")).toBeVisible();
  await press(page, "New chat with Tess");
  await expect(page.locator(".message")).toHaveCount(1);
  await expect(page.getByRole("textbox")).toBeFocused();
});

test("warns near the longest message and stops at 300 characters", async ({ page }) => {
  await openChat(page);
  await page.getByRole("textbox").fill("a".repeat(262));
  await expect(page.locator(".note")).toHaveText("38 characters left.");
  await page.getByRole("textbox").press("End");
  await page.getByRole("textbox").pressSequentially("b".repeat(45));
  await expect(page.getByRole("textbox")).toHaveValue(/^a{262}b{38}$/);
});

test("keeps the words when a message can't be sent, and sends them on the next try", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/chat", (route) => route.abort());
  await say(page, "Hello again");
  await expect(page.locator(".note")).toContainText("That didn't send.");
  await expect(page.getByRole("textbox")).toHaveValue("Hello again");
  await page.unroute("**/api/chat");
  await page.getByRole("textbox").press("Enter");
  await expect(replies(page).last()).toHaveText("You said: Hello again");
});

test("explains the message limit", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/chat", (route) => route.fulfill({ status: 429, json: { error: "slow_down", retryAfterSeconds: 240 } }));
  await say(page, "Hello");
  await expect(page.locator(".note")).toHaveText("That's a lot of messages at once. Try again in 4 minutes.");
});

test("offers the written questions, without blaming anyone, when a shared address has used its day", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/chat", (route) =>
    route.fulfill({ json: { reply: "I can't answer that one just now.", token: "t", mode: "scripted", why: "day_used" } }),
  );
  await say(page, "Hello");
  await expect(page.locator(".stopcard")).toContainText("Live chat has reached today's limit for this network.");
  await expect(page.locator(".stopcard")).not.toContainText("You");
  await expect(page.locator(".stopcard .questions button")).toHaveCount(3);
});

test("keeps every word when a message fails, even past the longest that can be sent", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/chat", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.abort();
  });
  await say(page, "a".repeat(200));
  await page.getByRole("textbox").fill("b".repeat(150));
  await expect(page.locator(".note")).toHaveText(
    "That didn't send. Check your connection and try again. That's 51 characters too long to send in one message.",
  );
  await expect(page.getByRole("textbox")).toHaveValue(`${"a".repeat(200)} ${"b".repeat(150)}`);
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await page.getByRole("textbox").press("Enter");
  await expect(page.locator(".message")).toHaveCount(1);
});

test("sends a full-length message that still has spaces after it", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/chat", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.abort();
  });
  // Words given back after a failure are the only way past the box's own limit of 300.
  await say(page, "a".repeat(200));
  await page.getByRole("textbox").fill(`${"b".repeat(99)}     c`);
  await expect(page.locator(".note")).toContainText("That didn't send.");
  await page.getByRole("textbox").press("ControlOrMeta+End");
  await page.getByRole("textbox").press("Backspace");
  const message = `${"a".repeat(200)} ${"b".repeat(99)}`;
  await expect(page.getByRole("textbox")).toHaveValue(`${message}     `);

  await page.unroute("**/api/chat");
  // Pressing Enter skips the browser's own form checks, so this has to be a click.
  await press(page, "Send");
  await expect(replies(page).last()).toHaveText(`You said: ${message}`);
});

test("the voices are kept by the browser for a day", async ({ request }) => {
  expect((await request.get("/voices/tess.mp3")).headers()["cache-control"]).toBe("public, max-age=86400");
});

test("offers a new chat when the old one has expired", async ({ page }) => {
  await openChat(page);
  await say(page, "Hello");
  await expect(replies(page)).toHaveCount(2);
  await page.route("**/api/chat", (route) => route.fulfill({ status: 409, json: { error: "chat_expired" } }));
  await say(page, "Still there?");
  await expect(page.getByText("This chat was quiet for too long, so it has ended.")).toBeVisible();
  await expect(page.locator(".stopcard")).toBeFocused();
  await press(page, "New chat with Tess");
  await expect(page.locator(".message")).toHaveCount(1);
  await expect(page.getByRole("textbox")).toHaveValue("Still there?");
  await expect(page.getByRole("textbox")).toBeFocused();
});

test("one failed reply keeps the message box and gives the words back", async ({ page }) => {
  await openChat(page);
  await say(page, "fail please");
  await expect(page.locator(".note")).toHaveText("Tess couldn't reply just then. Your message is saved here to try again.");
  await expect(page.getByRole("textbox")).toHaveValue("fail please");
  await expect(page.getByRole("textbox")).toBeFocused();
  await expect(page.locator(".message")).toHaveCount(1);
  await say(page, "Better now?");
  await expect(replies(page).last()).toHaveText("You said: Better now?");
});

test("switches to written questions when live chat stays down, and hands the keyboard back when it returns", async ({ page }) => {
  await openChat(page);
  await say(page, "fail please");
  await expect(page.locator(".note")).toContainText("couldn't reply");
  await page.getByRole("textbox").press("Enter");
  await expect(page.getByText("Tess is off the clock.")).toBeVisible();
  await expect(page.locator(".stopcard")).toBeFocused();
  await expect(page.locator(".note")).toHaveText("Your message is saved for when live chat is back.");

  await page.getByRole("button", { name: "What do you hum when you cook?" }).focus();
  await page.keyboard.press("Enter");
  await expect(replies(page).last()).toHaveText("You said: What do you hum when you cook?");
  await expect(page.getByRole("textbox")).toBeFocused();
  await expect(page.getByRole("textbox")).toHaveValue("fail please");
});

test("keeps saying the message is saved while written questions are asked", async ({ page }) => {
  await openChat(page);
  await say(page, "fail please");
  await expect(page.locator(".note")).toContainText("couldn't reply");
  await page.getByRole("textbox").press("Enter");
  await expect(page.locator(".stopcard .note")).toHaveText("Your message is saved for when live chat is back.");
  await page.route("**/api/chat", (route) =>
    route.fulfill({ json: { reply: "A written answer.", token: null, mode: "scripted", why: "failed" } }),
  );
  await press(page, "Did the cat really do it?");
  await expect(replies(page).last()).toHaveText("A written answer.");
  await expect(page.locator(".stopcard .note")).toHaveText("Your message is saved for when live chat is back.");
});

test("asking the first question with the keyboard doesn't lose its place", async ({ page }) => {
  await openChat(page);
  await page.getByRole("button", { name: "What do you hum when you cook?" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log")).toBeFocused();
});

test("with no key and no store, the whole site works on written answers", async ({ page }) => {
  const problems = await openChat(page, SCRIPTED);
  await expect(page.getByText("Tess is off the clock.")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await press(page, "Did the cat really do it?");
  await expect(replies(page).last()).toContainText("one very smug cat");
  await press(page, "What do you hum when you cook?");
  await expect(replies(page).last()).toContainText("It's a B flat");
  expect(problems).toEqual([]);
});
