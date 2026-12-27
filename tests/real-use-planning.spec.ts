import {test,expect} from "@playwright/test";
import {fixture,seed,readData} from "./fixtures";

test("a recipient's budget fits one line, opens on tap, and the group collapses without losing add",async({page})=>{
  await seed(page);await page.goto("/#/events/e2");
  const denis=page.locator(".event-recipient-group").nth(1);
  const budget=denis.locator(".budget-line");
  await expect(budget).toContainText(/4\s800\s₽ of 5\s000\s₽/);
  expect((await budget.getByRole("button").boundingBox())!.height).toBeLessThanOrEqual(48);
  await budget.getByRole("button").click();
  await expect(budget.locator("dl")).toContainText("To buy");
  await expect(budget.locator("dl")).toContainText(/Left\s*200/);
  await denis.getByRole("button",{name:"Collapse Denis"}).click();
  await expect(denis.locator(".event-gift-entry")).toHaveCount(0);
  await expect(budget).toBeVisible();
  await denis.getByRole("button",{name:"Choose a gift for Denis"}).click();
  await page.getByRole("dialog",{name:"Gift for Denis"}).getByRole("button",{name:"Close"}).click();
  await denis.getByRole("button",{name:"Expand Denis"}).click();
  await expect(denis.locator(".event-gift-entry")).toHaveCount(1);
  // A single recipient has the same numbers as the event, so they show once.
  await page.goto("/#/events/e1");
  await expect(page.locator(".budget-line")).toHaveCount(1);
});

test("many recipient gifts use a grid with a Show all control, never a horizontal carousel",async({page})=>{
  const data=fixture();
  for(let i=0;i<6;i++)data.gifts.push({...data.gifts[1],id:`extra-${i}`,eventId:"e2",personId:"p1",name:`Idea ${i}`});
  await seed(page,data);await page.setViewportSize({width:320,height:700});
  await page.goto("/#/events/e2");
  const anna=page.locator(".event-recipient-group").first();
  await expect(anna.locator(".event-gift-entry")).toHaveCount(4);
  const layout=await anna.locator(".event-gift-shelf").evaluate(el=>({
    display:getComputedStyle(el).display,scroll:el.scrollWidth,client:el.clientWidth,
  }));
  expect(layout.display).toBe("grid");
  expect(layout.scroll).toBeLessThanOrEqual(layout.client+2);
  await anna.getByRole("button",{name:"Show all 6 gifts"}).click();
  await expect(anna.locator(".event-gift-entry")).toHaveCount(6);
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth",320);
  await anna.getByRole("button",{name:"Show fewer"}).click();
  await expect(anna.locator(".event-gift-entry")).toHaveCount(4);
});

test("opening a saved idea is read-only; saving it to an occasion preserves the original idea",async({page})=>{
  await seed(page);await page.goto("/#/ideas");
  const before=await readData(page);
  await page.getByRole("button",{name:"View idea Ceramic mug"}).click();
  const sheet=page.getByRole("dialog",{name:"Gift idea"});
  await expect(sheet).toContainText("Ceramic mug");
  await expect(sheet.locator("input,textarea,select")).toHaveCount(0);
  expect((await readData(page)).ideas).toEqual(before.ideas);
  await sheet.getByRole("button",{name:"Edit idea"}).click();
  const edit=page.getByRole("dialog",{name:"Edit idea"});
  await expect(edit.getByRole("combobox",{name:"Event"})).toHaveValue("");
  await edit.getByRole("combobox",{name:"Event"}).selectOption("e2");
  await edit.getByRole("button",{name:"Save", exact: true}).click();
  const after=await readData(page);
  expect(after.ideas.find(i=>i.id==="i1")).toEqual(before.ideas.find(i=>i.id==="i1"));
  const planned=after.gifts.find(g=>g.name==="Ceramic mug"&&g.eventId==="e2");
  expect(planned).toBeTruthy();
  expect(planned!.id).not.toBe("i1");
  expect(planned!.sourceIdeaId).toBe("i1");
});

test("gift picker distinguishes preview from choosing and keeps its recipient context",async({page})=>{
  await seed(page);await page.goto("/#/events/e1");
  await page.getByRole("button",{name:"Choose a gift for Anna"}).click();
  const picker=page.getByRole("dialog",{name:"Gift for Anna"});
  await expect(picker.getByRole("button",{name:"Use idea Ceramic mug"})).toBeVisible();
  await picker.getByRole("region",{name:"Your ideas"}).getByRole("button",{name:"View idea Ceramic mug"}).click();
  const preview=page.getByRole("dialog",{name:"Gift idea"});
  await expect(preview).toContainText("Ceramic mug");
  await preview.getByRole("button",{name:"Choose for this event"}).click();
  const editor=page.getByRole("dialog",{name:"Add gift"});
  await expect(editor.getByRole("combobox",{name:"Event"})).toHaveValue("e1");
  await expect(editor.getByRole("combobox",{name:"For"})).toHaveValue("p1");
});

test("custom dropdowns are readable and have an inset arrow matching the recipients control",async({page})=>{
  await seed(page);await page.goto("/#/events/e2");
  await page.getByRole("button",{name:"Edit",exact:true}).click();
  const sheet=page.getByRole("dialog",{name:"Edit event"});
  const styles=await sheet.locator('input[name="date"]').evaluate(el=>{
    const css=getComputedStyle(el);return {height:el.getBoundingClientRect().height,radius:css.borderRadius,size:css.fontSize};
  });
  const recipients=await sheet.locator(".event-recipient-trigger").evaluate(el=>{
    const css=getComputedStyle(el);return {height:el.getBoundingClientRect().height,radius:css.borderRadius,size:css.fontSize};
  });
  expect(styles.size).toBe("16px");
  expect(recipients.size).toBe("16px");
  expect(Math.abs(styles.height-recipients.height)).toBeLessThanOrEqual(1);
  expect(styles.radius).toBe(recipients.radius);
});
