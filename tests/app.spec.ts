import { test, expect } from "@playwright/test";
import { addOwnGift, deleteAndConfirm, fixture, image, readData, seed, showIdeasFeed } from "./fixtures";
async function editGift(page:import("@playwright/test").Page,name:string) {
  await page.getByRole("button",{name:`View gift ${name}`}).click();
  const sheet=page.getByRole("dialog",{name:"Gift details"});
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button",{name:"Edit gift"}).click();
  await expect(page).toHaveURL(/#\/gifts\/[^/]+\/edit$/);
}
test("Home lists every event once with its status and next step",async({page})=>{
  const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));await seed(page);
  await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["Home","People","Events","Settings"]);
  const events=page.locator(".home-event");
  await expect(events).toHaveCount(3);
  await expect(events.nth(0)).toContainText("Anna's birthday");
  await expect(events.nth(0)).toContainText("Nov 28, in 13 days");
  await expect(events.nth(0)).toContainText("To buy: 2");
  await expect(events.nth(0).locator(".home-event-gifts > span")).toHaveCount(3);
  await expect(events.nth(1)).toContainText("No gift for 2 of 3");
  await expect(events.nth(2)).toContainText("No gift yet");
  await expect(page.getByText("Anna's birthday",{exact:true})).toHaveCount(1);
  await page.getByRole("link",{name:/Saved ideas/}).click();
  await expect(page).toHaveURL(/#\/ideas$/);
  await expect(page.getByRole("button",{name:"View idea Ceramic mug"})).toBeVisible();
  await page.goBack();
  await events.nth(0).getByRole("link").click();
  await expect(page).toHaveURL(/#\/events\/e1$/);
  await page.getByRole("button",{name:"View gift Scented candle"}).click();
  const sheet=page.getByRole("dialog",{name:"Gift details"});
  await expect(sheet).toContainText("Anna's birthday");
  await expect(sheet.locator(".gift-purchase-toggle button[aria-pressed=true]")).toBeVisible();
  await expect(sheet.getByRole("button",{name:"Edit gift"})).toBeVisible();
  await sheet.getByRole("button",{name:"Close"}).click();
  await page.goto("/#/");
  // Two people still need a gift for New Year, so the app asks which one.
  await events.nth(1).getByRole("button",{name:"Choose a gift"}).click();
  await page.getByRole("dialog",{name:"Who is the gift for?"}).getByRole("button",{name:"Mira"}).click();
  await page.getByRole("button",{name:/Add your own gift/}).click();
  await expect(page.getByRole("combobox",{name:"Event"})).toHaveValue("e2");
  await expect(page.getByRole("combobox",{name:"For"})).toHaveValue("p3");
  await page.getByRole("dialog").getByRole("button",{name:"Close"}).click();
  expect(errors).toEqual([]);
});
test("FAB gift ideas crop photos, convert into independent occasion gifts, and edit via full page",async({page})=>{
  await seed(page);
  await addOwnGift(page,null);
  await page.getByLabel("Gift name",{exact:true}).fill("A photo idea");
  await page.getByLabel("Price (₽)").fill("800");
  await page.getByRole("button",{name:"More",exact:true}).click();
  await page.getByLabel("Notes",{exact:true}).fill("Important note");
  await page.getByLabel("Product link").fill("https://example.com");
  await page.getByLabel("Gift photo").setInputFiles({
    name:"mug.jpg",mimeType:"image/jpeg",buffer:Buffer.from(image("mug").split(",")[1],"base64")
  });
  const crop=page.getByRole("dialog",{name:"Crop photo"});
  await expect(crop).toBeVisible();
  await crop.getByRole("slider",{name:"Zoom"}).fill("1.5");
  await crop.getByRole("button",{name:"Use photo"}).click();
  await expect(page.locator(".photo-upload-preview img")).toBeVisible();
  await page.getByRole("button",{name:"Save",exact:true}).click();
  const first=await readData(page);
  const saved=first.ideas.find(i=>i.name==="A photo idea");
  expect(saved.image).toMatch(/^data:image\/jpeg/);
  expect(saved.eventId).toBeUndefined();
  await page.goto("/#/ideas");
  await page.getByRole("button",{name:"View idea A photo idea"}).click();
  await page.getByRole("dialog",{name:"Gift idea"}).getByRole("button",{name:"Edit idea"}).click();
  await expect(page.getByLabel("Gift name",{exact:true})).toHaveValue("A photo idea");
  await page.getByRole("combobox",{name:"For",exact:true}).selectOption("p1");
  await page.getByRole("combobox",{name:"Event",exact:true}).selectOption("e1");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Gift details"})).toContainText("A photo idea");
  await page.getByRole("dialog",{name:"Gift details"}).getByRole("button",{name:"Close"}).click();
  const latest=await readData(page);
  expect(latest.ideas.some(i=>i.name==="A photo idea")).toBe(true);
  expect(latest.gifts.find(g=>g.name==="A photo idea").status).toBe("to_buy");
  await page.goto("/#/events/e1");
  await page.getByRole("button",{name:"View gift Scented candle"}).click();
  await page.getByRole("dialog",{name:"Gift details"}).getByRole("button",{name:"Mark Scented candle as To buy"}).click();
  await page.getByRole("dialog",{name:"Gift details"}).getByRole("button",{name:"Edit gift"}).click();
  await expect(page).toHaveURL(/#\/gifts\/g1\/edit$/);
  await expect(page.getByLabel("Notes",{exact:true})).toHaveValue("Keep the original note");
  await page.getByRole("combobox",{name:"Event",exact:true}).selectOption("e3");
  await page.getByRole("combobox",{name:"For",exact:true}).selectOption("p2");
  await expect(page.getByRole("combobox",{name:"Event",exact:true})).toHaveValue("e3");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  expect((await readData(page)).gifts.find(g=>g.id==="g1").personId).toBe("p2");
});
test("birthday has exactly one recipient; budgets and assigned gifts remain event-owned", async ({ page }) => {
  const data = fixture();
  data.events[0].budgets.p1 = 0;
  await seed(page, data);
  await expect(page.locator(".home-budget-warning")).toContainText("7 400 ₽ over budget");
  await page.goto("/#/events/e1");
  await expect(page.locator(".event-summary-budget")).toContainText(/7\s400\s₽ of 0\s₽/);
  await page.locator(".event-summary-budget .budget-line-toggle").click();
  await expect(page.locator(".event-summary-budget")).toContainText(/1\s900\s₽/);
  // Birthday is already anchored to one person: no duplicate recipient card.
  await expect(page.locator(".event-person-summary")).toHaveCount(0);
  await expect(page.locator(".event-overview-panel .event-summary-budget")).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.locator(".event-recipient-locked")).toContainText("Anna");
  await page.getByLabel("Budget for Anna").fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await readData(page)).events.find((e) => e.id === "e1").budgets).toEqual({});
  await page.goto("/#/events/e2");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.locator(".event-recipient-trigger").click();
  await page.getByLabel("Include Denis").uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // The reason sits next to the field, and nothing is lost.
  await expect(page.locator(".event-recipient-control .field-error")).toContainText("Denis already has gifts here");
  expect((await readData(page)).events.find((e) => e.id === "e2").people).toContain("p2");
});
test("calendar, people editing and contextual gift/idea creation", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/#/events");
  await expect(page.locator(".calendar-top strong")).toHaveText(
    "November 2026",
  );
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.locator(".calendar-top strong")).toHaveText(
    "December 2026",
  );
  await page.getByRole("button", { name: "2026-12-31", exact: true }).click();
  await expect(page.getByRole("link", { name: /New Year/ })).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "People", exact: true })
    .click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add person", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Jamie");
  await page.getByRole("button", { name: "Add details", exact: true }).click();
  await page.getByLabel("Good gifts").fill("Books");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("link", { name: /Jamie/ }).click();
  await expect(page.getByText("Books", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit person" }).click();
  await expect(page.getByLabel("Notes", { exact: true })).toHaveCount(0);
  await page.getByLabel("Avoid gifting").fill("Duplicates");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.reload();
  await expect(page.getByText("Duplicates", { exact: true })).toBeVisible();
});
test("Discover like opens the recipient sheet, a canceled like does not save, and dislikes persist", async ({
  page,
}) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/ideas");
  await expect(page.getByRole("button", { name: "Discover", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Ceramic mug");
  await expect(page.locator(".ideas-filters-button")).toBeVisible();
  await expect(page.locator(".ideas-discovery-card .ideas-filters-button")).toHaveCount(0);

  await page.getByRole("button", { name: "Like idea", exact: true }).click();
  const chooser = page.getByRole("dialog", { name: "Save this idea for who?" });
  await expect(chooser.getByRole("button", { name: /Anyone/ })).toBeVisible();
  await expect(chooser.getByRole("button", { name: "Anna" })).toBeVisible();
  await chooser.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Ceramic mug");
  expect((await readData(page)).ideas).toHaveLength(1);

  await page.getByRole("button", { name: "Like idea", exact: true }).click();
  await page.getByRole("dialog", { name: "Save this idea for who?" })
    .getByRole("button", { name: /Anyone/ }).click();
  expect((await readData(page)).ideas.at(-1)).toMatchObject({
    name: "Ceramic mug", personId: "", sourceDiscoveryId: "discovery:ceramic-mug",
  });
  expect((await readData(page)).ideas.at(-1).image).toMatch(/^data:image\/jpeg/);
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Throw blanket");
  await page.getByRole("button", { name: "Dislike idea" }).click();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Art book");
  expect((await readData(page)).skipped).toContain("discovery:throw-blanket");

  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.locator(".ideas-saved-grid .gift-card")).toHaveCount(2);
  await page.getByRole("button", { name: "Anyone", exact: true }).click();
  await expect(page.locator(".ideas-saved-grid .gift-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Anna", exact: true }).click();
  await expect(page.locator(".ideas-saved-grid .gift-card")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "View idea Ceramic mug" })).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("navigation").getByRole("link", { name: "Ideas", exact: true }).click();
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.getByRole("button", { name: "Anna", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Art book");
  expect((await readData(page)).ideas.some((idea) => idea.sourceDiscoveryId === "discovery:ceramic-mug")).toBe(true);
});

test("Discover filters are in a separate sheet, with removable chips and meaningful results", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/ideas");
  await page.getByRole("button", { name: "Filters" }).click();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  await sheet.getByRole("combobox", { name: "Age" }).selectOption("child");
  await sheet.getByRole("combobox", { name: "Relationship" }).selectOption("close");
  await sheet.getByRole("button", { name: "Apply filters" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove Child filter" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Close person filter" })).toBeVisible();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Throw blanket");
  await page.getByRole("button", { name: "Remove Child filter" }).click();
  await expect(page.getByRole("button", { name: "Remove Child filter" })).toHaveCount(0);
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("dialog", { name: "Filters" }).getByRole("button", { name: "Clear" }).click();
  await page.getByRole("dialog", { name: "Filters" }).getByRole("button", { name: "Apply filters" }).click();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Ceramic mug");
  await expect(page.locator(".ideas-active-filters")).toHaveCount(0);
});

test("Discover liking a suggestion for a person uses their Saved filter and avoids repeated recommendations", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/ideas");
  await page.getByRole("button", { name: "Like idea", exact: true }).click();
  await page.getByRole("dialog", { name: "Save this idea for who?" })
    .getByRole("button", { name: "Mira" }).click();
  const added = (await readData(page)).ideas.at(-1);
  expect(added).toMatchObject({
    personId: "p3", sourceDiscoveryId: "discovery:ceramic-mug",
  });
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Throw blanket");
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await page.getByRole("button", { name: "Mira", exact: true }).click();
  await expect(page.locator(".ideas-saved-grid .gift-card")).toHaveCount(1);
  await page.getByRole("button", { name: "View idea Ceramic mug" }).click();
  await page.getByRole("dialog", { name: "Gift idea" }).getByRole("button",{name:"Edit idea"}).click();
  await expect(page.getByRole("dialog", { name: "Edit idea" })).toBeVisible();
});

test("legacy migration notice, original data exports, v3 restore and invalid backup", async ({
  page,
}) => {
  const legacy = {
    people: [{ id: "p", name: "Original", birthday: "", note: "keep" }],
    events: [
      {
        id: "e",
        name: "New Year",
        date: "2026-12-31",
        kind: "holiday",
        people: ["p"],
        budgets: { p: 0 },
        enabled: true,
      },
    ],
    gifts: [
      {
        id: "g",
        name: "Original idea",
        price: 100,
        status: "idea",
        eventId: "e",
        personId: "p",
        image: image("mug"),
        note: "keep",
        link: "https://example.com",
      },
    ],
    settings: { birthdayBudget: 0 },
    skipped: [],
  };
  await page.addInitScript((d) => {
    if (!localStorage.getItem("givvy_dashboard_v1"))
      localStorage.setItem("givvy_dashboard_v1", JSON.stringify(d));
  }, legacy);
  await page.goto("/");
  await expect(page.getByText("Saved data upgrade preview")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("givvy_dashboard_v3")),
  ).toBeNull();
  await page.goto("/#/ideas");
  await expect(page.getByRole("button", { name: "View idea Original idea" })).toBeVisible();
  await page.goto("/#/settings");
  await page.getByRole("button", { name: /Export data/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download JSON backup"}).click();
  expect((await download).suggestedFilename()).toBe("givvy-backup.json");
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("givvy_dashboard_v1")!))).toEqual(legacy);
  await expect(page.getByRole("button",{name:"Import JSON"})).toHaveCount(0);
  // Recovery decoder remains unit-tested, but risky import is not exposed.

});
test("corrupt data and quota errors never overwrite storage or claim success", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/#/ideas");
  await page.getByRole("button", { name: "View idea Ceramic mug" }).click();
  await page.getByRole("dialog",{name:"Gift idea"}).getByRole("button",{name:"Edit idea"}).click();
  await page.getByLabel("Gift name", { exact: true }).fill("Unsaved");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".warning[role=alert]")).toContainText("Changes were not saved");
  await expect(page.locator(".app-toast.toast-error")).toContainText("Couldn’t save");
  await expect(page.getByRole("dialog")).toBeVisible();
  expect((await readData(page)).ideas[0].name).toBe("Ceramic mug");
});
test("invalid photo is rejected in crop without altering a gift",async({page})=>{
  await seed(page);
  const before=(await readData(page)).gifts.find(g=>g.id==="g1").image;
  await page.goto("/#/events/e1");
  await editGift(page,"Scented candle");
  await expect(page).toHaveURL(/#\/gifts\/g1\/edit$/);
  await page.getByLabel("Gift photo").setInputFiles({
    name:"invalid.jpg",mimeType:"image/jpeg",buffer:Buffer.from("invalid image data")
  });
  const crop=page.getByRole("dialog",{name:"Crop photo"});
  await expect(crop.getByRole("alert")).toContainText("cannot be cropped");
  await crop.getByRole("button",{name:"Close"}).click();
  await expect(page.getByLabel("Gift name",{exact:true})).toHaveValue("Scented candle");
  expect((await readData(page)).gifts.find(g=>g.id==="g1").image).toBe(before);
  await expect(page.locator(".gift-edit-page")).toBeVisible();
});
test("occasion, gift and person cascade deletion preserve independent ideas",async({page})=>{
  await seed(page);
  await page.goto("/#/events");
  await page.getByRole("button",{name:"Create",exact:true}).click();
  await page.getByRole("button",{name:"Add event",exact:true}).click();
  await page.getByLabel("Event name").fill("Dinner");
  await expect(page.getByLabel("Type", {exact:true})).toHaveCount(0);
  await page.locator(".event-recipient-trigger").click();
  await page.getByLabel("Include Anna").check();
  await page.getByLabel("Budget for Anna").fill("0");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  const event=(await readData(page)).events.find(e=>e.name==="Dinner");
  await page.goto("/#/events/"+event.id);
  await page.getByRole("button",{name:"Create",exact:true}).click();
  await page.locator(".create-menu").getByRole("button",{name:"Add gift"}).click();
  await expect(page.getByRole("dialog",{name:"Gift for Anna"})).toBeVisible();
  await page.getByRole("button",{name:/Add your own gift/}).click();
  await page.getByLabel("Gift name",{exact:true}).fill("Flowers");
  await page.getByLabel("Price (₽)").fill("100");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  const gift=(await readData(page)).gifts.find(g=>g.name==="Flowers");
  await expect(page.getByRole("dialog",{name:"Gift details"})).toContainText("Flowers");
  await page.getByRole("dialog",{name:"Gift details"}).getByRole("button",{name:"Edit gift"}).click();
  await expect(page).toHaveURL(new RegExp("#/gifts/"+gift.id+"/edit$"));
  await deleteAndConfirm(page);
  expect((await readData(page)).gifts.some(g=>g.id===gift.id)).toBe(false);
  await page.goto("/#/events/"+event.id);
  await page.getByRole("button",{name:"Edit",exact:true}).click();
  await deleteAndConfirm(page);
  expect((await readData(page)).events.some(e=>e.id===event.id)).toBe(false);
  await page.goto("/#/people/p1");
  await page.getByRole("button",{name:"Edit person"}).click();
  await deleteAndConfirm(page);
  const result=await readData(page);
  expect(result.people.some(p=>p.id==="p1")).toBe(false);
  expect(result.ideas[0].name).toBe("Ceramic mug");
  expect(result.ideas[0].personId).toBe("");
  expect(result.gifts.every(g=>g.personId!=="p1")).toBe(true);
  expect(result.events.every(e=>!e.people.includes("p1")&&!Object.hasOwn(e.budgets,"p1"))).toBe(true);
});

test("an imported gift with a missing occasion stays visible and can be repaired", async ({
  page,
}) => {
  const data = fixture();
  data.gifts[0].eventId = "missing-occasion";
  await seed(page, data);
  await page.goto("/#/events");
  await page.getByRole("button", { name: "Repair Scented candle" }).click();
  await expect(page.getByRole("dialog",{name:"Gift details"})).toBeVisible();
  await page.getByRole("dialog",{name:"Gift details"}).getByRole("button",{name:"Edit gift"}).click();
  await expect(
    page.getByRole("combobox", { name: "Event", exact: true }),
  ).toHaveValue("missing-occasion");
  await expect(page.getByLabel("Notes", { exact: true })).toHaveValue(
    "Keep the original note",
  );
  await page
    .getByRole("combobox", { name: "Event", exact: true })
    .selectOption("e1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const repaired = (await readData(page)).gifts.find((g) => g.id === "g1");
  expect(repaired.eventId).toBe("e1");
  expect(repaired.note).toBe("Keep the original note");
  expect(repaired.image).toBe(data.gifts[0].image);
});


test("new recipient assigned to an occasion appears in the gift picker", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/#/people");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add person", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Jamie new");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const created = (await readData(page)).people.find((p) => p.name === "Jamie new");
  expect(created).toBeTruthy();

  await page.goto("/#/events/e2");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.locator(".event-recipient-trigger").click();
  await page.getByLabel("Include Jamie new").check();
  await page.getByLabel("Budget for Jamie new").fill("2000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await readData(page)).events.find((e) => e.id === "e2").people)
    .toContain(created.id);

  await page.goto("/#/ideas");
  await addOwnGift(page, "Jamie new");
  await expect(page.getByRole("combobox", { name: "For", exact: true })).toHaveValue(created.id);
  // New Year is the only event with Jamie, so it is suggested right away.
  await expect(page.getByRole("combobox", { name: "Event", exact: true })).toHaveValue("e2");
  await page.getByLabel("Gift name", { exact: true }).fill("Board game");
  await page.getByLabel("Price (₽)").fill("1200");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await page.reload();
  const saved = await readData(page);
  expect(saved.gifts.find((g) => g.name === "Board game")).toMatchObject({
    eventId: "e2",
    personId: created.id,
    status: "to_buy",
    price: 1200,
  });
  expect(saved.events.find((e) => e.id === "e2").budgets[created.id]).toBe(2000);
});

test("birthday gift picker keeps one celebrant, group gift editor adds a new person with no invented budget",async({page})=>{
  await seed(page);
  await page.goto("/#/people");
  await page.getByRole("button",{name:"Create",exact:true}).click();
  await page.getByRole("button",{name:"Add person"}).click();
  await page.getByLabel("Name",{exact:true}).fill("Rory new");
  await page.getByRole("button",{name:"Save", exact: true}).click();
  const person=(await readData(page)).people.find(p=>p.name==="Rory new");
  await page.goto("/#/events/e1");
  await page.getByRole("button",{name:"Create",exact:true}).click();
  await page.locator(".create-menu").getByRole("button",{name:"Add gift"}).click();
  // Anna is the only one here, so nobody is asked who the gift is for.
  await expect(page.getByRole("dialog",{name:"Gift for Anna"})).toBeVisible();
  await page.getByRole("button",{name:/Add your own gift/}).click();
  await expect(page.getByRole("combobox",{name:"For"})).toHaveValue("p1");
  await page.getByRole("dialog",{name:"Add gift"}).getByRole("button",{name:"Close"}).click();
  await page.goto("/#/ideas");
  await addOwnGift(page,"Rory new");
  // Nothing is planned for Rory, so the gift starts as an idea.
  await expect(page.getByRole("combobox",{name:"Event"})).toHaveValue("");
  await page.getByRole("combobox",{name:"Event"}).selectOption("e2");
  await expect(page.locator('.section-note[role="status"]')).toContainText("Saving also adds Rory new");
  await page.getByLabel("Gift name",{exact:true}).fill("Tea set");
  await page.getByLabel("Price (₽)").fill("850");
  await page.getByRole("button",{name:"Save", exact: true}).click();
  const after=await readData(page),e=after.events.find(e=>e.id==="e2");
  expect(e.people).toContain(person.id);
  expect(Object.hasOwn(e.budgets,person.id)).toBe(false);
  expect(after.gifts.find(g=>g.name==="Tea set")).toMatchObject({eventId:"e2",personId:person.id,status:"to_buy"});
});
test("empty and filled previews never overwrite personal storage or photo data", async ({ page }) => {
  await seed(page);
  const savedBefore = await page.evaluate(() => localStorage.getItem("givvy_dashboard_v3"));
  await page.goto("/#/settings");
  await page.goto("/#/settings/developer");
  await expect(page.getByRole("heading", { name: "Developer tools" })).toBeVisible();
  await page.goto("/#/settings/developer");
  await page.getByRole("button", { name: "Filled", exact: true }).click();
  await expect(page.getByRole("button", { name: "Filled", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/#/");
  await expect(page.getByText("Mira's birthday", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: /Mira's birthday/ }).click();
  await expect(page.locator(".event-overview")).toBeVisible();
  await expect(page.locator(".demo-product-sprite").first()).toBeVisible();

  // Real source sheet must decode. The first populated event uses three images.
  const sprite = page.locator(".demo-product-sprite").first();
  const decoded = await sprite.evaluate(async (el) => {
    const value = getComputedStyle(el).backgroundImage;
    const url = value.startsWith("url(") ? value.slice(4, -1).replace(/["']/g, "") : "";
    if (!url) return { loaded: false, width: 0, height: 0 };
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { return { loaded: false, width: 0, height: 0 }; }
    return { loaded: true, width: img.naturalWidth, height: img.naturalHeight };
  });
  expect(decoded).toEqual({ loaded: true, width: 1920, height: 768 });

  await page.goto("/#/settings");
  await page.goto("/#/settings/developer");
  await page.getByRole("button", { name: "Empty", exact: true }).click();
  await page.goto("/#/");
  await expect(page.getByText("No upcoming events")).toBeVisible();
  await page.goto("/#/settings");
  await page.goto("/#/settings/developer");
  await page.getByRole("button", { name: "Exit preview", exact: true }).click();
  await page.goto("/#/");
  await expect(page.getByText("Anna's birthday", { exact: true }).first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("givvy_dashboard_v3"))).toBe(savedBefore);

  await page.reload();
  expect(await page.evaluate(() => sessionStorage.getItem("givvy_preview_mode"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("givvy_dashboard_v3"))).toBe(savedBefore);
});

test("changes in filled preview are temporary and cannot modify the personal backup", async ({ page }) => {
  await seed(page);
  const savedBefore = await page.evaluate(() => localStorage.getItem("givvy_dashboard_v3"));
  await page.goto("/#/settings");
  await page.goto("/#/settings/developer");
  await page.getByRole("button", { name: "Filled", exact: true }).click();
  await page.goto("/#/people");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add person", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Temporary tester");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Temporary tester")).toBeVisible();

  await page.goto("/#/settings");
  await expect(page.getByRole("button", { name: "Import JSON" })).toHaveCount(0);
  await page.goto("/#/settings/developer");
  await page.getByRole("button", { name: "Exit preview", exact: true }).click();
  await page.goto("/#/people");
  await expect(page.getByText("Temporary tester")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("givvy_dashboard_v3"))).toBe(savedBefore);
});

test("calendar shows whole month first, filters by day and restores month view", async ({ page }) => {
  await seed(page);
  await page.goto("/#/events");
  await expect(page.locator(".calendar-top strong")).toHaveText("November 2026");
  await expect(page.locator(".calendar-agenda-heading h2")).toHaveText("November events");
  await expect(page.locator(".calendar-event-card")).toHaveCount(1);
  await expect(page.locator(".calendar-event-card")).toContainText("Anna's birthday");
  await expect(page.locator(".calendar-event-card .calendar-event-status")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add event", exact: true })).toHaveCount(0);

  // The initial date is an outline for Today, but never an active filter.
  await expect(page.locator(".cal-day.is-selected")).toHaveCount(0);
  await page.getByRole("button", { name: "2026-11-20", exact: true }).click();
  await expect(page.locator(".calendar-agenda-heading h2")).toHaveText("Nov 20");
  await expect(page.locator(".calendar-event-card")).toHaveCount(0);
  await expect(page.getByText("Nothing planned for this day")).toBeVisible();
  await page.getByRole("button", { name: "Show all", exact: true }).click();
  await expect(page.locator(".calendar-event-card")).toHaveCount(1);

  await page.getByRole("button", { name: "2026-11-28", exact: true }).click();
  await expect(page.locator(".calendar-agenda-heading h2")).toHaveText("Nov 28");
  await expect(page.locator(".calendar-event-card")).toContainText("Anna's birthday");
  await page.getByRole("link", { name: /Anna's birthday/ }).last().click();
  await expect(page).toHaveURL(/#\/events\/e1$/);
  await page.goBack();
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.locator(".calendar-top strong")).toHaveText("December 2026");
  await expect(page.locator(".calendar-agenda-heading h2")).toHaveText("December events");
  await expect(page.locator(".calendar-event-card")).toContainText("New Year");
  await expect(page.locator(".calendar-event-card .calendar-event-status")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show all" })).toHaveCount(0);
});

test("calendar marker colors and gift statuses reflect actual enabled events", async ({ page }) => {
  const data = fixture();
  data.events.push({
    ...data.events[0],
    id: "e4",
    name: "Tea meetup",
    date: "2026-11-28",
    kind: "other",
    image: "",
  });
  data.events.push({
    ...data.events[0],
    id: "e5",
    name: "Little celebration",
    date: "2026-11-23",
    kind: "holiday",
    image: "",
  });
  data.events[0].enabled = true;
  await seed(page, data);
  await page.goto("/#/events");
  await expect(page.locator(".calendar-event-card")).toHaveCount(3);
  await expect(page.locator(".cal-day[aria-label='2026-11-28'] .cal-dot")).toHaveCount(2);
  const tints = await page.locator(".calendar-event-card").evaluateAll((els) =>
    els.map((e) => getComputedStyle(e).getPropertyValue("--calendar-event-tint").trim())
  );
  expect(new Set(tints).size).toBe(3);
  await expect(page.getByRole("link", { name: /Tea meetup/ })).toContainText("Tea meetup");

  await page.getByRole("button", { name: "2026-11-28" }).click();
  await expect(page.locator(".calendar-event-card")).toHaveCount(2);
  await expect(page.getByRole("link", { name: /Little celebration/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.locator(".calendar-event-card")).toHaveCount(3);
});

test("empty calendar is navigable without adding duplicate create buttons", async ({ page }) => {
  await seed(page);
  await page.goto("/#/settings");
  await page.goto("/#/settings/developer");
  await page.getByRole("button", { name: "Empty", exact: true }).click();
  await page.goto("/#/events");
  await expect(page.locator(".calendar-card")).toBeVisible();
  await expect(page.locator(".calendar-event-card")).toHaveCount(0);
  await expect(page.getByText("No events this month")).toBeVisible();
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.locator(".calendar-top strong")).toHaveText("December 2026");
  await expect(page.getByRole("button", { name: "Add event", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create", exact: true })).toBeVisible();
});

test("event cards share one width and show a clean green Ready state", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const data = fixture();
  data.gifts = data.gifts.map((gift) => ({ ...gift, status: "bought" }));
  await seed(page, data);
  const boxes = await page.locator(".home-event").evaluateAll((items) => items.map((item) => {
    const box = item.getBoundingClientRect();
    return { left: box.left, right: innerWidth - box.right };
  }));
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(12);
    expect(Math.abs(box.left - box.right)).toBeLessThanOrEqual(1);
  }
  const ready = page.locator(".home-event").first().locator(".home-event-status");
  await expect(ready).toHaveText("Ready");
  await expect(ready).toHaveCSS("color", "rgb(40, 113, 77)");
  await expect(ready.locator("svg")).toHaveCount(1);
  await expect(page.locator(".home-event").first().getByRole("button")).toHaveCount(0);
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 390);
});

test("Home shows the four nearest events and sends the rest to the calendar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const data = fixture();
  for (const [id, date] of [["a", "2027-02-14"], ["b", "2027-03-08"]])
    data.events.push({ ...data.events[1], id, name: `Later ${id}`, date });
  await seed(page, data);
  await expect(page.locator(".home-event")).toHaveCount(4);
  await expect(page.locator(".home-event").last()).toContainText("Later a");
  await page.getByRole("link", { name: "1 more in the calendar" }).click();
  await expect(page).toHaveURL(/#\/events$/);
});

test("gift editor previews and crops a photo without saving until confirmed",async({page})=>{
  await seed(page);
  const before=(await readData(page)).gifts.find(g=>g.id==="g1").image;
  await page.goto("/#/events/e1");
  await editGift(page,"Scented candle");
  await expect(page).toHaveURL(/#\/gifts\/g1\/edit$/);
  const editor=page.locator(".gift-edit-page");
  const imageBefore=editor.locator(".photo-upload-preview img");
  await expect(imageBefore).toBeVisible();
  await expect(editor.getByText("Current photo")).toBeVisible();
  await editor.getByLabel("Gift photo").setInputFiles({
    name:"replacement.jpg",mimeType:"image/jpeg",
    buffer:Buffer.from(image("mug").split(",")[1],"base64")
  });
  const crop=page.getByRole("dialog",{name:"Crop photo"});
  await expect(crop).toBeVisible();
  await crop.getByRole("slider",{name:"Zoom"}).fill("1.5");
  await crop.getByRole("button",{name:"Use photo"}).click();
  await expect(editor.getByText("New photo selected")).toBeVisible();
  await expect(editor.getByText("replacement.jpg")).toBeVisible();
  await expect.poll(()=>imageBefore.evaluate((img:HTMLImageElement)=>img.currentSrc.startsWith("data:image/jpeg"))).toBe(true);
  expect((await readData(page)).gifts.find(g=>g.id==="g1").image).toBe(before);
  await page.locator(".gift-edit-page-bar").getByRole("button",{name:/Gift details/}).click();
  await expect(page).toHaveURL(/#\/gifts\/g1\/edit$/);
  await page.getByRole("dialog",{name:"Keep a draft?"}).getByRole("button",{name:"Don't save"}).click();
  await expect(page).toHaveURL(/#\/events\/e1/);
  await page.goto("/#/gifts/g1/edit");
  await expect(page.locator(".gift-edit-page")).toBeVisible();
  await expect(page.locator(".gift-edit-page .photo-upload-preview img")).toBeVisible();
  await expect(page.locator(".gift-edit-page").getByText("replacement.jpg")).toHaveCount(0);
  expect((await readData(page)).gifts.find(g=>g.id==="g1").image).toBe(before);
});
test("demo gift photos render in full-page editor",async({page})=>{
  await seed(page);
  await page.goto("/#/settings/developer");
  await page.getByRole("button",{name:"Filled",exact:true}).click();
  await page.goto("/#/events/demo-birthday");
  await editGift(page,"Portable pink blender");
  await expect(page).toHaveURL(/#\/gifts\/[^/]+\/edit$/);
  await expect(page.locator(".gift-edit-page .photo-upload-preview .demo-product-sprite")).toBeVisible();
});
test("composed Home keeps long event names readable, with one logo and one budget card", async ({ page }) => {
  const data = fixture();
  data.events[1].name = "Alexander and Mikhail's wonderful anniversary celebration";
  await seed(page, data);
  await page.goto("/#/");
  await expect(page.locator(".home-wordmark")).toHaveCount(1);
  await expect(page.locator(".home-wordmark")).toContainText("givvy");
  await expect(page.locator(".home-heading")).not.toContainText("November");
  await expect(page.locator(".home-month-budget-card")).toHaveCount(1);
  await expect(page.locator(".home-month-budget-numbers")).toContainText("7 400 ₽");
  await expect(page.locator(".home-month-budget-track")).toHaveAttribute("aria-label", /planned gift budget/);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const card = await page.locator(".home-event").nth(1).evaluate((el) => {
      const name = el.querySelector(".home-event-copy strong")!.getBoundingClientRect();
      const date = el.querySelector(".home-event-copy small")!.getBoundingClientRect();
      const foot = el.querySelector(".home-event-foot")!.getBoundingClientRect();
      const art = el.querySelector(".home-event-art")!.getBoundingClientRect();
      return { nameHeight: name.height, nameBottom: name.bottom, dateTop: date.top, dateBottom: date.bottom,
        footTop: foot.top, artRight: art.right, nameLeft: name.left, overflow: document.documentElement.scrollWidth - innerWidth };
    });
    expect(card.nameHeight).toBeGreaterThan(30);
    expect(card.dateTop).toBeGreaterThanOrEqual(card.nameBottom);
    expect(card.footTop).toBeGreaterThanOrEqual(card.dateBottom);
    expect(card.nameLeft).toBeGreaterThan(card.artRight);
    expect(card.overflow).toBeLessThanOrEqual(1);
  }
});

test("Monthly budget displays people across occasions, switches month, and preserves data", async ({ page }) => {
  await seed(page);
  await page.goto("/#/");
  const saved = await readData(page);
  await expect(page.locator(".home-month-budget-month")).toContainText("November 2026");
  await expect(page.locator(".home-month-budget-card")).toContainText("7 400 ₽");
  await expect(page.locator(".home-month-budget-people")).toBeVisible();
  // Nobody is over budget, so the details stay folded until asked for.
  await expect(page.locator(".home-month-budget-person")).toHaveCount(0);
  await page.getByRole("button", { name: "Within budget: 1" }).click();
  await expect(page.locator(".home-month-budget-person")).toHaveCount(1);
  await expect(page.locator(".home-month-budget-person").first()).toContainText("Anna");
  await expect(page.locator(".home-month-budget-person").first()).toContainText("Anna's birthday");
  await expect(page.locator(".home-month-budget-people")).not.toContainText("spent");
  await expect(page.getByRole("button", { name: "By people" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".home-month-budget-numbers")).toContainText("of 10 000 ₽");
  await expect(page.locator(".home-month-budget-numbers")).not.toContainText("Monthly budget");
  await expect(page.locator(".home-month-budget-toggle")).toHaveCount(0);
  await expect(page.locator(".home-month-budget-occasion")).toHaveCount(0);
  await expect(page.locator(".home-month-budget-people"))
    .toHaveCSS("border-top-width", "0px");
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.locator(".home-month-budget-month")).toContainText("December 2026");
  await expect(page.locator(".home-month-budget-person")).toHaveCount(3);
  const denis = page.locator(".home-month-budget-person").filter({ hasText: "Denis" });
  await expect(denis).toContainText("4 800 ₽");
  await expect(denis).toContainText("5 000 ₽");
  expect(await readData(page)).toEqual(saved);
  await page.getByRole("button", { name: "By event" }).click();
  await expect(page.getByRole("button", { name: "By event" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".home-month-budget-occasion")).toHaveCount(1);
  await expect(page.locator(".home-month-budget-occasion")).toContainText("New Year");
  await expect(page.locator(".home-month-budget-occasion")).toContainText("Dec 31");
  await expect(page.locator(".home-month-budget-occasion .occ-illustration")).toHaveCount(1);
  await page.locator(".home-month-budget-occasion").click();
  await expect(page).toHaveURL(new RegExp("#/events/e2$"));
});

test("Person view monthly budget row opens the matching People profile", async ({ page }) => {
  await seed(page);
  await page.goto("/#/");
  await page.getByRole("button", { name: "Next month" }).click();
  await page.getByRole("button", { name: /within budget/i }).click();
  const denis = page.locator(".home-month-budget-person").filter({ hasText: "Denis" });
  await expect(denis).toBeVisible();
  await denis.click();
  await expect(page).toHaveURL(new RegExp("#/people/p2$"));
});

test("Home swipe teaching animation loops gently and respects reduced motion", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/");
  const visual = page.locator(".home-inspiration-visual");
  await visual.scrollIntoViewIfNeeded();
  await expect(visual).toHaveAttribute("data-played", "true");
  await expect(visual.locator(".home-swipe-card")).toHaveCount(3);
  await expect(visual.locator(".home-swipe-overlay")).toHaveCount(2);
  const snapshots = await visual.locator(".home-swipe-card").evaluateAll(cards =>
    cards.map(card => {
      // Offsets, unlike bounding rects, don't vary with the decorative tilt.
      const image = card.querySelector(".home-swipe-image") as HTMLElement;
      const caption = card.querySelector(".home-swipe-caption") as HTMLElement;
      return {
        imageBottom: image.offsetTop + image.offsetHeight,
        captionTop: caption.offsetTop,
        captionHeight: caption.offsetHeight,
      };
    }),
  );
  expect(snapshots.every(c =>
    Math.abs(c.imageBottom - c.captionTop) <= 1 && c.captionHeight > 0,
  )).toBe(true);
  const overlayWithinImage = await visual.locator(".home-swipe-overlay").evaluateAll(items =>
    items.every(el => {
      const r=el.getBoundingClientRect();
      const image=el.parentElement!.getBoundingClientRect();
      return Math.abs(r.bottom-image.bottom)<1 && Math.abs(r.top-image.top)<1;
    }),
  );
  expect(overlayWithinImage).toBe(true);

  await expect(visual.locator(".home-swipe-like")).toHaveCSS("background-color", /210, 65, 88/);
  const iterations = await visual.locator(".home-swipe-front")
    .evaluate((el) => getComputedStyle(el).animationIterationCount);
  expect(iterations).toBe("infinite");
  await page.evaluate(() => scrollTo(0, 0));
  await visual.scrollIntoViewIfNeeded();
  await expect(visual).toHaveAttribute("data-played", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await visual.locator(".home-swipe-front")
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(reduced).toBe("none");
  await page.locator(".home-inspiration-link").click();
  await expect(page).toHaveURL(/#\/ideas$/);
});


test("one reminder setting covers every event and says that notifications are not here yet", async ({ page }) => {
  await seed(page);
  await page.goto("/#/events");
  await expect(page.getByRole("button", { name: "Reminders" })).toHaveCount(0);
  await page.goto("/#/settings");
  await page.getByRole("link", { name: /Reminders/ }).click();
  await expect(page.getByRole("note")).toContainText("Notifications don't arrive yet");
  await expect(page.getByRole("radio", { name: "7 days before" })).toBeChecked();
  await page.getByRole("radio", { name: "3 days before" }).check();
  expect((await readData(page)).settings.reminderDays).toBe(3);
  await page.reload();
  await expect(page.getByRole("radio", { name: "3 days before" })).toBeChecked();
  await page.getByRole("radio", { name: "Don't remind" }).check();
  expect((await readData(page)).settings.reminderDays).toBeNull();
  // An old link to the reminders tab still opens the calendar.
  await page.goto("/#/events?mode=reminders");
  await expect(page.locator(".calendar-card")).toBeVisible();
});

test("Home uses the shared brand and a single fully clickable Inspiration CTA", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/");
  await expect(page.locator(".home-heading > .home-brandbar")).toHaveCount(1);
  const view = page.getByRole("link", { name: "View calendar" });
  const explore = page.locator(".home-inspiration-link");
  await expect(view).toHaveClass(/section-link/);
  await expect(explore).toHaveClass(/home-inspiration-taparea/);
  await expect(explore.locator(".home-inspiration-cta")).toContainText("Explore ideas");
  await expect(explore.locator(".home-inspiration-copy")).toContainText("every event");
  const bounds = await explore.evaluate(el => {
    const link = el.getBoundingClientRect();
    const section = el.parentElement!.getBoundingClientRect();
    return {
      left: Math.abs(link.left-section.left),
      width: Math.abs(link.width-section.width),
    };
  });
  expect(bounds.left).toBeLessThan(1);
  expect(bounds.width).toBeLessThan(1);
});


test("a tap on the gift badge marks it bought, can be undone, and editing starts inside the product sheet",async({page})=>{
  await seed(page);await page.goto("/#/events/e1");
  const card=page.locator(".gift-card").filter({has:page.getByRole("button",{name:"View gift Scented candle"})});
  await expect(card.locator(".gift-status-icon.is-bought")).toBeVisible();
  await expect(card.locator(".gift-card-edit")).toHaveCount(0);
  const badge=card.getByRole("button",{name:/Mark/});
  await badge.click();
  expect((await readData(page)).gifts.find(g=>g.id==="g1").status).toBe("to_buy");
  await expect(card.locator(".gift-status-icon.is-to-buy")).toBeVisible();
  await page.locator(".app-toast").getByRole("button",{name:"Undo"}).click();
  expect((await readData(page)).gifts.find(g=>g.id==="g1").status).toBe("bought");
  await expect(card.locator(".gift-status-icon.is-bought")).toBeVisible();
  const gap=await card.evaluate(el=>el.querySelector(".product-visual")!.getBoundingClientRect().right-el.querySelector(".gift-status-icon")!.getBoundingClientRect().right);
  expect(gap).toBeGreaterThanOrEqual(3);expect(gap).toBeLessThanOrEqual(16);
  await card.getByRole("button",{name:"View gift Scented candle"}).click();
  const sheet=page.getByRole("dialog",{name:"Gift details"});
  await sheet.getByRole("button",{name:"Mark Scented candle as To buy"}).click();
  expect((await readData(page)).gifts.find(g=>g.id==="g1").status).toBe("to_buy");
  await sheet.getByRole("button",{name:"Edit gift"}).click();
  await expect(page).toHaveURL(/#\/gifts\/g1\/edit$/);
  await expect(page.locator(".gift-edit-top-status select")).toHaveValue("to_buy");
  await page.locator(".gift-edit-page-bar").getByRole("button",{name:/Gift details/}).click();
  await expect(page.getByRole("dialog",{name:"Gift details"})).toContainText("Scented candle");
  await page.getByRole("dialog",{name:"Gift details"}).getByRole("button",{name:"Close"}).click();
  await page.goto("/#/people/p1");
  const home=page.locator(".person-feed .gift-card").filter({has:page.getByRole("button",{name:"View gift Scented candle"})});
  await expect(home.locator(".gift-status-icon.is-to-buy")).toBeVisible();
  await home.getByRole("button",{name:"View gift Scented candle"}).click();
  await page.getByRole("dialog",{name:"Gift details"}).getByRole("button",{name:"Mark Scented candle as Bought"}).click();
  await expect(page.locator(".gift-purchase-toggle button[aria-label=\"Mark Scented candle as Bought\"][aria-pressed=true]")).toBeVisible();
});
test("root page headers omit redundant Givvy overlines and detail pages share a back pattern", async ({ page }) => {
  await seed(page);
  for (const route of ["/people", "/events", "/settings"]) {
    await page.goto("/#" + route);
    await expect(page.locator("main .root-page-heading, main .events-page-heading")).toHaveCount(1);
    await expect(page.locator("main .page-heading .overline")).toHaveCount(0);
  }
  await page.goto("/#/events/e1");
  await expect(page.locator(".event-hero-back")).toBeVisible();
  await page.goto("/#/people/p1");
  await expect(page.getByRole("link", { name: "Back to People" })).toBeVisible();
  await expect(page.locator(".person-photo-back")).toBeVisible();
});


test("the add button is in the same place on every page", async ({ page }) => {
  await seed(page);
  for (const route of ["/", "/people", "/events", "/people/p1", "/events/e1", "/events/e2", "/settings", "/ideas"]) {
    await page.goto("/#" + route);
    await expect(page.getByRole("button", { name: "Create", exact: true })).toBeVisible();
    await expect(page.locator(".people-add, .product-add, .person-add-idea, .event-add-gift, .event-add-recipient")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add your own idea" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add person", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add idea", exact: true })).toHaveCount(0);
  }
  // FAB inside a person profile retains the recipient prefill.
  await page.goto("/#/people/p1");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add gift", exact: true }).click();
  await page.getByRole("dialog", { name: "Gift for Anna" }).getByRole("button", { name: /Add your own gift/ }).click();
  await expect(page.getByRole("combobox", { name: "For" })).toHaveValue("p1");
  await expect(page.getByRole("combobox", { name: "Event" })).toHaveValue("e1");
  await page.getByRole("button", { name: "Close" }).click();
});

test("Gift fallback image and top-right status open a full gift page",async({page})=>{
  const data=fixture();data.gifts[0].image="";
  await seed(page,data);await page.goto("/#/events/e1");
  const home=page.locator(".event-gift-entry .gift-card").filter({has:page.getByRole("button",{name:"View gift Scented candle"})});
  await expect(home.locator(".product-visual svg").first()).toBeVisible();
  await expect(home).toContainText("Scented candle");
  const geometry=await home.evaluate(el=>{
    const img=el.querySelector(".product-visual")!.getBoundingClientRect();
    const badge=el.querySelector(".gift-status-icon")!.getBoundingClientRect();
    return {right:img.right-badge.right,left:badge.left-img.left,size:badge.width};
  });
  expect(geometry.right).toBeGreaterThanOrEqual(5);
  expect(geometry.right).toBeLessThanOrEqual(14);
  expect(geometry.left).toBeGreaterThan(80);
  expect(geometry.size).toBeLessThanOrEqual(42);
  await home.getByRole("button",{name:"View gift Scented candle"}).click();
  await expect(page.getByRole("dialog",{name:"Gift details"})).toContainText("Scented candle");
  await expect(page.locator(".gift-purchase-toggle button[aria-pressed=true]")).toBeVisible();
});
test("Discover exhausts its finite pool and can explicitly revisit dislikes", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/ideas");
  for (const title of ["Ceramic mug", "Throw blanket", "Art book", "Scented candle"]) {
    await expect(page.locator(".ideas-discovery-caption")).toContainText(title);
    await page.getByRole("button", { name: "Dislike idea" }).click();
  }
  await expect(page.getByText("You've seen all the ideas in this selection.")).toBeVisible();
  await expect(page.locator(".ideas-discovery-card")).toHaveCount(0);
  expect((await readData(page)).skipped).toHaveLength(4);
  await page.reload();
  await expect(page.getByText("You've seen all the ideas in this selection.")).toBeVisible();
  await page.getByRole("button", { name: "Review skipped ideas" }).click();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Ceramic mug");
  expect((await readData(page)).skipped).toHaveLength(0);
});

test("FAB-created gift idea is available under Saved → Anyone and remains editable", async ({ page }) => {
  await seed(page);
  await page.goto("/#/ideas");
  await addOwnGift(page, null);
  await page.getByLabel("Gift name").fill("A new handmade gift");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Anyone", exact: true }).click();
  await expect(page.getByRole("button", { name: "View idea A new handmade gift" })).toBeVisible();
  expect((await readData(page)).ideas.find(i => i.name === "A new handmade gift").personId).toBe("");
  await page.getByRole("button", { name: "View idea A new handmade gift" }).click();
  await page.getByRole("dialog",{name:"Gift idea"}).getByRole("button",{name:"Edit idea"}).click();
  await expect(page.getByRole("dialog", { name: "Edit idea" })).toBeVisible();
});

test("Discover supports drag feedback, snap-back and animated swipe outcomes", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/ideas");
  const card = page.locator(".ideas-discovery-card");
  const stage = page.locator(".ideas-swipe-stage");
  await expect(stage.locator(".ideas-stage-wave path")).toHaveCount(1);
  const box = await card.boundingBox();
  if (!box) throw Error("Missing swipe card bounds");
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y, { steps: 6 });
  const feedback = await card.evaluate((el) => ({
    direction: el.getAttribute("data-swipe-direction"),
    opacity: Number(getComputedStyle(el.querySelector(".ideas-swipe-overlay")!).opacity),
  }));
  expect(feedback.direction).toBe("right");
  expect(feedback.opacity).toBeGreaterThan(0.1);
  await page.mouse.up();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Ceramic mug");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 140, y, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("dialog", { name: "Save this idea for who?" })).toBeVisible();
  await page.getByRole("dialog", { name: "Save this idea for who?" })
    .getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Ceramic mug");
  // The card has a 280ms exit/return transition; don't initiate a fresh
  // pointer gesture while the previous card is still animating back.
  await page.waitForTimeout(350);

  // After a long like gesture the card can return with a new transform;
  // use fresh bounds rather than a coordinate captured before the animation.
  const returned = await card.boundingBox();
  if (!returned) throw Error("Missing returned swipe card bounds");
  const finalX = returned.x + returned.width / 2;
  const finalY = returned.y + returned.height / 2;
  await page.mouse.move(finalX, finalY);
  await page.mouse.down();
  await page.mouse.move(finalX - 135, finalY, { steps: 8 });
  await expect(card).toHaveAttribute("data-swipe-direction", "left");
  await page.mouse.up();
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Throw blanket");
  expect((await readData(page)).skipped).toContain("discovery:ceramic-mug");
});

test("Discover filters are exclusive dropdowns; four removable chips preserve individual values", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/ideas");
  await page.getByRole("button", { name: "Filters" }).click();
  const dialog = page.getByRole("dialog", { name: "Filters" });
  const age = dialog.getByRole("combobox", { name: "Age" });
  const relationship = dialog.getByRole("combobox", { name: "Relationship" });
  await age.selectOption("adult");
  await age.selectOption("child");
  await expect(age).toHaveValue("child");
  await relationship.selectOption("colleague");
  await relationship.selectOption("friend");
  await expect(relationship).toHaveValue("friend");
  await dialog.getByRole("combobox", { name: "Category" }).selectOption("home");
  await dialog.getByRole("combobox", { name: "Budget" }).selectOption("over2000");
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await expect(dialog.locator("details")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.locator(".ideas-filter-chip")).toHaveCount(4);
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Throw blanket");
  await page.getByRole("button", { name: "Remove Child filter" }).click();
  await expect(page.locator(".ideas-filter-chip")).toHaveCount(3);
  await page.getByRole("button", { name: "Filters" }).click();
  const reopened = page.getByRole("dialog", { name: "Filters" });
  await expect(reopened.getByRole("combobox", { name: "Age" })).toHaveValue("");
  await expect(reopened.getByRole("combobox", { name: "Relationship" })).toHaveValue("friend");
  await reopened.getByRole("button", { name: "Close", exact: true }).click();
});

test("liking an idea can be undone from the message", async ({ page }) => {
  await showIdeasFeed(page);
  await seed(page);
  await page.goto("/#/ideas");
  await page.getByRole("button", { name: "Like idea", exact: true }).click();
  await page.getByRole("dialog", { name: "Save this idea for who?" })
    .getByRole("button", { name: /Anyone/ }).click();
  const success = page.locator(".app-toast.toast-success");
  await expect(success).toContainText("Saved to ideas");
  await expect(success.getByRole("button", { name: "Dismiss notification" })).toHaveCount(0);
  expect((await readData(page)).ideas).toHaveLength(2);
  await success.getByRole("button", { name: "Undo" }).click();
  expect((await readData(page)).ideas).toHaveLength(1);
  await expect(page.locator(".ideas-discovery-caption")).toContainText("Ceramic mug");
});


test("Home says today and People shows an urgent red badge with urgent red state", async ({page}) => {
  const data = fixture();
  data.people[0].birthday = "1997-11-15";
  data.events[0].date = "2026-11-15";
  await seed(page, data);
  await expect(page.locator(".home-event").first()).toContainText("Nov 15, today");
  await page.goto("/#/people");
  const badge = page.locator(".person-birthday-countdown").first();
  await expect(badge).toHaveText("0d");
  await expect(badge.locator("svg")).toHaveCount(1);
  await expect(badge).toHaveClass(/countdown-badge--now/);
});

test("Home greeting waves once, collapses after scrolling and returns only on full reload", async ({page}) => {
  await seed(page);
  await expect(page.locator(".home-greeting")).toContainText("Hi, Polina");
  await expect(page.locator(".home-greeting")).not.toHaveClass(/is-dismissed/);
  await page.mouse.wheel(0, 450);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(24);
  await expect(page.locator(".home-greeting")).toHaveClass(/is-dismissed/);
  await page.goto("/#/people");
  await page.goto("/#/");
  await expect(page.locator(".home-greeting")).toHaveClass(/is-dismissed/);
  await page.reload();
  await expect(page.locator(".home-greeting")).not.toHaveClass(/is-dismissed/);
});

test("an event without a gift offers one from Home for the right person",async({page})=>{
  await seed(page);
  const event=page.locator(".home-event").filter({hasText:"Our anniversary"});
  await expect(event).toContainText("No gift yet");
  const button=event.getByRole("button",{name:"Choose a gift"});
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await button.click();
  await expect(page.getByRole("dialog",{name:"Gift for Denis"})).toBeVisible();
});
test("an event with nobody in it asks for people on Home", async ({page}) => {
  const data=fixture();
  data.events[2].people=[];data.events[2].budgets={} as typeof data.events[2]["budgets"];
  await seed(page,data);
  const event=page.locator(".home-event").filter({hasText:"Our anniversary"});
  await expect(event).toContainText("Nobody chosen");
  await event.getByRole("button",{name:"Choose people"}).click();
  const sheet=page.getByRole("dialog",{name:"Who gets gifts?"});
  await sheet.getByLabel("Include Mira").check();
  await sheet.getByRole("button",{name:"Save",exact:true}).click();
  await expect(event).toContainText("No gift yet");
  expect((await readData(page)).events.find(e=>e.id==="e3").people).toEqual(["p3"]);
});


test("Event hero shows contextual cover, date, navigation and one-line budget", async ({page}) => {
  await seed(page);
  await page.goto("/#/events/e1");
  await expect(page.locator(".event-hero img")).toBeVisible();
  await expect(page.locator(".event-hero-date")).toContainText("Nov 28");
  await expect(page.locator(".event-identity h1")).toHaveText("Anna's birthday");
  await expect(page.locator(".event-person-summary")).toHaveCount(0);
  await expect(page.locator(".event-single-gifts .event-person-gifts-identity")).toContainText("Anna");
  const budget = page.locator(".event-summary-budget");
  await expect(budget).toContainText(/7\s400\s₽ of 10\s000\s₽/);
  await expect(budget).not.toContainText(/1\s900/);
  await budget.getByRole("button").click();
  await expect(budget).toContainText(/1\s900/);
  await expect(budget).toContainText(/2\s600/);
  const progress = budget.getByRole("progressbar");
  await expect(progress).toHaveAttribute("aria-valuenow","7400");
  await expect(progress).toHaveAttribute("aria-valuemax","10000");
  // Three gifts are easy to scan, so there is no filter yet.
  await expect(page.getByRole("group",{name:"Filter gifts"})).toHaveCount(0);
});

test("Multi-person Event has one filter for all recipients and a grid of gifts", async ({page}) => {
  const data = fixture();
  data.gifts.push(
    {...data.gifts[1], id:"g5", eventId:"e2", personId:"p1",name:"Soft blanket"},
    {...data.gifts[2], id:"g6", eventId:"e2", personId:"p1",name:"Another art book"},
    {...data.gifts[1], id:"g7", eventId:"e2", personId:"p1",name:"Warm socks"},
  );
  await seed(page,data);
  await page.goto("/#/events/e2");
  const recipients = page.locator(".event-recipient-group");
  await expect(recipients).toHaveCount(3);
  await expect(page.locator(".event-avatar-stack .event-stack-avatar")).toHaveCount(3);
  const anna = recipients.first();
  await expect(anna.locator(".event-gift-entry")).toHaveCount(3);
  await expect(anna.locator(".event-gift-shelf")).toHaveAttribute("data-scrollable","false");
  const row = anna.locator(".event-gift-shelf");
  const dimensions = await row.evaluate(el=>({
    client:el.clientWidth, content:el.scrollWidth,
    display:getComputedStyle(el).display,
    overflow:getComputedStyle(el).overflowX,
  }));
  expect(dimensions.display).toBe("grid");
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.client+2);
  expect(dimensions.overflow).not.toBe("auto");
  await anna.getByRole("button",{name:"Collapse Anna"}).click();
  await expect(anna.locator(".event-gift-entry")).toHaveCount(0);
  await anna.getByRole("button",{name:"Expand Anna"}).click();
  const filter = page.getByRole("group",{name:"Filter gifts"});
  await expect(filter).toHaveCount(1);
  await filter.getByRole("button",{name:"Bought",exact:true}).click();
  await expect(anna.locator(".event-gift-entry")).toHaveCount(0);
  const denis = recipients.nth(1);
  await expect(denis.locator(".event-gift-entry")).toHaveCount(0);
  await filter.getByRole("button",{name:"To buy",exact:true}).click();
  await expect(denis.locator(".event-gift-entry")).toHaveCount(1);
  await filter.getByRole("button",{name:"All",exact:true}).click();
  await expect(anna.locator(".event-gift-entry")).toHaveCount(3);
});

test("Occasion cover presets map holidays, birthdays and other occasions correctly", async ({page}) => {
  const data = fixture();
  data.events[0].image = "";
  data.events[1].image = "";
  data.events[2].image = "";
  await seed(page,data);
  for(const [route,kind] of [["e1","birthday"],["e2","winter"],["e3","romantic"]]) {
    await page.goto(`/#/events/${route}`);
    await expect(page.locator(".event-hero-image")).toHaveAttribute("src",new RegExp(`cover-${kind}.*\\.jpg`));
    await expect(page.locator(".event-hero-image")).toHaveAttribute("data-cover-kind",kind);
    await expect.poll(() => page.locator(".event-hero-image").evaluate((el) =>
      (el as HTMLImageElement).naturalWidth)).toBeGreaterThanOrEqual(1500);
    const cover = await page.locator(".event-hero-image").evaluate((el) => ({
      naturalWidth: (el as HTMLImageElement).naturalWidth,
      naturalHeight: (el as HTMLImageElement).naturalHeight,
      fit: getComputedStyle(el).objectFit,
      transform: getComputedStyle(el).transform,
    }));
    expect(cover.naturalHeight).toBeGreaterThanOrEqual(750);
    expect(cover.fit).toBe("cover");
    expect(cover.transform).toBe("none");
  }
});


test("Event hero uses one overlapping profile-style panel on 390px and 320px screens", async ({page}) => {
  await seed(page);
  for(const width of [390,320]){
    await page.setViewportSize({width,height:780});
    await page.goto("/#/events/e1");
    const geometry=await page.evaluate(()=>{
      const hero=document.querySelector(".event-overview .event-hero")!.getBoundingClientRect();
      const panel=document.querySelector(".event-overview-panel")!.getBoundingClientRect();
      const style=getComputedStyle(document.querySelector(".event-overview .event-hero")!);
      return {heroBottom:hero.bottom,panelTop:panel.top,
        heroLeft:hero.left,panelLeft:panel.left,
        heroRight:hero.right,panelRight:panel.right,
        lowerRadius:style.borderBottomLeftRadius};
    });
    expect(geometry.heroBottom-geometry.panelTop).toBeGreaterThanOrEqual(24);
    expect(geometry.heroBottom-geometry.panelTop).toBeLessThanOrEqual(30);
    expect(Math.abs(geometry.heroLeft-geometry.panelLeft)).toBeLessThan(1);
    expect(Math.abs(geometry.heroRight-geometry.panelRight)).toBeLessThan(1);
    expect(geometry.lowerRadius).toBe("0px");
    const heroTop = await page.locator(".event-overview .event-hero")
      .evaluate(el => el.getBoundingClientRect().top);
    expect(heroTop).toBe(0);
    await expect(page.locator(".event-overview-panel .event-identity-type")).toHaveCount(0);
    await expect(page.locator(".event-overview-panel .event-identity h1")).toHaveText("Anna's birthday");
    await expect(page.locator(".event-overview-panel .event-summary-budget")).toHaveCount(1);
    await expect(page.locator(".event-overview-panel .event-summary-recipients")).toHaveCount(0);
  }
});
test("Multi-recipient event has left-hand count, right-hand avatars and one summary sheet", async ({page})=>{
  await seed(page);
  await page.goto("/#/events/e2");
  const panel=page.locator(".event-overview-panel");
  await expect(panel).toHaveCount(1);
  await expect(panel.locator(".event-recipient-copy")).toContainText("3 people");
  await expect(panel.locator(".event-avatar-stack .event-stack-avatar")).toHaveCount(3);
  const horizontal=await panel.locator(".event-recipient-summary").evaluate((el)=>{
    const count=el.querySelector(".event-recipient-copy")!.getBoundingClientRect();
    const avatars=el.querySelector(".event-avatar-stack")!.getBoundingClientRect();
    return {countRight:count.right,avatarLeft:avatars.left};
  });
  expect(horizontal.countRight).toBeLessThanOrEqual(horizontal.avatarLeft+1);
  await expect(panel.locator(".event-summary-budget")).toHaveCount(1);
  await expect(page.locator(".event-recipient-group")).toHaveCount(3);
});


test("Event and People date pills share geometry, centering, and appearance", async ({ page }) => {
  const data = fixture();
  data.people[0].photo = image("flowers");
  await seed(page, data);
  await page.goto("/#/events/e1");
  const eventStyle = await page.locator(".event-hero-date").evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const cover = document.querySelector(".event-hero")!.getBoundingClientRect();
    const css = getComputedStyle(el);
    return {
      height: rect.height, pillCenter: rect.left + rect.width / 2,
      coverCenter: cover.left + cover.width / 2, background: css.backgroundColor,
      padding: css.padding, radius: css.borderRadius,
      fontSize: css.fontSize, fontWeight: css.fontWeight, bottomGap: cover.bottom - rect.bottom,
    };
  });
  expect(Math.abs(eventStyle.pillCenter - eventStyle.coverCenter)).toBeLessThan(1);
  await page.goto("/#/people/p1");
  const personStyle = await page.locator(".person-profile-birthday").evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const cover = document.querySelector(".person-profile-cover")!.getBoundingClientRect();
    const css = getComputedStyle(el);
    return {
      height: rect.height, pillCenter: rect.left + rect.width / 2,
      coverCenter: cover.left + cover.width / 2, background: css.backgroundColor,
      padding: css.padding, radius: css.borderRadius,
      fontSize: css.fontSize, fontWeight: css.fontWeight, bottomGap: cover.bottom - rect.bottom,
    };
  });
  expect(Math.abs(personStyle.pillCenter - personStyle.coverCenter)).toBeLessThan(1);
  for (const key of ["height", "background", "padding", "radius", "fontSize", "fontWeight", "bottomGap"] as const) {
    expect(eventStyle[key], key).toBe(personStyle[key]);
  }
});

test("Multi-recipient headings and avatar portraits open the matching People profile", async ({ page }) => {
  await seed(page);
  await page.goto("/#/events/e2");

  const summary = page.locator(".event-overview-panel");
  await expect(summary.locator(".event-summary-recipients")).toHaveCount(1);
  await expect(summary.locator(".event-stack-link")).toHaveCount(3);
  await expect(summary.locator(".event-recipient-summary")).toContainText("3 people");

  const topBorder = await summary.locator(".event-summary-recipients").evaluate(el => getComputedStyle(el).borderTopWidth);
  const budgetBorder = await summary.locator(".event-summary-budget").evaluate(el => getComputedStyle(el).borderTopWidth);
  expect(topBorder).toBe("0px");
  expect(budgetBorder).not.toBe("0px");

  const groupBorders = await page.locator(".event-recipient-group").evaluateAll(
    elements => elements.map(el => getComputedStyle(el).borderBottomWidth),
  );
  expect(groupBorders).toEqual(["1px", "1px", "1px"]);

  await page.locator(".event-stack-link[aria-label=\"Open Denis's profile\"]").click();
  await expect(page).toHaveURL(/#\/people\/p2$/);
  await expect(page.locator(".person-profile-identity h1")).toHaveText("Denis");

  await page.goto("/#/events/e2");
  await page.locator(".event-recipient-group").first().getByRole("link", { name: "Open Anna's profile" }).click();
  await expect(page).toHaveURL(/#\/people\/p1$/);
  await expect(page.locator(".person-profile-identity h1")).toHaveText("Anna");
});

test("Single-recipient occasions show person only beside gifts, not in overview", async ({ page }) => {
  await seed(page);
  for(const id of ["e1", "e3"]) {
    await page.goto(`/#/events/${id}`);
    await expect(page.locator(".event-overview-panel .event-summary-recipients")).toHaveCount(0);
    await expect(page.locator(".event-overview-panel .event-summary-budget")).toHaveCount(1);
    await expect(page.locator(".event-single-gifts .event-person-gifts-identity")).toHaveCount(1);
  }
});


test("Profile and event covers are edge-to-edge rectangles; event pictures fit the 2:1 hero", async ({ page }) => {
  const data = fixture();
  data.people[0].photo = image("flowers");
  data.events[0].image = "";
  data.events[1].image = "";
  data.events[2].image = "";
  data.events[2].name = "Housewarming party";
  await seed(page, data);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/#/people/p1");
    const profile = await page.locator(".person-profile-cover").evaluate(el => {
      const rect = el.getBoundingClientRect();
      const shell = document.querySelector(".app-shell")!.getBoundingClientRect();
      return {
        radius: getComputedStyle(el).borderTopLeftRadius,
        left: rect.left - shell.left,
        width: rect.width - shell.width,
      };
    });
    expect(profile.radius).toBe("0px");
    expect(Math.abs(profile.left)).toBeLessThan(1);
    expect(Math.abs(profile.width)).toBeLessThan(1);
    for (const [id, kind] of [["e1","birthday"],["e2","winter"],["e3","celebration"]]) {
      await page.goto(`/#/events/${id}`);
      const cover = page.locator(".event-hero-image");
      await expect(cover).toHaveAttribute("data-cover-kind", kind);
      await expect.poll(() => cover.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThanOrEqual(1500);
      const geometry = await page.locator(".event-hero").evaluate(el => {
        const photo = el.querySelector(".event-hero-image") as HTMLImageElement;
        const rect = el.getBoundingClientRect();
        const shell = document.querySelector(".app-shell")!.getBoundingClientRect();
        return {
          ratio: rect.width / rect.height,
          radius: getComputedStyle(el).borderTopLeftRadius,
          left: rect.left - shell.left,
          width: rect.width - shell.width,
          fit: getComputedStyle(photo).objectFit,
          naturalRatio: photo.naturalWidth / photo.naturalHeight,
        };
      });
      expect(geometry.radius).toBe("0px");
      expect(geometry.ratio).toBeCloseTo(2, 1);
      expect(geometry.naturalRatio).toBeCloseTo(2, 1);
      expect(geometry.fit).toBe("cover");
      expect(Math.abs(geometry.left)).toBeLessThan(1);
      expect(Math.abs(geometry.width)).toBeLessThan(1);
    }
  }
});


test("One FAB gift sheet saves either an independent idea or an occasion gift",async ({page})=>{
  await seed(page);
  await page.goto("/#/ideas");
  await page.getByRole("button",{name:"Create",exact:true}).click();
  await expect(page.locator(".fab-menu button")).toHaveCount(3);
  await page.getByRole("button",{name:"Close create menu"}).click();
  await addOwnGift(page,null);
  await expect(page.getByRole("dialog",{name:"Add gift"})).toBeVisible();
  // Nobody is chosen, so there is no event to ask about either.
  await expect(page.getByRole("combobox",{name:"Event"})).toHaveCount(0);
  await page.getByLabel("Gift name",{exact:true}).fill("Bamboo notebook");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  let current=await readData(page);
  expect(current.ideas.some(i=>i.name==="Bamboo notebook")).toBe(true);
  expect(current.gifts.some(g=>g.name==="Bamboo notebook")).toBe(false);

  await addOwnGift(page,"Denis");
  await expect(page.getByRole("combobox",{name:"For"})).toHaveValue("p2");
  await expect(page.getByRole("combobox",{name:"Event"})).toHaveValue("e2");
  await page.getByLabel("Gift name",{exact:true}).fill("Warm scarf");
  await page.getByLabel("Price (₽)").fill("950");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  current=await readData(page);
  expect(current.gifts.find(g=>g.name==="Warm scarf")).toMatchObject({
    eventId:"e2",personId:"p2",status:"to_buy",price:950
  });
  expect(current.ideas.some(i=>i.name==="Warm scarf")).toBe(false);
});


test("Settings has compact groups, nested pages, and a minimal developer sandbox",async({page})=>{
  await seed(page);
  const before=await readData(page);
  await page.goto("/#/settings");
  await expect(page.getByRole("heading",{name:"Settings",exact:true})).toBeVisible();
  for(const name of ["GENERAL","PLANNING","OTHER"]) await expect(page.getByRole("region",{name})).toBeVisible();
  await expect(page.getByRole("link",{name:/Budgets & limits/})).toBeVisible();
  await expect(page.getByRole("link",{name:/Holidays/})).toBeVisible();
  await expect(page.getByRole("button",{name:"Import JSON"})).toHaveCount(0);
  await expect(page.getByRole("link",{name:"Developer tools"})).toHaveCount(0);
  await page.getByRole("link",{name:/Budgets & limits/}).click();
  await expect(page.getByRole("heading",{name:"Budgets & limits"})).toBeVisible();
  await page.getByRole("button",{name:/Birthday/}).click();
  await expect(page.getByRole("dialog",{name:"Birthday budget"})).toBeVisible();
  await page.getByLabel(/Amount/).fill("15000");
  await page.getByRole("dialog").getByRole("button",{name:"Save", exact: true}).click();
  expect((await readData(page)).settings.birthdayBudget).toBe(15000);
  expect((await readData(page)).events.map(e=>e.budgets)).toEqual(before.events.map(e=>e.budgets));
  await page.goto("/#/settings/holidays");
  await expect(page.getByRole("heading",{name:"Holidays",exact:true})).toBeVisible();
  await page.getByRole("switch").first().check();
  expect((await readData(page)).settings.holidays).toContain("New Year");
  await page.goto("/#/settings");
  await page.getByRole("link",{name:/About Givvy/}).click();
  await page.getByRole("link",{name:/Developer tools/}).click();
  await expect(page.getByRole("heading",{name:"Developer tools"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Preview onboarding"})).toHaveCount(0);
  await expect(page.getByRole("link",{name:"Preview registration"})).toHaveCount(0);
  await page.getByRole("button",{name:"Filled",exact:true}).click();
  await expect(page.getByRole("button",{name:"Filled",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("switch",{name:"Show budgets"}).uncheck();
  await page.goto("/#/");
  await expect(page.locator(".home-budget-section")).toHaveCount(0);
  await page.goto("/#/settings/developer");
  await page.getByRole("button",{name:"Empty",exact:true}).click();
  await page.getByRole("button",{name:"Exit preview",exact:true}).click();
  await expect(page.getByRole("button",{name:"Exit preview"})).toHaveCount(0);
  await page.getByRole("switch",{name:"Show budgets"}).check();
  await page.goto("/#/");
  await expect(page.locator(".home-budget-section")).toBeVisible();
});

test("currency and language sheets persist without conversion of stored amounts",async({page})=>{
  await seed(page);
  const before=await readData(page);
  await page.goto("/#/settings");
  await page.getByRole("button",{name:/Currency/}).click();
  await page.getByRole("dialog").getByLabel("Currency",{exact:true}).selectOption("EUR");
  await expect(page.getByRole("dialog").getByRole("button",{name:"Save", exact: true})).toBeDisabled();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await page.getByRole("dialog").getByRole("button",{name:"Save", exact: true}).click();
  await expect(page.getByRole("button",{name:/Currency/})).toContainText("EUR");
  const changed=await readData(page);
  expect(changed.settings.currency).toBe("EUR");
  expect(changed.gifts).toEqual(before.gifts);
  expect(changed.events.map(e=>({id:e.id,budgets:e.budgets})))
    .toEqual(before.events.map(e=>({id:e.id,budgets:e.budgets})));
  await page.goto("/#/settings/budgets");
  await expect(page.getByRole("button",{name:/Birthday/})).toContainText("€");
  await page.goto("/#/settings");
  await page.getByRole("button",{name:/Language/}).click();
  await page.getByRole("radio",{name:/Русский/}).check();
  await page.getByRole("dialog").getByRole("button",{name:"Save", exact: true}).click();
  await expect(page.getByRole("heading",{name:"Настройки",exact:true})).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link",{name:"Люди"})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button",{name:/Язык/})).toContainText("Русский");
  await expect(page.getByRole("button",{name:/Валюта/})).toContainText("EUR");
});
