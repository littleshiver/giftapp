import type { AppData, Event } from "./models";
import { iso, today, uid } from "../utils/format";
import { hanukkahFirstDays, nextOccurrence } from "./onboarding";

/** Holidays with no fixed date follow the country people of that language live in. */
type Language = "en" | "ru";
export interface Holiday {
  key: string;
  en: string;
  ru: string;
  /** Short hint next to the name while the holiday is off. */
  when: Record<Language, string>;
  /** Older saves stored this name instead of the key. */
  legacy?: string;
  next: (from: string, language: Language) => string;
}
const fixed = (monthDay: string) => (from: string) => nextOccurrence(monthDay, from);
const listed = (dates: string[]) => (from: string) => dates.find((date) => date >= from) ?? "";
/** nth Sunday (0) or other weekday of a month; -1 means the last one. */
function weekday(year: number, month: number, day: number, nth: number) {
  if (nth < 0) {
    const last = new Date(year, month, 0, 12);
    last.setDate(last.getDate() - ((last.getDay() - day + 7) % 7));
    return iso(last);
  }
  const first = new Date(year, month - 1, 1, 12);
  return iso(new Date(year, month - 1, 1 + ((day - first.getDay() + 7) % 7) + (nth - 1) * 7, 12));
}
const yearly = (inYear: (year: number, language: Language) => string) =>
  (from: string, language: Language) => {
    const year = Number(from.slice(0, 4)), date = inYear(year, language);
    return date >= from ? date : inYear(year + 1, language);
  };
/** Western Easter (Gregorian) for English, Orthodox Easter for Russian. */
export function easter(year: number, language: Language) {
  if (language === "ru") {
    const d = (19 * (year % 19) + 15) % 30;
    const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
    // Julian date plus the 13 days between the calendars (valid until 2099).
    return iso(new Date(year, 2, 22 + d + e + 13, 12));
  }
  const a = year % 19, b = Math.floor(year / 100), c = year % 100,
    d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433),
    month = Math.floor((h + l - 7 * m + 90) / 25),
    day = (h + l - 7 * m + 33 * month + 19) % 32;
  return iso(new Date(year, month - 1, day, 12));
}
const varies = { en: "date varies", ru: "дата меняется" };

export const popularHolidays: Holiday[] = [
  { key: "newyear", legacy: "New Year", en: "New Year", ru: "Новый год",
    when: { en: "Dec 31", ru: "31 декабря" }, next: fixed("12-31") },
  { key: "valentines", en: "Valentine's Day", ru: "День святого Валентина",
    when: { en: "Feb 14", ru: "14 февраля" }, next: fixed("02-14") },
  { key: "defenders-day", en: "Defender of the Fatherland Day", ru: "23 Февраля",
    when: { en: "Feb 23", ru: "23 февраля" }, next: fixed("02-23") },
  { key: "womens-day", legacy: "International Women's Day", en: "International Women's Day", ru: "8 Марта",
    when: { en: "Mar 8", ru: "8 марта" }, next: fixed("03-08") },
  { key: "mothers-day", en: "Mother's Day", ru: "День матери",
    when: { en: "second Sunday of May", ru: "последнее воскресенье ноября" },
    next: yearly((year, language) => language === "ru" ? weekday(year, 11, 0, -1) : weekday(year, 5, 0, 2)) },
  { key: "fathers-day", en: "Father's Day", ru: "День отца",
    when: { en: "third Sunday of June", ru: "третье воскресенье октября" },
    next: yearly((year, language) => weekday(year, language === "ru" ? 10 : 6, 0, 3)) },
  { key: "halloween", en: "Halloween", ru: "Хеллоуин",
    when: { en: "Oct 31", ru: "31 октября" }, next: fixed("10-31") },
];
export const seasonalHolidays: Holiday[] = [
  { key: "christmas", legacy: "Christmas", en: "Christmas", ru: "Рождество",
    when: { en: "Dec 25", ru: "25 декабря" }, next: fixed("12-25") },
  { key: "orthodox-christmas", en: "Orthodox Christmas", ru: "Православное Рождество",
    when: { en: "Jan 7", ru: "7 января" }, next: fixed("01-07") },
  { key: "lunar-new-year", en: "Lunar New Year", ru: "Лунный Новый год", when: varies,
    next: listed(["2026-02-17", "2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03", "2031-01-23",
      "2032-02-11", "2033-01-31", "2034-02-19", "2035-02-08", "2036-01-28"]) },
  { key: "easter", en: "Easter", ru: "Пасха", when: varies, next: yearly(easter) },
  { key: "diwali", en: "Diwali", ru: "Дивали", when: varies,
    next: listed(["2026-11-08", "2027-10-29", "2028-10-17", "2029-11-05", "2030-10-26", "2031-11-14"]) },
  { key: "hanukkah", legacy: "Hanukkah", en: "Hanukkah", ru: "Ханука", when: varies,
    next: listed(hanukkahFirstDays) },
  { key: "thanksgiving", en: "Thanksgiving", ru: "День благодарения",
    when: { en: "fourth Thursday of November", ru: "США, четвёртый четверг ноября" },
    next: yearly((year) => weekday(year, 11, 4, 4)) },
];

/** The coming event of a holiday, including one that was created by hand. */
export const holidayEvent = (data: AppData, holiday: Holiday, from = today()): Event | undefined => {
  const names = [holiday.en, holiday.ru, holiday.legacy].map((name) => name?.toLocaleLowerCase());
  return data.events
    .filter((event) => event.date >= from && event.kind !== "birthday" &&
      (event.holidayKey === holiday.key || names.includes(event.name.trim().toLocaleLowerCase())))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
};

export function setHoliday(data: AppData, holiday: Holiday, on: boolean, language: Language, from = today()):
  { data: AppData; event?: Event; kept?: boolean } {
  const id = holiday.legacy || holiday.key;
  const chosen = (data.settings.holidays || []).filter((item) => item !== id && item !== holiday.key);
  const settings = { ...data.settings, holidays: on ? [...chosen, id] : chosen };
  if (holiday.key === "christmas" || holiday.key === "hanukkah") settings[holiday.key] = on;
  const existing = holidayEvent(data, holiday, from);
  if (on) {
    const event: Event = existing ? { ...existing, enabled: true } : {
      id: uid(), name: language === "ru" ? holiday.ru : holiday.en,
      date: holiday.next(from, language), kind: "holiday", holidayKey: holiday.key,
      people: [], budgets: {}, enabled: true,
    };
    if (!event.date) return { data };
    return {
      event,
      data: {
        ...data, settings,
        events: existing ? data.events.map((item) => item.id === event.id ? event : item) : [...data.events, event],
      },
    };
  }
  // Never hide an event that already has gifts: that would look like lost data.
  if (existing && data.gifts.some((gift) => gift.eventId === existing.id)) return { data, event: existing, kept: true };
  return {
    data: {
      ...data, settings,
      events: existing
        ? data.events.map((item) => item.id === existing.id ? { ...item, enabled: false } : item)
        : data.events,
    },
  };
}
