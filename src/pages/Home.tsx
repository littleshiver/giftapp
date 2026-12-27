import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Check, ChevronRight, Gift as GiftIcon, Lightbulb, ShoppingBasket, UsersRound } from "lucide-react";
import { Section, Photo } from "../components/UI";
import { EmptyState } from "../components/EmptyState";
import { HomeBrand } from "../components/HomeBrand";
import { HomeBudgets } from "../components/HomeBudgets";
import { HomeInspiration } from "../components/HomeInspiration";
import { OccasionArt } from "../components/OccasionArt";
import { daysUntilDate } from "../components/CountdownBadge";
import { useApp } from "../state/AppState";
import type { Event } from "../domain/models";
import { enabledEvents, giftsFor } from "../domain/selectors";
import { eventStatus } from "../domain/planning";
import { fmtDate, inDays, t, today } from "../utils/format";

/** Four events fit one phone screen; the calendar holds the rest. */
const VISIBLE_EVENTS = 4;
const tints = ["#FFF0E6", "#EDF9F1", "#FFF0F5", "#EFF5FF"];

/** One event, once: when it is, what is ready and the single next step. */
function EventPlan({ event, tint }: { event: Event; tint: string }) {
  const { data, setUi, openGiftFlow } = useApp();
  const status = eventStatus(data, event);
  const gifts = giftsFor(data, event.id);
  const without = event.people.filter((id) => !giftsFor(data, event.id, id).length);
  const label = status.kind === "nobody" ? t("Nobody chosen", "Никто не выбран")
    : status.kind === "missing"
      ? status.people === event.people.length ? t("No gift yet", "Нет подарка")
        : t(`No gift for ${status.people} of ${event.people.length}`, `Нет подарка: ${status.people} из ${event.people.length}`)
      : status.kind === "to_buy" ? t(`To buy: ${status.count}`, `Купить: ${status.count}`)
        : t("Ready", "Готово");
  const Icon = status.kind === "nobody" ? UsersRound : status.kind === "missing" ? GiftIcon
    : status.kind === "to_buy" ? ShoppingBasket : Check;
  return <article className="home-event" data-status={status.kind}>
    <Link data-ph="home-open-event" className="home-event-main" to={`/events/${event.id}`}>
      <span className="home-event-art" style={{ background: tint }} aria-hidden="true">
        {event.image ? <Photo src={event.image} name=""/> : <OccasionArt event={event}/>}
      </span>
      <span className="home-event-copy">
        <strong>{event.name}</strong>
        <small>{fmtDate(event.date)}, {inDays(daysUntilDate(event.date))}</small>
      </span>
      <ChevronRight size={19} aria-hidden="true"/>
    </Link>
    <div className="home-event-foot">
      <span className={`home-event-status is-${status.kind}`}><Icon size={15} strokeWidth={2.4} aria-hidden="true"/>{label}</span>
      {status.kind === "nobody"
        ? <button type="button" data-ph="home-choose-people" onClick={() => setUi({ recipientPickerEventId: event.id })}>
          {t("Choose people", "Выбрать людей")}</button>
        : status.kind === "missing"
          ? <button type="button" data-ph="home-choose-gift"
            onClick={() => openGiftFlow({ eventId: event.id, personId: without.length === 1 ? without[0] : undefined })}>
            {t("Choose a gift", "Выбрать подарок")}</button>
          : <span className="home-event-gifts" aria-hidden="true">
            {gifts.slice(0, 3).map((gift) => <span key={gift.id}><Photo src={gift.image} name=""/></span>)}
          </span>}
    </div>
  </article>;
}

export function Home() {
  const { data, ui, setUi, openEditor, budgetsEnabled, discoverEnabled } = useApp();
  const upcoming = enabledEvents(data).filter((event) => event.date >= today());
  useEffect(() => {
    if (ui.greetingDismissed) return;
    // Scroll restoration and router scrollTo are not user interactions.
    // Dismiss only after a real wheel, touch or keyboard scroll intention.
    let userScrolled = false;
    const onIntent = () => { userScrolled = true; };
    const onKey = (event: KeyboardEvent) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "End", "Home"].includes(event.key)) {
        onIntent();
      }
    };
    const dismissOnScroll = () => {
      if (userScrolled && window.scrollY > 24) setUi({ greetingDismissed: true });
    };
    window.addEventListener("wheel", onIntent, { passive: true });
    window.addEventListener("touchmove", onIntent, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", dismissOnScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", onIntent);
      window.removeEventListener("touchmove", onIntent);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", dismissOnScroll);
    };
  }, [ui.greetingDismissed]);

  // The greeting is a welcome on first arrival, not on each client-side
  // return to Home. A full browser reload recreates the ephemeral UI state.
  useEffect(() => () => setUi({ greetingDismissed: true }), []);

  return (
    <>
      <header className="home-heading">
        <HomeBrand />
        <div className={`home-greeting-wrap ${ui.greetingDismissed ? "is-dismissed" : ""}`}>
          <h1 className={`home-greeting ${ui.greetingDismissed ? "is-dismissed" : ""}`}
            aria-hidden={ui.greetingDismissed}>
            {t("Hi,","Привет,")} {data.settings.name?.trim() || t("there","друг")}
            <span className="greeting-wave" role="img" aria-label={t("waving hand","машет рукой")}>👋</span>
          </h1>
        </div>
      </header>
      <section>
        <Section title={t("Coming up", "Скоро")}>
          <Link data-ph="home-view-calendar" className="section-link" to="/events">
            {t("View calendar", "Календарь")}
            <ArrowRight size={16} />
          </Link>
        </Section>
        {upcoming.length ? <>
          <div className="home-events">
            {upcoming.slice(0, VISIBLE_EVENTS).map((event, index) =>
              <EventPlan key={event.id} event={event} tint={tints[index % tints.length]}/>)}
          </div>
          {upcoming.length > VISIBLE_EVENTS && <Link className="home-events-more" data-ph="home-more-events" to="/events">
            {t(`${upcoming.length - VISIBLE_EVENTS} more in the calendar`, `Ещё ${upcoming.length - VISIBLE_EVENTS} в календаре`)}
            <ArrowRight size={16} aria-hidden="true"/></Link>}
        </> : (
          <EmptyState Icon={CalendarDays} title={t("No upcoming events", "Пока нет событий")}
            description={t("Add a person with a birthday, and it will show up here.", "Добавьте человека с днём рождения, и он появится здесь.")}
            action={{ label: t("Add person", "Добавить человека"), onClick: () => openEditor({ type: "person" }) }}
            secondaryAction={{ label: t("Add event", "Добавить событие"), onClick: () => openEditor({ type: "event" }) }}/>
        )}
      </section>
      {budgetsEnabled && upcoming.length > 0 && <HomeBudgets data={data}/>}
      {discoverEnabled ? <HomeInspiration /> : data.ideas.length > 0 && (
        <Link data-ph="home-saved-ideas" className="home-saved-ideas" to="/ideas">
          <Lightbulb size={20} aria-hidden="true"/>
          <span>{t("Saved ideas", "Сохранённые идеи")}</span>
          <strong>{data.ideas.length}</strong>
          <ChevronRight size={18} aria-hidden="true"/>
        </Link>
      )}
    </>
  );
}
