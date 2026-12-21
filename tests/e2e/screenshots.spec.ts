import { expect, test, type Page } from "@playwright/test";
import { likedButton, open, person, press } from "./helpers";

/** Takes pictures of the main screens for a person to look at. CI keeps them for a week. */
test.skip(({ browserName }) => browserName !== "chromium", "one browser is enough for pictures");
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

const box = (page: Page) => page.getByRole("textbox");
const note = (page: Page) => page.locator(".note");

async function shoot(page: Page, name: string) {
  await page.mouse.move(0, 0); // so nothing is shown as pointed at
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `screenshots/${page.viewportSize()!.width}-${name}.png`, animations: "disabled" });
}

/** Opens a chat with Tess that already has one reply in it. */
async function startChat(page: Page) {
  await open(page);
  await press(page, "Like");
  await press(page, "Chat with Tess");
  await say(page, "What are you listening to tonight?");
  await expect(page.locator(".message.them:not(.typing)")).toHaveCount(2);
}

async function say(page: Page, text: string) {
  await box(page).fill(text);
  await box(page).press("Enter");
}

const answerWith = (page: Page, status: number, json: object) => page.route("**/api/chat", (route) => route.fulfill({ status, json }));

test("browsing, one liked, and the Liked page", async ({ page }) => {
  await open(page);
  await shoot(page, "01-browse");
  await press(page, "Like");
  await expect(page.getByRole("button", { name: "Chat with Tess" })).toBeVisible();
  await shoot(page, "02-liked-one");
  await likedButton(page).click();
  await expect(page.locator(".likedpage .person")).toHaveCount(1);
  await shoot(page, "03-liked-page-one");
  await press(page, "Keep listening");
  await press(page, "Next");
  await expect(person(page, "Juno")).toBeVisible();
  await press(page, "Like");
  await likedButton(page).click();
  await expect(page.locator(".likedpage .person")).toHaveCount(2);
  await shoot(page, "03-liked-page-two");
});

test("a chat, before and after the first message", async ({ page }) => {
  await open(page);
  await press(page, "Like");
  await press(page, "Chat with Tess");
  await expect(box(page)).toBeVisible();
  await shoot(page, "04-chat-start");
  await say(page, "What are you listening to tonight?");
  await expect(page.locator(".message.them:not(.typing)")).toHaveCount(2);
  await shoot(page, "05-chat");
});

test("today's limit reached for this network", async ({ page }) => {
  await startChat(page);
  await answerWith(page, 200, { reply: "I can't answer that one just now.", token: "t", mode: "scripted", why: "day_used" });
  await say(page, "Do you sing as well?");
  await expect(page.locator(".stopcard")).toContainText("Live chat has reached today's limit for this network.");
  await expect(page.locator(".stopcard .questions button")).toHaveCount(3);
  await shoot(page, "06-day-limit");
});

test("far too much text, with and without a failure notice", async ({ page }) => {
  await startChat(page);
  await page.route("**/api/chat", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.abort();
  });
  // Two messages of 290 characters, joined by a space when the first one comes back.
  const full = "I heard a busker play the same four notes all the way home and now they will not leave me alone. ".repeat(3).trim();
  await say(page, full);
  await box(page).fill(full);
  await expect(note(page)).toHaveText(
    "That didn't send. Check your connection and try again. That's 281 characters too long to send in one message.",
  );
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await shoot(page, "07-too-long-after-failure");
  await box(page).press("ControlOrMeta+End");
  await box(page).press("Backspace");
  await expect(note(page)).toHaveText("That's 280 characters too long to send in one message.");
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await shoot(page, "08-too-long");
});

test("a message saved for when live chat is back", async ({ page }) => {
  await startChat(page);
  await say(page, "fail please");
  await expect(note(page)).toContainText("couldn't reply");
  await box(page).press("Enter");
  await expect(note(page)).toHaveText("Your message is saved for when live chat is back.");
  await shoot(page, "09-message-saved");
});

test("an expired chat that keeps what was written", async ({ page }) => {
  await startChat(page);
  await answerWith(page, 409, { error: "chat_expired" });
  await say(page, "Sorry, I had to answer the door. Still there?");
  await expect(page.locator(".stopcard")).toContainText("What you wrote is ready to send in a new one.");
  await shoot(page, "10-expired");
  await press(page, "New chat with Tess");
  await expect(box(page)).toHaveValue("Sorry, I had to answer the door. Still there?");
  await shoot(page, "11-expired-new-chat");
});

test("a lot of messages at once", async ({ page }) => {
  await startChat(page);
  await answerWith(page, 429, { error: "slow_down", retryAfterSeconds: 240 });
  await say(page, "One more thing before I go.");
  await expect(note(page)).toHaveText("That's a lot of messages at once. Try again in 4 minutes.");
  await shoot(page, "12-slow-down");
});
