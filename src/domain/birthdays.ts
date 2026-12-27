import type { AppData, Event } from "./models";
import { iso, resolveLanguage, t, today } from "../utils/format";

/** Accept legacy YYYY-MM-DD birthdays and the new month/day-only profile format. */
export function birthdayMonthDay(birthday: string): string {
  const parts = /^(?:\d{4}-)?(\d{2})-(\d{2})$/.exec(birthday);
  if (!parts) return "";
  const month = Number(parts[1]), day = Number(parts[2]);
  // Leap-year reference permits February 29 without assuming a birth year.
  const reference = new Date(2000, month - 1, day, 12);
  return reference.getMonth() === month - 1 && reference.getDate() === day
    ? `${parts[1]}-${parts[2]}` : "";
}

export function nextBirthdayDate(birthday: string, from = today()): string {
  const monthDay = birthdayMonthDay(birthday);
  if (!monthDay) return "";
  const [month, day] = monthDay.split("-").map(Number);
  const firstYear = Number(from.slice(0, 4));
  for (let year = firstYear; year < firstYear + 9; year++) {
    const candidate = new Date(year, month - 1, day, 12);
    if (candidate.getMonth() === month - 1 && candidate.getDate() === day) {
      const date = iso(candidate);
      if (date >= from) return date;
    }
  }
  return "";
}

const autoBirthdayName = /^(?:.+['’]s birthday|День рождения: .+)$/;
export const birthdayTitle = (name: string, language: "en" | "ru") =>
  language === "ru" ? `День рождения: ${name}` : `${name}'s birthday`;

/**
 * Materialize only the next birthday plan. Earlier years and their gifts stay
 * untouched, so last year's Bought statuses never belong to a new occasion.
 * Existing single-recipient birthday plans are reused rather than duplicated.
 */
export function ensureBirthdayOccasions(data: AppData, from = today()): AppData {
  const events: Event[] = [...data.events];
  const language = resolveLanguage(data.settings);
  let changed = false;
  for (const person of data.people) {
    const next = nextBirthdayDate(person.birthday, from);
    if (!next) continue;
    const year = next.slice(0, 4);
    const eligible = (event: Event) =>
      event.kind === "birthday" && event.people.length === 1 &&
      event.people[0] === person.id && event.date.slice(0, 4) === year;
    // Explicitly linked future plan wins; next match reuses legacy records.
    const index = events.findIndex((e) => eligible(e) && e.birthdayPersonId === person.id && e.date >= from);
    const exact = events.findIndex((e) => eligible(e) && e.date === next);
    const found = index >= 0 ? index : exact;
    if (found >= 0) {
      const prior = events[found];
      const canonicalName = birthdayTitle(person.name, language);
      const updated = {
        ...prior, birthdayPersonId: person.id, date: next,
        name: canonicalName,
      };
      if (prior.birthdayPersonId !== updated.birthdayPersonId ||
          prior.date !== updated.date || prior.name !== updated.name) {
        events[found] = updated;
        changed = true;
      }
    } else {
      const priorBirthday = events
        .filter((e) => e.kind === "birthday" && e.people.length === 1 &&
          e.people[0] === person.id && e.date < next)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      events.push({
        id: `birthday:${person.id}:${year}`,
        name: birthdayTitle(person.name, language),
        date: next,
        kind: "birthday",
        birthdayPersonId: person.id,
        people: [person.id],
        budgets: { [person.id]: data.settings.birthdayBudget },
        enabled: true,
        reminderDays: priorBirthday?.reminderDays,
      });
      changed = true;
    }
  }
  // Past birthdays follow the language too, unless someone renamed them.
  events.forEach((event, index) => {
    const person = event.birthdayPersonId && data.people.find((p) => p.id === event.birthdayPersonId);
    if (!person || !autoBirthdayName.test(event.name)) return;
    const name = birthdayTitle(person.name, language);
    if (name === event.name) return;
    events[index] = { ...event, name };
    changed = true;
  });
  // If someone changes or clears a birthday, retire outdated *unstarted*
  // future plans. Never delete an occasion that already contains gifts.
  const nextDates = new Map(data.people.map((p) =>
    [p.id, nextBirthdayDate(p.birthday, from)] as const,
  ));
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.kind !== "birthday" || !event.birthdayPersonId || event.date < from) continue;
    if (event.date === nextDates.get(event.birthdayPersonId)) continue;
    if (data.gifts.some((g) => g.eventId === event.id)) continue;
    events.splice(i, 1);
    changed = true;
  }
  return changed ? { ...data, events } : data;
}

/** Keeps the person's birthday as the source of truth for newly edited profiles. */
export function birthdayFromParts(month: string, day: string, year: string): string {
  if (!month && !day && !year) return "";
  if (!month || !day) throw Error(t("Choose both the month and the day.", "Выберите и месяц, и день."));
  const mm = month.padStart(2, "0"), dd = day.padStart(2, "0");
  if (!birthdayMonthDay(`${mm}-${dd}`)) throw Error(t("Enter a valid birthday.", "Такой даты не бывает."));
  if (!year) return `${mm}-${dd}`;
  if (!/^\d{4}$/.test(year) || +year < 1900 || +year > new Date().getFullYear()) {
    throw Error(t("Enter a valid birth year or leave it blank.", "Проверьте год рождения или оставьте поле пустым."));
  }
  const full = `${year}-${mm}-${dd}`;
  const date = new Date(`${full}T12:00:00`);
  if (Number.isNaN(date.valueOf()) || iso(date) !== full) {
    throw Error(t("That day does not exist in the selected birth year.", "В этом году не было такого дня."));
  }
  return full;
}

/** Days a month can have; February allows 29 because the year is optional. */
export const daysInMonth = (month: string) =>
  month ? new Date(2000, Number(month), 0).getDate() : 31;

/** Age is shown only for an actual, valid birth year, never for month/day-only dates. */
export function ageFromBirthday(birthday:string,asOf=today()):number|null {
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
  if(!match||!birthdayMonthDay(birthday))return null;
  const [birthYear,month,day]=match.slice(1).map(Number);
  const d=new Date(birthYear,month-1,day,12);
  if(iso(d)!==birthday)return null;
  const [year,currentMonth,currentDay]=asOf.split("-").map(Number);
  const age=year-birthYear-(currentMonth<month || (currentMonth===month&&currentDay<day)?1:0);
  return age>=0 && age<=130?age:null;
}
