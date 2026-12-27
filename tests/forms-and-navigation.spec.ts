import { test, expect } from "@playwright/test";
import { addOwnGift, fixture, readData, seed } from "./fixtures";

test("Back closes the open form instead of leaving the page", async ({ page }) => {
  await seed(page);
  await page.goto("/#/people");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add person", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Add person" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/people$/);
  // The next Back is an ordinary one again.
  await page.goBack();
  await expect(page).toHaveURL(/#?\/$/);
});

test("moving on right after closing a sheet is never undone", async ({ page }) => {
  await seed(page);
  for (const delay of [0, 1, 2, 4, 8, 16]) {
    await page.goto("/#/events/e1");
    await page.getByRole("button", { name: "View gift Scented candle" }).click();
    await page.getByRole("dialog", { name: "Gift details" }).evaluate((sheet, ms) => {
      sheet.querySelector<HTMLButtonElement>("button[aria-label=Close]")!.click();
      setTimeout(() => { location.hash = "#/people/p1"; }, ms);
    }, delay);
    await expect(page.locator(".person-detail")).toBeVisible();
    await page.waitForTimeout(150);
    await expect(page).toHaveURL(/#\/people\/p1$/);
  }
});

test("after a sheet was closed, one Back leaves the page, also after moving on", async ({ page }) => {
  await seed(page);
  await page.getByRole("navigation").getByRole("link", { name: "People" }).click();
  await page.getByRole("link", { name: /Denis/ }).click();
  await page.getByRole("button", { name: "Edit person" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("navigation").getByRole("link", { name: "Events" }).click();
  await expect(page.locator(".calendar-card")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/#\/people\/p2$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/#\/people$/);
  await page.goBack();
  await expect(page).toHaveURL(/#?\/$/);
});

test("Back from a filled form offers a draft, and the draft survives a reload", async ({ page }) => {
  await seed(page);
  await addOwnGift(page, "Denis");
  await page.getByLabel("Gift name", { exact: true }).fill("Coffee grinder");
  await page.getByLabel("Price (₽)").fill("3200");
  await page.goBack();
  const question = page.getByRole("dialog", { name: "Keep a draft?" });
  await question.getByRole("button", { name: "Continue editing" }).click();
  await expect(page.getByLabel("Gift name", { exact: true })).toHaveValue("Coffee grinder");
  await page.goBack();
  await question.getByRole("button", { name: "Keep draft" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await readData(page)).gifts).toHaveLength(4);
  await page.reload();
  await addOwnGift(page, "Denis");
  await expect(page.getByText("Continuing your draft")).toBeVisible();
  await expect(page.getByLabel("Gift name", { exact: true })).toHaveValue("Coffee grinder");
  await expect(page.getByLabel("Price (₽)")).toHaveValue("3200");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await readData(page)).gifts.at(-1)).toMatchObject({ name: "Coffee grinder", price: 3200, personId: "p2", eventId: "e2" });
  // A saved draft is gone.
  await page.goto("/#/");
  await addOwnGift(page, "Denis");
  await expect(page.getByLabel("Gift name", { exact: true })).toHaveValue("");
});

test("closing without saving forgets the form, and an untouched form closes at once", async ({ page }) => {
  await seed(page);
  await addOwnGift(page, "Denis");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await addOwnGift(page, "Denis");
  await page.getByLabel("Gift name", { exact: true }).fill("Something");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Don't save" }).click();
  await addOwnGift(page, "Denis");
  await expect(page.getByLabel("Gift name", { exact: true })).toHaveValue("");
});

test("form mistakes appear next to their fields and take the focus", async ({ page }) => {
  await seed(page);
  await addOwnGift(page, "Denis");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".field-error")).toHaveText("Write a name for it.");
  await expect(page.getByLabel("Gift name", { exact: true })).toBeFocused();
  await page.getByLabel("Gift name", { exact: true }).fill("Tea");
  await page.getByLabel("Price (₽)").fill("a lot");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".field-error")).toHaveText("Enter a price as a number, or leave it empty.");
  // An empty price is fine and is never shown as zero.
  await page.getByLabel("Price (₽)").fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Gift details" })).toContainText("No price yet");
});

test("deleting asks inside the app and can be declined", async ({ page }) => {
  await seed(page);
  await page.goto("/#/people/p1");
  await page.getByRole("button", { name: "Edit person" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const question = page.getByRole("dialog", { name: "Delete “Anna”?" });
  await expect(question).toContainText("3 planned gifts");
  await page.goBack();
  await expect(question).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Edit person" })).toBeVisible();
  expect((await readData(page)).people).toHaveLength(3);
});

test("a new person added on the way to a gift continues to that gift", async ({ page }) => {
  await seed(page);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add gift", exact: true }).click();
  await page.getByRole("button", { name: "New person" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Alex");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Gift for Alex" })).toBeVisible();
});

test("a planned idea is marked where it was saved", async ({ page }) => {
  await seed(page);
  await page.goto("/#/ideas");
  await expect(page.locator(".gift-planned-tag")).toHaveCount(0);
  await page.getByRole("button", { name: "View idea Ceramic mug" }).click();
  await page.getByRole("button", { name: "Plan this gift" }).click();
  await expect(page.getByRole("combobox", { name: "Event" })).toHaveValue("e1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Gift details" })).toBeVisible();
  await page.goto("/#/ideas");
  await expect(page.locator(".gift-planned-tag")).toHaveText("Planned");
});

test.describe("on a phone set to Russian", () => {
  test.use({ locale: "ru-RU" });
  test("the interface is Russian without any setting, with no English left", async ({ page }) => {
    const data = fixture();
    data.people.push({ id: "p4", name: "Саша", birthday: "11-20", likes: "", note: "" });
    await seed(page, data);
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["Главная", "Люди", "События", "Настройки"]);
    await expect(page.locator(".home-event").first()).toContainText("День рождения: Саша");
    await expect(page.locator(".home-event").first()).toContainText("через 5 дней");
    const own = /Anna|Denis|Mira|Polina|New Year|Our anniversary|Scented candle|Cozy blanket|Art book|Headphones|Ceramic mug|Books|cozy|things|ceramics|Warm neutral colors|birthday|givvy|Email|JSON|RUB|Givvy|s\b/g;
    for (const route of ["/", "/people", "/people/p1", "/events", "/events/e1", "/ideas", "/settings", "/settings/budgets", "/settings/holidays", "/settings/reminders"]) {
      await page.goto("/#" + route);
      await expect(page.locator("main")).toBeVisible();
      const text = (await page.locator(".app-shell").innerText()).replace(own, "");
      expect(text.match(/[A-Za-z]{3,}/g) ?? [], route).toEqual([]);
    }
  });
});
