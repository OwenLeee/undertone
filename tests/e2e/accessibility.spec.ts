import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, likeAndGoOn, likedButton, open, press } from "./helpers";

/** WCAG 2.2 AA rules, on every screen, at desktop and phone size. */
async function check(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  await expectNoSidewaysScroll(page);
}

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

test("every voice and every like screen", async ({ page }) => {
  test.slow();
  await open(page);
  for (let i = 0; i < 6; i++) {
    await check(page);
    await press(page, "Like");
    await check(page);
    await press(page, /^(Next voice|Go to Liked)$/);
  }
  await check(page);
});

test("the Liked page with nobody, one person, and a chat", async ({ page }) => {
  await open(page);
  await likedButton(page).click();
  await check(page);
  await press(page, "Keep listening");
  await likeAndGoOn(page);
  await likedButton(page).click();
  await check(page);
  await press(page, "Remove Tess from Liked");
  await check(page);
});

test("the chat in every state, for every colour", async ({ page }) => {
  test.slow();
  await open(page);
  for (const name of ["Tess", "Juno", "Imogen", "Caleb", "Rafi", "Alistair"]) {
    await press(page, "Like");
    await press(page, `Chat with ${name}`);
    await check(page);
    await page.getByRole("textbox").fill("Hello");
    await page.getByRole("textbox").press("Enter");
    await expect(page.locator(".message")).toHaveCount(3);
    await check(page);
    await page.getByRole("textbox").fill("fail please");
    await page.getByRole("textbox").press("Enter");
    await expect(page.locator(".note")).toContainText("couldn't reply just then");
    await check(page);
    await page.getByRole("textbox").press("Enter");
    await expect(page.getByText("is off the clock")).toBeVisible();
    await check(page);
    await press(page, "Back");
    await press(page, /^(Next voice|Go to Liked)$/);
  }
});

test("controls are big enough to touch", async ({ page }) => {
  await open(page);
  const small = () =>
    page.locator("button:visible").evaluateAll((buttons) =>
      buttons
        .filter((b) => !b.closest("[inert]"))
        .map((b) => ({ name: b.getAttribute("aria-label") ?? b.textContent, box: b.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 34 || box.height < 44)
        .map(({ name }) => name),
    );
  expect(await small()).toEqual([]);
  await press(page, "Like");
  await press(page, "Chat with Tess");
  expect(await small()).toEqual([]);
});

test("small and short screens still show everything", async ({ page }) => {
  for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 768, height: 1024 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(size);
    await open(page);
    await expectNoSidewaysScroll(page);
    const [logo, liked] = [await page.locator(".logo").boundingBox(), await likedButton(page).boundingBox()];
    expect(liked!.x, `Liked sits beside the logo at ${size.width}`).toBeGreaterThan(logo!.x + logo!.width);
    const overlap = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(`.sheet:not(.under) ${s}`)!.getBoundingClientRect();
      const controls = document.querySelector(".controls .row")!.getBoundingClientRect();
      return {
        score: box(".score-space").height,
        words: Math.max(box(".words").bottom, box(".seekrow").bottom) - controls.top,
      };
    });
    expect(overlap.score, `score height at ${size.width}`).toBeGreaterThan(80);
    expect(overlap.words, `text above the buttons at ${size.width}`).toBeLessThanOrEqual(0);
  }
});
