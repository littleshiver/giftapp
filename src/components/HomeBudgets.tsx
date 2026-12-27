import { t } from "../utils/format";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { PersonAvatar } from "./UI";
import { OccasionArt } from "./OccasionArt";
import type { AppData } from "../domain/models";
import { bought, eventBudget, giftsFor, monthSummary, total } from "../domain/selectors";
import { currency, fmtDate, today, locale } from "../utils/format";

/** Monthly summary with independent views of the same underlying gifts:
 * by recipient (the default) or by occasion. No data mutations. */
export function HomeBudgets({ data }: { data: AppData }) {
  const [showCalm, setShowCalm] = useState(false);
  const [view, setView] = useState<"people" | "occasions">("people");
  const [year, baseMonth] = today().slice(0, 7).split("-").map(Number);
  // Open on the month that matters: this one, or the month of the nearest event.
  const [monthOffset, setMonthOffset] = useState(() => {
    const next = data.events.map(event => event.date).filter(value => value >= today()).sort()[0];
    if (!next || monthSummary(data, today().slice(0, 7)).events.length) return 0;
    const [nextYear, nextMonth] = next.split("-").map(Number);
    return (nextYear - year) * 12 + nextMonth - baseMonth;
  });
  const date = new Date(year, baseMonth - 1 + monthOffset, 1);
  const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthLabel = date.toLocaleDateString(locale, { month: "long", year: "numeric" });
  const summary = monthSummary(data, monthKey);
  const planned = summary.committed;
  const spent = summary.bought;
  const remainingPlanned = Math.max(0, planned - spent);
  const percentage = summary.budget > 0 ? Math.round(planned / summary.budget * 100) : 0;
  const spentPercent = summary.budget > 0 ? Math.min(100, spent / summary.budget * 100) : 0;
  const upcomingPercent = summary.budget > 0
    ? Math.min(100 - spentPercent, remainingPlanned / summary.budget * 100)
    : 0;

  const eventsForMonth = new Set(summary.events.map(event => event.id));
  const giftsForMonth = data.gifts.filter(gift => eventsForMonth.has(gift.eventId));
  const personIds = new Set([
    ...summary.events.flatMap(event => event.people),
    ...giftsForMonth.map(gift => gift.personId),
  ]);
  const peopleBudgets = [...personIds].map(id => {
    const person = data.people.find(p => p.id === id);
    const gifts = giftsForMonth.filter(g => g.personId === id);
    const occasions = summary.events.filter(event =>
      event.people.includes(id) || gifts.some(g => g.eventId === event.id),
    );
    const limitEvents = occasions.filter(event =>
      event.people.includes(id) && Number.isFinite(event.budgets[id]),
    );
    return {
      id, person, occasions,
      planned: total(gifts),
      budget: limitEvents.reduce((sum, event) => sum + event.budgets[id], 0),
      hasBudget: limitEvents.length > 0,
    };
  });

  const isOver = (item: { planned: number; budget: number; hasBudget: boolean }) => item.hasBudget && item.planned > item.budget;
  const eventBudgets = summary.events.map(event => ({
    event, planned: total(giftsFor(data, event.id)), budget: eventBudget(event),
    hasBudget: Object.keys(event.budgets).length > 0,
  }));
  // Only trouble is worth space on Home; everything within budget folds away.
  const over = view === "people" ? peopleBudgets.filter(isOver).length : eventBudgets.filter(isOver).length;
  const calm = (view === "people" ? peopleBudgets.length : eventBudgets.length) - over;
  const amount = (item: { planned: number; budget: number; hasBudget: boolean }) =>
    <span className="home-month-budget-person-total">
      <strong>{currency(item.planned)}</strong>
      <small>{isOver(item) ? <><AlertCircle size={13} aria-hidden="true"/>{t(`${currency(item.planned - item.budget)} over`, `больше на ${currency(item.planned - item.budget)}`)}</>
        : item.hasBudget ? t(`of ${currency(item.budget)}`, `из ${currency(item.budget)}`) : t("No limit", "Без лимита")}</small>
    </span>;
  const personRow = (item: typeof peopleBudgets[number]) => (
    <Link className={`home-month-budget-person ${isOver(item) ? "is-over" : ""}`} key={item.id} to={`/people/${item.id}`}>
      <PersonAvatar person={item.person} className="home-month-budget-avatar"/>
      <span className="home-month-budget-person-name">
        <strong>{item.person?.name || t("Deleted person", "Профиль удалён")}</strong>
        <small>{item.occasions.map(event => event.name).join(" · ")}</small>
      </span>
      {amount(item)}
    </Link>
  );
  const eventRow = (item: typeof eventBudgets[number]) => (
    <Link className={`home-month-budget-person home-month-budget-occasion ${isOver(item) ? "is-over" : ""}`} key={item.event.id} to={`/events/${item.event.id}`}>
      <span className="home-month-budget-event-art"><OccasionArt event={item.event}/></span>
      <span className="home-month-budget-person-name">
        <strong>{item.event.name}</strong>
        <small>{fmtDate(item.event.date)}</small>
      </span>
      {amount(item)}
    </Link>
  );

  return (
    <section className="home-budget-section" aria-labelledby="home-budgets-title">
      <h2 className="home-section-heading" id="home-budgets-title">{t("Gift budgets","Бюджеты подарков")}</h2>
      <article className={`home-month-budget-card ${planned > summary.budget ? "is-over" : ""}`}>
        <div className="home-month-budget-nav" aria-label={t("Budget month","Месяц бюджета")}>
          <button type="button" aria-label={t("Previous month","Предыдущий месяц")} onClick={() => setMonthOffset(n => n - 1)}>
            <ChevronLeft size={19} aria-hidden="true"/>
          </button>
          <div className="home-month-budget-month">
            <CalendarDays size={16} aria-hidden="true"/>
            <strong>{monthLabel}</strong>
          </div>
          <button type="button" aria-label={t("Next month","Следующий месяц")} onClick={() => setMonthOffset(n => n + 1)}>
            <ChevronRight size={19} aria-hidden="true"/>
          </button>
        </div>

        <div className="home-month-budget-numbers">
          <div className="home-month-budget-stat">
            <span className="home-month-budget-kicker">{t("Planned gifts","Запланировано")}</span>
            <strong className="home-month-budget-value">{currency(planned)}</strong>
          </div>
          <div className="home-month-budget-stat home-month-budget-limit">
            <strong>{t("of","из")} {currency(summary.budget)}</strong>
          </div>
        </div>
        <div className="home-month-budget-track" role="progressbar"
          aria-label={monthLabel + t(" planned gift budget",": запланировано")}
          aria-valuemin={0} aria-valuemax={Math.max(summary.budget, 1)}
          aria-valuenow={Math.min(planned, Math.max(summary.budget,1))}>
          <span className="home-month-budget-spent" style={{width:`${spentPercent}%`}}/>
          <span className="home-month-budget-to-buy" style={{width:`${upcomingPercent}%`}}/>
        </div>
        <div className="home-month-budget-meta">
          <span><i className="home-budget-dot home-budget-dot-spent"/>{t("Spent","Потрачено")} {currency(spent)}</span>
          <span><i className="home-budget-dot home-budget-dot-planned"/>{t("To buy","Купить на")} {currency(remainingPlanned)}</span>
          {summary.budget > 0 && <span>{percentage}%</span>}
        </div>
        {planned > summary.budget && (
          <p className="home-budget-warning" role="status">
            <AlertCircle size={16} aria-hidden="true"/>{t(`${currency(planned - summary.budget)} over budget`,`Больше бюджета на ${currency(planned - summary.budget)}`)}
          </p>
        )}

        <div className="home-month-budget-tabs" role="group" aria-label={t("Budget breakdown","Разбивка бюджета")}>
          <button type="button" className={view === "people" ? "is-active" : ""}
            aria-pressed={view === "people"} onClick={() => setView("people")}>
            {t("By people","По людям")}
          </button>
          <button type="button" className={view === "occasions" ? "is-active" : ""}
            aria-pressed={view === "occasions"} onClick={() => setView("occasions")}>
            {t("By event","По событиям")}
          </button>
        </div>
        <div className="home-month-budget-people" aria-live="polite">
          {view === "people" ? peopleBudgets.filter(isOver).map(personRow) : eventBudgets.filter(isOver).map(eventRow)}
          {calm > 0 && <button type="button" className="home-budget-calm" aria-expanded={showCalm} onClick={() => setShowCalm(!showCalm)}>
            {over ? t(`The rest are within budget: ${calm}`, `Остальные в рамках бюджета: ${calm}`)
              : t(`Everything is within budget: ${calm}`, `Всё в рамках бюджета: ${calm}`)}
            <ChevronDown size={17} strokeWidth={2.4} aria-hidden="true"/>
          </button>}
          {showCalm && (view === "people" ? peopleBudgets.filter(item => !isOver(item)).map(personRow)
            : eventBudgets.filter(item => !isOver(item)).map(eventRow))}
          {!calm && !over && <p className="home-budget-empty">{t("No events this month.", "В этом месяце нет событий.")}</p>}
        </div>
      </article>
    </section>
  );
}
