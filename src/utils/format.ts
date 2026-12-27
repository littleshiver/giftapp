export let locale = "en-US";
export const supportedCurrencies = ["RUB", "USD", "EUR", "GBP", "VND", "THB", "KZT", "CAD", "AUD", "CHF", "JPY", "SGD", "CNY", "INR", "AED", "TRY", "ILS", "PLN", "GEL"] as const;
export let currencyCode = "RUB";
/** The phone's own language, used until someone picks one in Settings. */
export function deviceLanguage(): "en" | "ru" {
  if (typeof navigator === "undefined") return "en";
  return /^ru\b/i.test(navigator.languages?.[0] || navigator.language || "") ? "ru" : "en";
}
export const resolveLanguage = (settings: {language?: "en" | "ru"}) =>
  settings.language ?? deviceLanguage();
export let language: "en" | "ru" = deviceLanguage();
export function setFormatPreferences(settings: {language?: "en" | "ru"; currency?: string}) {
  language = resolveLanguage(settings);
  locale = language === "ru" ? "ru-RU" : "en-US";
  currencyCode = supportedCurrencies.some(code => code === settings.currency) ? settings.currency! : "RUB";
}
export const t = (english: string, russian: string) => language === "ru" ? russian : english;
export const currencyUnit = () => currencyCode === "RUB" ? "₽" : currencyCode;
export const iso = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const today = () => iso(new Date());
export const parseDate = (d: string) => new Date(`${d}T12:00:00`);
export const fmtDate = (d: string) =>
  parseDate(d).toLocaleDateString(locale, { month: "short", day: "numeric" });
export const longDate = (d: string) =>
  parseDate(d).toLocaleDateString(locale, { month: "long", day: "numeric" });
export const fullDate = (d: string) =>
  parseDate(d).toLocaleDateString(locale, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
export const monthName = (d: Date) =>
  d.toLocaleDateString(locale, { month: "long", year: "numeric" });
export const currency = (n = 0) => currencyCode === "RUB"
  ? `${n.toLocaleString("ru-RU", {maximumFractionDigits: 2})} ₽`
  : new Intl.NumberFormat(locale, {style:"currency", currency:currencyCode, currencyDisplay:"narrowSymbol", minimumFractionDigits:0, maximumFractionDigits:["VND","JPY"].includes(currencyCode) ? 0 : 2}).format(n);
/** Zero means "not filled in yet", so it is never shown as a real price. */
export const priceText = (n = 0) => n > 0 ? currency(n) : t("No price yet", "цена не указана");
/** Russian needs three forms (1 подарок, 2 подарка, 5 подарков). */
export function plural(n: number, one: string, few: string, many: string) {
  const tens = n % 100, ones = n % 10;
  if (ones === 1 && tens !== 11) return one;
  if (ones >= 2 && ones <= 4 && !(tens >= 12 && tens <= 14)) return few;
  return many;
}
export const uid = () => crypto.randomUUID();
/** "today", "tomorrow", "in 23 days" for a date that has not passed. */
export function inDays(n: number) {
  if (n <= 0) return t("today", "сегодня");
  if (n === 1) return t("tomorrow", "завтра");
  return t(`in ${n} days`, `через ${n} ${plural(n, "день", "дня", "дней")}`);
}
