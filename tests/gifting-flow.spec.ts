import {test,expect} from "@playwright/test";
import {fixture,seed,readData} from "./fixtures";

test("empty occasion can create its first person directly from the recipient picker",async({page})=>{
  const data=fixture();
  data.people=[];
  data.events=data.events.filter(e=>e.id==="e2").map(e=>({...e,people:[],budgets:{}}));
  data.gifts=[];
  data.ideas=[];
  await seed(page,data);
  await page.goto("/#/events/e2");
  await expect(page.locator(".event-recipient-prompt")).toContainText("Who gets gifts?");
  await page.getByRole("button",{name:"Choose people"}).click();
  await expect(page.getByRole("dialog",{name:"Who gets gifts?"})).toBeVisible();
  await expect(page.getByRole("dialog").getByText("No people to choose yet")).toBeVisible();
  await page.getByRole("button",{name:"Add a person"}).click();
  await expect(page.getByRole("dialog",{name:"Add person"})).toBeVisible();
  await page.getByLabel("Name",{exact:true}).fill("Alex");
  await page.getByRole("button",{name:"Save", exact: true}).click();
  const d=await readData(page);
  const person=d.people.find(p=>p.name==="Alex");
  expect(person).toBeTruthy();
  expect(d.events.find(e=>e.id==="e2").people).toContain(person.id);
  await page.goto("/#/events/e2");
  await expect(page.locator(".recipient-gifts-empty")).toBeVisible();
  await page.getByRole("button",{name:/Choose a gift for Alex/}).click();
  await expect(page.getByRole("dialog",{name:"Gift for Alex"})).toBeVisible();
  // No ideas of their own yet: only their own text and ideas from Givvy.
  await expect(page.getByRole("button",{name:/Add your own gift/})).toBeVisible();
  await expect(page.getByRole("region",{name:"Your ideas"})).toHaveCount(0);
  await expect(page.getByRole("region",{name:"Ideas from Givvy"})).toBeVisible();
});

test("the gift picker isolates personal saved ideas from service suggestions",async({page})=>{
  await seed(page);
  await page.goto("/#/events/e1");
  await page.getByRole("button",{name:/Choose a gift for Anna/}).click();
  const dialog=page.getByRole("dialog",{name:"Gift for Anna"});
  await expect(dialog).toBeVisible();
  const own=dialog.getByRole("region",{name:"Your ideas"}),givvy=dialog.getByRole("region",{name:"Ideas from Givvy"});
  await expect(own.getByRole("button",{name:"Use idea Ceramic mug"})).toBeVisible();
  await expect(own.getByRole("button",{name:/Use suggestion/})).toHaveCount(0);
  await expect(givvy.getByRole("button",{name:/Use suggestion/}).first()).toBeVisible();
  const before=(await readData(page)).ideas.length;
  await dialog.getByRole("button",{name:/Use suggestion/}).first().click();
  await expect(page.getByRole("dialog",{name:"Add gift"})).toBeVisible();
  await page.getByRole("button",{name:"Save", exact: true}).click();
  await expect(page.getByRole("dialog",{name:"Gift details"})).toBeVisible();
  expect((await readData(page)).ideas.length).toBe(before);
});

test("turning on a holiday creates its event and asks who gets gifts",async({page})=>{
  await seed(page);
  await page.goto("/#/settings/holidays");
  await page.getByRole("switch",{name:/Valentine's Day/}).check();
  const who=page.getByRole("dialog",{name:"Who gets gifts?"});
  await who.getByLabel("Include Denis").check();
  await who.getByRole("button",{name:"Save",exact:true}).click();
  let data=await readData(page);
  expect(data.settings.holidays).toContain("valentines");
  expect(data.events.find(e=>e.holidayKey==="valentines")).toMatchObject({date:"2027-02-14",people:["p2"],budgets:{}});
  // The choice of people can wait: the event is still in the calendar.
  await page.getByRole("switch",{name:/International Women's Day/}).check();
  await who.getByRole("button",{name:"Close"}).click();
  await page.reload();
  await expect(page.getByRole("switch",{name:/International Women's Day/})).toBeChecked();
  data=await readData(page);
  expect(data.events.filter(e=>e.holidayKey==="womens-day")).toHaveLength(1);
  await page.getByRole("switch",{name:/International Women's Day/}).uncheck();
  expect((await readData(page)).events.find(e=>e.holidayKey==="womens-day").enabled).toBe(false);
  await page.goto("/#/");
  await expect(page.locator(".home-events")).toContainText("Valentine's Day");
  await expect(page.locator(".home-events")).not.toContainText("Women's Day");
});
test("a holiday with gifts stays in the calendar when it is turned off",async({page})=>{
  await seed(page);
  await page.goto("/#/settings/holidays");
  await page.getByRole("switch",{name:/Valentine's Day/}).check();
  await page.getByRole("dialog").getByLabel("Include Denis").check();
  await page.getByRole("dialog").getByRole("button",{name:"Save",exact:true}).click();
  const event=(await readData(page)).events.find(e=>e.holidayKey==="valentines");
  await page.goto("/#/events/"+event.id);
  await page.getByRole("button",{name:"Choose a gift for Denis"}).click();
  await page.getByRole("button",{name:/Add your own gift/}).click();
  await page.getByLabel("Gift name").fill("Chocolate");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await page.goto("/#/settings/holidays");
  await page.getByRole("switch",{name:/Valentine's Day/}).click();
  await expect(page.locator(".app-toast")).toContainText("already has gifts");
  await expect(page.getByRole("switch",{name:/Valentine's Day/})).toBeChecked();
  expect((await readData(page)).gifts.some(g=>g.name==="Chocolate")).toBe(true);
});
