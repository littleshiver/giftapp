import { test, expect, type Page } from "@playwright/test";
import { fixture, readData, seed } from "./fixtures";
import { applySetup, nextHanukkah, nextOccurrence } from "../src/domain/onboarding";
import { addFirstPerson, saveFirstIdea, planFirstGift, setFirstGiftBought } from "../src/domain/onboardingJourney";
import type { DiscoverySuggestion } from "../src/domain/discoveryTypes";

async function answerFirstQuestion(page: Page, name: string, month = "", day = "") {
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  if (month) await page.getByRole("combobox", { name: "Birth month" }).selectOption(month);
  if (day) await page.getByRole("combobox", { name: "Birth day" }).selectOption(day);
  await page.getByRole("button", { name: "Next", exact: true }).click();
}
const stored = (page: Page) => page.evaluate(() => localStorage.getItem("givvy_dashboard_v3"));

test("two questions lead a new person straight to the first planned gift", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/#\/onboarding$/);
  expect(await stored(page)).toBeNull();
  await expect(page.getByRole("heading", { name: "Who are we celebrating first?" })).toBeVisible();
  await answerFirstQuestion(page, "New person", "11", "28");
  await expect(page.getByRole("heading", { name: "What will you give?" })).toBeVisible();
  await page.getByRole("button", { name: /Throw blanket/ }).click();
  await expect(page).toHaveURL(/#\/events\/birthday:/);
  const d = await readData(page);
  expect(d.people).toMatchObject([{ name: "New person", birthday: "11-28" }]);
  expect(d.events).toMatchObject([{ name: "New person's birthday", kind: "birthday", people: [d.people[0].id] }]);
  expect(d.gifts).toMatchObject([{ name: "Throw blanket", eventId: d.events[0].id, personId: d.people[0].id, status: "to_buy" }]);
  expect(d.settings.onboardingComplete).toBe(true);
  // Hints come one at a time, on the screen they are about, and only once.
  await expect(page.locator(".visit-hint")).toContainText("Tap the round badge");
  await page.locator(".visit-hint").getByRole("button").click();
  await page.reload();
  await expect(page.locator(".event-overview")).toBeVisible();
  await expect(page.locator(".visit-hint")).toHaveCount(0);
});

test("a gift in their own words is planned without a made-up price", async ({ page }) => {
  await page.goto("/");
  await answerFirstQuestion(page, "Eva", "07", "14");
  await page.getByRole("textbox", { name: "Your own idea" }).fill("Concert ticket");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".event-gift-entry")).toContainText("No price yet");
  expect((await readData(page)).gifts).toMatchObject([{ name: "Concert ticket", price: 0, status: "to_buy" }]);
});

test("a birthday is optional: the gift waits among the person's ideas", async ({ page }) => {
  await page.goto("/");
  await answerFirstQuestion(page, "Sam");
  await page.getByRole("button", { name: /Ceramic mug/ }).click();
  await expect(page).toHaveURL(/#\/people\//);
  const d = await readData(page);
  expect(d.gifts).toEqual([]);
  expect(d.ideas).toMatchObject([{ name: "Ceramic mug", personId: d.people[0].id }]);
});

test("either question can be skipped without invented content", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Look around first" }).click();
  await expect(page.getByRole("heading", { name: "No upcoming events" })).toBeVisible();
  const d = await readData(page);
  expect(d.people).toEqual([]);
  expect(d.settings.onboardingComplete).toBe(true);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add gift" }).click();
  await expect(page.getByRole("dialog", { name: "Who is the gift for?" })).toContainText("Add the first person");
});

test("a reload between the questions keeps the person", async ({ page }) => {
  await page.goto("/");
  await answerFirstQuestion(page, "Lee", "08", "20");
  await expect(page.getByRole("heading", { name: "What will you give?" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".first-question-person")).toContainText("Lee");
  await page.getByRole("button", { name: "I'll decide later" }).click();
  const d = await readData(page);
  expect(d.people).toHaveLength(1);
  expect(d.gifts).toEqual([]);
  expect(d.settings.onboardingComplete).toBe(true);
});

test("mistakes in the first question are explained next to the field and save nothing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".field-error")).toHaveText("Write a name.");
  await answerFirstQuestion(page, "Date needed", "02");
  await expect(page.locator(".field-error")).toHaveCount(1);
  expect(await stored(page)).toBeNull();
  // Impossible dates are not offered at all.
  await expect(page.getByRole("combobox", { name: "Birth day" }).locator('option[value="31"]')).toHaveCount(0);
});

test("the design preview of onboarding never changes personal data", async ({ page }) => {
  const original = fixture();
  await seed(page, original);
  await page.goto("/#/onboarding?preview=1");
  await answerFirstQuestion(page, "Preview only", "07", "14");
  await page.getByRole("button", { name: /Throw blanket/ }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  expect(await readData(page)).toEqual(original);
});

test("legacy onboarding helper operations remain additive and independent", () => {
  const start = fixture();
  const one = addFirstPerson(start, "New arrival", "02-29");
  const two = addFirstPerson(one.data, "New arrival", "02-29");
  expect(two.person.id).toBe(one.person.id);
  const choice: DiscoverySuggestion = {
    id: "discovery:ceramic-mug", name: "Ceramic mug", nameRu: "Керамическая кружка", noteRu: "Ручная работа", image: "data:image/png;base64,Zg==",
    price: 1200, note: "Handmade styles", audiences: ["adult"],
    relationships: ["friend"], category: "home",
  };
  const liked = saveFirstIdea(two.data, choice, two.person.id);
  const again = saveFirstIdea(liked.data, choice, two.person.id);
  expect(again.idea.id).toBe(liked.idea.id);
  const planned = planFirstGift(again.data, liked.idea.id, two.event.id);
  const plannedAgain = planFirstGift(planned.data, liked.idea.id, two.event.id);
  expect(plannedAgain.gift.id).toBe(planned.gift.id);
  const bought = setFirstGiftBought(planned.data, planned.gift.id, true);
  expect(bought.gifts.find(g => g.id === planned.gift.id)?.status).toBe("bought");
  expect(bought.ideas.find(i => i.id === liked.idea.id)).toEqual(liked.idea);
});

test("corrupt storage remains recoverable without onboarding overwrite", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("givvy_dashboard_v3", "{bad"));
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("not been overwritten");
  await page.goto("/#/people");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add person", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Should not save");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".app-toast.toast-error")).toContainText("recovery");
  expect(await page.evaluate(() => localStorage.getItem("givvy_dashboard_v3"))).toBe("{bad");
});

test("annual birthday/holiday setup utilities remain additive and preserve existing plans", () => {
  expect(nextOccurrence("11-01", "2026-11-15")).toBe("2027-11-01");
  expect(nextOccurrence("02-29", "2026-11-15")).toBe("2028-02-29");
  expect(nextHanukkah("2026-11-15")).toBe("2026-12-05");
  expect(nextHanukkah("2026-12-06")).toBe("2027-12-25");
  const d = fixture();
  const next = applySetup(d, {
    name: "Anna", birthday: "1997-11-28", holidays: ["New Year"], budget: 0,
  }, "2026-11-15");
  expect(next.people).toEqual(d.people);
  expect(next.events).toEqual(d.events);
  expect(next.gifts).toEqual(d.gifts);
});
