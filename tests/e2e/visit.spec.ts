import { expect, test } from "@playwright/test";
import { drag, expectNoSidewaysScroll, likeAndGoOn, likedButton, front, likedCount, names, open, person, press } from "./helpers";

test("the whole visit: like, Liked, chat, back, remove, undo, reload", async ({ page }) => {
  const problems = await open(page);

  await test.step("the empty Liked page opens from the header, and browser back returns", async () => {
    await likedButton(page).click();
    await expect(page.getByRole("heading", { name: "Nobody here yet" })).toBeFocused();
    await page.goBack();
    await expect(person(page, "Tess")).toBeVisible();
  });

  await test.step("dragging right likes", async () => {
    await drag(page, page.viewportSize()!.width > 700 ? 330 : 140);
    await expect(page.getByRole("button", { name: "Chat with Tess" })).toBeFocused();
    await expect(likedCount(page)).toHaveText("1");
  });

  await test.step("chat from the Liked page, leave before the reply, and the reply still arrives", async () => {
    await likedButton(page).click();
    expect(await names(page)).toEqual(["Tess"]);
    await press(page, "Chat with Tess");
    const box = page.getByRole("textbox");
    await expect(box).toBeFocused();
    await box.fill("Hello <b>there</b> slow please");
    await box.press("Enter");
    await expect(page.getByText("Tess is typing")).toBeAttached();
    await page.goBack();
    await expect(page.locator(".lastline")).toContainText("Tess: You said: Hello <b>there</b>");
    await expect(page.locator(".lastline")).toContainText("1 message sent");
    await expect(page.getByRole("button", { name: "Continue chat, Tess" })).toBeFocused();
  });

  await test.step("browser forward reopens the chat with its history", async () => {
    await page.goForward();
    await expect(page.locator(".message")).toHaveCount(3);
    await press(page, "Back");
    await expect(page.getByRole("heading", { name: "Liked", exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("button", { name: "Continue chat" })).toBeVisible();
  });

  await test.step("like a second person, remove the first, and undo", async () => {
    await press(page, "Next voice");
    await expect(person(page, "Juno")).toBeVisible();
    await press(page, "Like");
    await likedButton(page).click();
    expect(await names(page)).toEqual(["Tess", "Juno"]);
    await press(page, "Remove Tess from Liked");
    expect(await names(page)).toEqual(["Juno"]);
    await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
    await page.keyboard.press("Enter");
    expect(await names(page)).toEqual(["Tess", "Juno"]);
    await expect(page.locator(".person").first()).toContainText("1 message sent");
  });

  await test.step("a reload clears everything", async () => {
    await page.reload();
    await expect(person(page, "Tess")).toBeVisible();
    await expect(likedCount(page)).toHaveText("0");
    await page.goBack();
    await expect(likedCount(page)).toHaveText("0");
  });

  expect(problems).toEqual([]);
});

test("nobody looks liked while the page loads", async ({ page }) => {
  // Reads the message's style before the stylesheet arrives, which browsers sometimes do by themselves.
  await page.route("**/*.css", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.addInitScript(() => {
    const faded: string[] = [];
    Object.assign(window, { faded });
    document.addEventListener("transitionrun", (event) => {
      if ((event.target as Element).matches(".youliked")) faded.push(event.propertyName);
    });
    new MutationObserver((_, observer) => {
      const message = document.querySelector(".sheet:not(.under) .youliked");
      if (!message) return;
      observer.disconnect();
      void getComputedStyle(message).opacity;
    }).observe(document, { childList: true, subtree: true });
  });
  await open(page);
  await expect(page.locator(".sheet:not(.under) .youliked")).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { faded: string[] }).faded)).toEqual([]);
});

test("passing all six ends on the Liked page", async ({ page }) => {
  await open(page);
  await drag(page, page.viewportSize()!.width > 700 ? -330 : -140);
  await expect(person(page, "Juno")).toBeVisible();
  for (const name of ["Imogen", "Caleb", "Rafi", "Alistair"]) {
    await press(page, "Pass");
    await expect(person(page, name)).toBeVisible();
  }
  await press(page, "Pass");
  await expect(page.getByRole("heading", { name: "Nobody this time" })).toBeFocused();
  await press(page, "Hear all six again");
  await expect(person(page, "Tess")).toBeVisible();
});

test("liking all six, then hearing them again, keeps every like", async ({ page }) => {
  await open(page);
  for (let i = 0; i < 6; i++) await likeAndGoOn(page);
  await expect(front(page).getByRole("heading", { name: "You liked all six" })).toBeVisible();
  expect(await names(page)).toHaveLength(6);
  await expectNoSidewaysScroll(page);
  await press(page, "Hear all six again");
  await expect(likedCount(page)).toHaveText("6");
  await press(page, "Next");
  await expect(person(page, "Juno")).toBeVisible();
  await expect(likedCount(page)).toHaveText("6");
});

test("a small drag settles back, and a drag that ends short does nothing", async ({ page }) => {
  await open(page);
  await drag(page, 40, 200);
  await drag(page, -40, 200);
  await expect(person(page, "Tess")).toBeVisible();
  await expect(likedCount(page)).toHaveText("0");
  await expect.poll(() => page.locator(".sheet:not(.under)").evaluate((e) => (e as HTMLElement).style.transform)).toBe("");
});

test("arrow keys and space work without a pointer", async ({ page }) => {
  await open(page);
  await page.keyboard.press("ArrowLeft");
  await expect(person(page, "Juno")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.locator(".controls").getByRole("button", { name: "Pause Juno" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Chat with Juno" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox")).toBeFocused();
});

test("a voice plays, moves the clock, and the next one starts by itself", async ({ page }) => {
  await open(page);
  await press(page, "Play Tess");
  await expect(page.locator(".sheet:not(.under) .clock")).toHaveText(/0:0[1-9]/, { timeout: 15_000 });
  await press(page, "Pass");
  await expect(page.locator(".controls").getByRole("button", { name: "Pause Juno" })).toBeVisible();
  await front(page).getByRole("slider").fill("8");
  await expect(page.locator(".sheet:not(.under) .clock")).toHaveText(/0:(08|09|10)/);
});

test("moving the slider while a voice is still loading keeps it playing, from there", async ({ page }) => {
  let arrive = () => {};
  const loaded = new Promise<void>((resolve) => (arrive = resolve));
  await page.route("**/voices/tess.mp3", async (route) => {
    await loaded;
    await route.continue();
  });
  await open(page);
  await press(page, "Play Tess");
  await expect(page.locator(".controls").getByRole("button", { name: "Pause Tess" })).toBeVisible();
  await front(page).getByRole("slider").fill("8");
  arrive();
  await expect(page.locator(".sheet:not(.under) .clock")).toHaveText(/0:(09|1\d) \//, { timeout: 15_000 });
});

test("moving the slider while a voice is still loading doesn't move the next voice", async ({ page }) => {
  await page.route("**/voices/tess.mp3", () => {}); // never answered
  await open(page);
  await press(page, "Play Tess");
  await front(page).getByRole("slider").fill("8");
  await press(page, "Pass");
  await expect(person(page, "Juno")).toBeVisible();
  await expect(page.locator(".sheet:not(.under) .clock")).toHaveText(/0:0[1-3] \//, { timeout: 15_000 });
});

test.describe("after a recording fails to load", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/voices/tess.mp3", (route) => route.abort(), { times: 1 });
    await open(page);
    await press(page, "Play Tess");
    await expect(page.getByRole("status")).toHaveText("That recording didn't load. Try again.");
  });

  test("pressing play once tries again", async ({ page }) => {
    await press(page, "Play Tess");
    await expect(page.locator(".sheet:not(.under) .clock")).toHaveText(/0:0[1-9] \//, { timeout: 15_000 });
  });

  test("moving the slider loads it again, at that point", async ({ page }) => {
    await front(page).getByRole("slider").fill("8");
    await expect(page.locator(".sheet:not(.under) .clock")).toHaveText(/0:08 \//);
    await press(page, "Play Tess");
    await expect(page.locator(".sheet:not(.under) .clock")).toHaveText(/0:(09|1\d) \//, { timeout: 15_000 });
  });
});

test("with reduced motion, people change without sliding", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await press(page, "Pass");
  expect(await person(page, "Juno").count()).toBe(1);
  await press(page, "Like");
  await expect(page.getByRole("button", { name: "Chat with Juno" })).toBeFocused();
});

test("a quick flick passes without a long drag", async ({ page }) => {
  await open(page);
  // Sent from inside the page with set times, so the speed doesn't depend on the machine running the test.
  await page.locator(".stage").evaluate((stage) => {
    stage.setPointerCapture = () => {};
    const send = (type: string, x: number, at: number) => {
      const event = new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: 300 });
      Object.defineProperty(event, "timeStamp", { value: at });
      stage.dispatchEvent(event);
    };
    send("pointerdown", 200, 1000);
    for (let i = 1; i <= 5; i++) send("pointermove", 200 - i * 10, 1000 + i * 10);
    send("pointerup", 150, 1055);
  });
  await expect(person(page, "Juno")).toBeVisible();
  await expect(likedCount(page)).toHaveText("0");
});
