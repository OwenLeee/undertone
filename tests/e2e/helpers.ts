import { expect, type Page } from "@playwright/test";

/** Opens the site and waits until it responds, failing the test on any script error or blocked resource. */
export async function open(page: Page, url = "/") {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error" && !/status of (4|5)\d\d|ERR_FAILED/.test(message.text())) problems.push(message.text());
  });
  await page.goto(url);
  await expect(page.locator(".sheet:not(.under) .art path").first()).toBeAttached();
  return problems;
}

/** Drags the person sideways with the pointer, which is what a finger does too. `hold` is how long it rests before letting go. */
export async function drag(page: Page, dx: number, hold = 0) {
  const box = (await page.locator(".stage").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 10 });
  if (hold) await page.waitForTimeout(hold);
  await page.mouse.up();
}

/** Everything except the next person, who waits underneath and is inert. */
export const front = (page: Page) => page.locator("header, .controls, .sheet:not(.under), .likedpage:not(.under), .chat");

export const person = (page: Page, name: string) => page.locator(".sheet:not(.under)").getByRole("heading", { name });
export const likedCount = (page: Page) => page.locator(".likedlink b");
export const names = (page: Page) => page.locator(".likedpage:not(.under) .person h3").allInnerTexts();
export const likedButton = (page: Page) => page.getByRole("button", { name: /^Liked \d/ });
export const press = (page: Page, name: string | RegExp) => front(page).getByRole("button", { name, exact: typeof name === "string" }).click();

/** Likes whoever is showing and moves on. */
export async function likeAndGoOn(page: Page) {
  await press(page, "Like");
  await press(page, /^(Next voice|Go to Liked)$/);
}

export async function expectNoSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}
