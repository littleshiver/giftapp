import { t } from "../utils/format";
import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Section, Photo } from "../components/UI";
import { EmptyState } from "../components/EmptyState";
import { CalendarPlus2 } from "lucide-react";
import { Sheet } from "../components/Primitives";
import { Cake, Plus, CalendarPlus } from "lucide-react";
import { OccasionArt } from "../components/OccasionArt";
import { useApp } from "../state/AppState";
import { associationValid, enabledEvents } from "../domain/selectors";
import { Hint } from "../components/Hint";
import type { Event } from "../domain/models";
import {
  fmtDate,
  locale,
  iso,
  monthName,
  parseDate,
  plural,
  today,
} from "../utils/format";

/** Pastel rotation is decorative and follows event order, not the event type. */
const occasionTones = [
  { tint: "#FFF0E6", accent: "#D19A78", dot: "#D98B67" },
  { tint: "#ECF8F1", accent: "#91BDA7", dot: "#70B899" },
  { tint: "#FFF0F5", accent: "#D7A6BC", dot: "#CD88AB" },
  { tint: "#EFF5FF", accent: "#A5BEDF", dot: "#82ABE1" },
] as const;

function occasionTone(index: number): CSSProperties {
  const tone = occasionTones[index % occasionTones.length];
  return {
    "--calendar-event-tint": tone.tint,
    "--calendar-event-accent": tone.accent,
    "--calendar-event-dot": tone.dot,
  } as CSSProperties;
}

function MonthEventCard({
  event,
  index,
}: {
  event: Event;
  index: number;
}) {
  return (
    <Link data-ph="calendar-occasion"
      to={`/events/${event.id}`}
      className="calendar-event-card"
      style={occasionTone(index)}
    >
      <span className="calendar-event-art" aria-hidden="true">
        {event.image ? <Photo src={event.image} name={event.name} /> : <OccasionArt event={event} />}
      </span>
      <span className="calendar-event-body">
        <span className="calendar-event-date">{fmtDate(event.date)}</span>
        <strong>{event.name}</strong>
      </span>
      <ChevronRight size={18} strokeWidth={1.9} className="calendar-event-chevron" aria-hidden="true" />
    </Link>
  );
}


export function Events() {
  const { data, ui, setUi, openEditor, openGiftPreview } = useApp();
  const month = parseDate(ui.month);
  const monthTitle = month.toLocaleDateString(locale, { month: "long" });
  const monthKey = iso(new Date(month.getFullYear(), month.getMonth(), 1)).slice(0, 7);
  const [filteredDate, setFilteredDate] = useState<string | null>(null);
  const [dateActionOpen,setDateActionOpen]=useState(false);
  // A date from another month never filters the newly viewed month.
  const activeDate = filteredDate?.slice(0, 7) === monthKey ? filteredDate : null;
  const evs = enabledEvents(data);
  const unlinkedGifts = data.gifts.filter((gift) => !associationValid(data, gift));
  const monthEvents = evs.filter((e) => e.date.slice(0, 7) === monthKey);
  const displayedEvents = activeDate
    ? monthEvents.filter((e) => e.date === activeDate)
    : monthEvents;

  // Use the exact same index for a date marker and its corresponding list card.
  const byDate = new Map<string, { event: Event; index: number }[]>();
  const perMonthIndex = new Map<string, number>();
  evs.forEach((event) => {
    const ym = event.date.slice(0, 7);
    const index = perMonthIndex.get(ym) ?? 0;
    perMonthIndex.set(ym, index + 1);
    const existing = byDate.get(event.date) ?? [];
    existing.push({ event, index });
    byDate.set(event.date, existing);
  });

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const gridLength = Math.ceil((offset + days) / 7) * 7;
  const move = (n: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + n, 1);
    setFilteredDate(null);
    setUi({ month: iso(next), selected: iso(next) });
  };
  const selectDate = (ds: string) => {
    setDateActionOpen(false);
    setUi({ selected: ds, month: ds });
    setFilteredDate(ds);
  };
  const createFromSelected=(type:"birthday"|"event")=>{
    if(!activeDate)return;
    setDateActionOpen(false);
    if(type==="birthday")openEditor({type:"person",birthdayDate:activeDate});
    else openEditor({type:"event",date:activeDate});
  };
  return (
    <>
      <header className="page-heading events-page-heading">
        <h1 className="title-xl">{t("Events","События")}</h1>
      </header>
      <Hint id="calendar">{t("Birthdays appear here by themselves. Tap a date to add another event.",
        "Дни рождения появляются здесь сами. Нажмите на дату, чтобы добавить другое событие.")}</Hint>
          <div className="calendar-card">
            <div className="calendar-top">
              <button data-ph="calendar-prev-month"
                type="button"
                className="cal-arrow"
                aria-label={t("Previous month","Предыдущий месяц")}
                onClick={() => move(-1)}
              >
                <ChevronLeft size={19} />
              </button>
              <strong>{monthName(month)}</strong>
              <button data-ph="calendar-next-month"
                type="button"
                className="cal-arrow"
                aria-label={t("Next month","Следующий месяц")}
                onClick={() => move(1)}
              >
                <ChevronRight size={19} />
              </button>
            </div>
            <div className="cal-week" aria-hidden="true">
              {Array.from({ length: 7 }, (_, day) => new Date(2024, 0, day + 1)).map((day) => (
                <span key={day.getDay()}>{day.toLocaleDateString(locale, { weekday: "short" })}</span>
              ))}
            </div>
            <div className="cal-grid" aria-label={monthName(month)}>
              {Array.from({ length: gridLength }, (_, i) => {
                const date = new Date(
                  month.getFullYear(),
                  month.getMonth(),
                  i - offset + 1,
                );
                const ds = iso(date);
                const marks = byDate.get(ds) ?? [];
                return (
                  <button data-ph="calendar-day"
                    type="button"
                    key={ds}
                    aria-label={ds}
                    aria-pressed={activeDate === ds}
                    className={`cal-day ${date.getMonth() !== month.getMonth() ? "is-out" : ""} ${ds === today() ? "is-today" : ""} ${ds === activeDate ? "is-selected" : ""} ${marks.length ? "has-events" : ""}`}
                    onClick={() => selectDate(ds)}
                  >
                    <span className="cal-day-number">{date.getDate()}</span>
                    <span className="cal-dots" aria-hidden="true">
                      {marks.slice(0, 3).map(({ event, index }) => (
                        <i
                          className="cal-dot"
                          style={occasionTone(index)}
                          key={event.id}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <section className="calendar-agenda" aria-live="polite">
            <div className="calendar-agenda-heading">
              <div>
                <h2>{activeDate ? fmtDate(activeDate) : t(`${monthTitle} events`,`События: ${monthTitle}`)}</h2>
                {displayedEvents.length > 0 && <p className="calendar-agenda-count">
                  {displayedEvents.length} {t(displayedEvents.length === 1 ? "event" : "events", plural(displayedEvents.length, "событие", "события", "событий"))}
                </p>}
              </div>
              {activeDate && (
                <div className="calendar-selected-actions">
                  <button type="button" data-ph="calendar-add-date" className="calendar-date-create" onClick={()=>setDateActionOpen(true)}>
                    <Plus size={17} strokeWidth={2.6}/>{t("Add to this date","Добавить на дату")}
                  </button>
                  <button data-ph="calendar-show-all" type="button" className="calendar-show-all" onClick={() => setFilteredDate(null)}>
                    {t("Show all","Показать все")}
                  </button>
                </div>
              )}
            </div>
            {displayedEvents.length ? (
              <div className="calendar-event-list">
                {displayedEvents.map((event) => (
                  <MonthEventCard
                    key={event.id}
                    event={event}
                    index={monthEvents.indexOf(event)}
                  />
                ))}
              </div>
            ) : (
              <div className="calendar-agenda-empty">
                <EmptyState compact Icon={CalendarPlus2}
                  title={activeDate?t("Nothing planned for this day","На этот день ничего не запланировано"):t("No events this month","В этом месяце нет событий")}
                  description={activeDate?t("Choose another date or show the whole month.","Выберите другую дату или вернитесь ко всему месяцу."):t("Browse another month or add an event.","Перейдите к другому месяцу или добавьте событие.")}
                  action={activeDate?undefined:{label:t("Add event","Добавить событие"),onClick:()=>openEditor({type:"event"})}}/>
              </div>
            )}
          </section>
      {dateActionOpen && activeDate && <Sheet title={t("Add to this date","Добавить на эту дату")} onClose={()=>setDateActionOpen(false)}>
        <div className="calendar-create-choices">
          <p>{fmtDate(activeDate)}</p>
          <button type="button" onClick={()=>createFromSelected("birthday")}>
            <span className="calendar-choice-icon"><Cake size={20}/></span>
            <span><strong>{t("Birthday","День рождения")}</strong>
              <small>{t("Add a person. Their birthday will appear in the calendar automatically.","Добавьте человека, и его день рождения сам появится в календаре.")}</small>
            </span>
            <ChevronRight size={18}/>
          </button>
          <button type="button" onClick={()=>createFromSelected("event")}>
            <span className="calendar-choice-icon"><CalendarPlus size={20}/></span>
            <span><strong>{t("Event","Событие")}</strong>
              <small>{t("Plan a celebration on the selected date.","Запланируйте событие на выбранную дату.")}</small>
            </span>
            <ChevronRight size={18}/>
          </button>
        </div>
      </Sheet>}
      {unlinkedGifts.length > 0 && (
        <section className="section event-repair">
          <Section title={t("Gifts needing attention","Нужно проверить")} />
          <p className="section-note">{t("The event or person for these gifts was deleted. Open a gift to choose another one.","Событие или человек для этих подарков удалены. Откройте подарок и выберите заново.")}</p>
          {unlinkedGifts.map((gift) => (
            <button data-ph="repair-gift" type="button" key={gift.id} className="event-repair-item"
              onClick={() => openGiftPreview(gift.id)}
              aria-label={t(`Repair ${gift.name}`,`Исправить: ${gift.name}`)}>
              <span>{gift.name}</span><ChevronRight size={17}/>
            </button>
          ))}
        </section>
      )}
    </>
  );
}
