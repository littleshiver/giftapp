import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, Cake, ChevronDown, ChevronRight, Gift as GiftIcon, Minus, Pencil, Plus, UsersRound } from "lucide-react";
import { ageFromBirthday, birthdayMonthDay } from "../domain/birthdays";
import { BackLink, Empty, PersonAvatar, Photo, Product, Title } from "../components/UI";
import { useApp } from "../state/AppState";
import { associationValid, bought, enabledEvents, eventBudget, giftsFor, total } from "../domain/selectors";
import { currency, fmtDate, inDays, plural, t, today } from "../utils/format";
import { daysUntilDate } from "../components/CountdownBadge";
import { EmptyState } from "../components/EmptyState";
import { EventCover } from "../components/EventCover";
import { Hint } from "../components/Hint";
import type { Gift, Person } from "../domain/models";

type GiftFilter = "all" | "to_buy" | "bought";
/** Filtering is only worth a row of buttons once there is something to sift. */
const FILTER_FROM = 4;

function GiftShelf({ gifts }: { gifts: Gift[] }) {
  const { data, openGiftPreview } = useApp();
  return <div className="detail-gifts event-gift-shelf" data-scrollable="false" aria-label={t("Gifts", "Подарки")}>
    {gifts.map((gift) => <div className="event-gift-entry" key={gift.id}>
      <Product item={gift} onClick={() => openGiftPreview(gift.id)}/>
      {!associationValid(data, gift) && <p className="warning">{t("This person is not part of the event. Open the gift to fix it.", "Этот человек не добавлен в событие. Откройте подарок, чтобы исправить.")}</p>}
    </div>)}
  </div>;
}

/** "1 900 of 2 500 ₽" on one line; the rest opens on tap. */
function BudgetLine({ planned, paid, limit, label }: { planned: number; paid: number; limit?: number; label: string }) {
  const [open, setOpen] = useState(false);
  const over = limit !== undefined && planned > limit;
  const scale = Math.max(planned, limit ?? 0, 1);
  return <div className={`budget-line ${over ? "is-over" : ""}`} role="group" aria-label={label}>
    <button type="button" className="budget-line-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="budget-line-label">{t("Budget", "Бюджет")}</span>
      <strong>{limit === undefined ? currency(planned) : t(`${currency(planned)} of ${currency(limit)}`, `${currency(planned)} из ${currency(limit)}`)}</strong>
      {over && <span className="budget-line-over"><AlertCircle size={14} aria-hidden="true"/>+{currency(planned - limit)}</span>}
      <ChevronDown size={17} strokeWidth={2.4} aria-hidden="true"/>
    </button>
    {limit !== undefined && <div className="budget-line-track" role="progressbar" aria-label={t("Budget planned", "Запланировано от бюджета")}
      aria-valuemin={0} aria-valuemax={Math.max(limit, 1)} aria-valuenow={Math.min(planned, Math.max(limit, 1))}>
      <span className="is-paid" style={{ width: `${paid / scale * 100}%` }}/>
      <span className="is-planned" style={{ width: `${(planned - paid) / scale * 100}%` }}/>
    </div>}
    {open && <dl className="budget-line-details">
      <div><dt>{t("Bought", "Куплено")}</dt><dd>{currency(paid)}</dd></div>
      <div><dt>{t("To buy", "Купить")}</dt><dd>{currency(planned - paid)}</dd></div>
      <div><dt>{over ? t("Over", "Больше на") : t("Left", "Осталось")}</dt>
        <dd>{limit === undefined ? t("No limit", "Без лимита") : currency(Math.abs(limit - planned))}</dd></div>
    </dl>}
  </div>;
}

function GiftGroup({ person, items, filter, limit, showBudget, onAdd }: {
  person: Person | undefined; items: Gift[]; filter: GiftFilter; limit: number | undefined;
  showBudget: boolean; onAdd: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const visible = filter === "all" ? items : items.filter((gift) => gift.status === filter);
  const shown = showAll ? visible : visible.slice(0, 4);
  const name = person?.name || t("Unknown person", "Профиль удалён");
  const groupId = `recipient-gifts-${person?.id || "unknown"}`;
  return <section className={`event-person-gifts event-recipient-group ${expanded ? "is-expanded" : "is-collapsed"}`} aria-label={t(`Gifts for ${name}`, `Подарки: ${name}`)}>
    <div className="recipient-group-top">
      {person ? <Link to={`/people/${person.id}`} className="recipient-profile-link" aria-label={t(`Open ${name}'s profile`, `Открыть профиль: ${name}`)}>
        <PersonAvatar person={person} className="event-person-avatar"/>
      </Link> : <span className="recipient-profile-link"><PersonAvatar className="event-person-avatar"/></span>}
      <button type="button" className="recipient-accordion-toggle event-person-gifts-identity" aria-expanded={expanded} aria-controls={groupId}
        aria-label={`${expanded ? t("Collapse", "Свернуть") : t("Expand", "Развернуть")} ${name}`}
        onClick={() => setExpanded(!expanded)}>
        <span className="recipient-group-name">
          <strong>{name}</strong>
          <small>{items.length} {t(items.length === 1 ? "gift" : "gifts", plural(items.length, "подарок", "подарка", "подарков"))}</small>
        </span>
        <ChevronDown size={21} strokeWidth={2.5} className="recipient-collapse-chevron" aria-hidden="true"/>
      </button>
      <button type="button" className="recipient-quick-add" onClick={onAdd} aria-label={t(`Choose a gift for ${name}`, `Выбрать подарок: ${name}`)}>
        <Plus size={18} strokeWidth={2.5} aria-hidden="true"/>
        <span>{t("Add gift", "Подарок")}</span>
      </button>
    </div>
    {showBudget && <BudgetLine planned={total(items)} paid={bought(items)} limit={limit} label={t(`Budget for ${name}`, `Бюджет: ${name}`)}/>}
    {expanded && <div className="recipient-group-body" id={groupId}>
      {!items.length ? <p className="recipient-gifts-empty">{t("No gifts yet", "Пока нет подарков")}</p>
        : visible.length ? <GiftShelf gifts={shown}/>
          : <p className="recipient-gifts-empty">{filter === "bought" ? t("Nothing bought yet", "Пока ничего не куплено") : t("Everything is bought", "Всё куплено")}</p>}
      {visible.length > 4 && <button type="button" className="recipient-show-more" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
        {showAll ? t("Show fewer", "Свернуть список") : t(`Show all ${visible.length} gifts`, `Показать все ${visible.length}`)}
        <ChevronDown size={17} aria-hidden="true"/>
      </button>}
    </div>}
  </section>;
}

export function EventDetail() {
  const { id } = useParams();
  const { data, openEditor, openGiftFlow, setUi, budgetsEnabled } = useApp();
  const [filter, setFilter] = useState<GiftFilter>("all");
  const event = data.events.find(item => item.id === id);
  if (!event) return <><Title name={t("Event not found","Событие не найдено")} back="/events"/><Empty>{t("It may have been deleted.","Возможно, оно удалено.")}</Empty></>;

  const gifts = giftsFor(data, event.id);
  const hasLimit = event.people.some((pid) => Object.hasOwn(event.budgets, pid));
  const peopleCount = `${event.people.length} ${t(event.people.length === 1 ? "person" : "people", plural(event.people.length, "человек", "человека", "человек"))}`;
  const isGroup = event.people.length > 1;
  const unassigned = gifts.filter(gift => !event.people.includes(gift.personId));
  return (
    <div className="event-detail event-detail-v2">
      <section className="event-overview" aria-label={t("Event overview","О событии")}>
        <div className="event-hero" aria-label={event.name}>
          {event.image ? <Photo src={event.image} name={event.name}/> : <EventCover event={event}/>}
          <div className="event-hero-shade" aria-hidden="true"/>
          <BackLink to="/events" className="event-hero-action event-hero-back"/>
          <button data-ph="occasion-edit" type="button" className="event-hero-action event-hero-edit"
            aria-label={t("Edit","Изменить")} onClick={() => openEditor({type:"event",id:event.id})}>
            <Pencil size={17} aria-hidden="true"/>
          </button>
          <span className="event-hero-date">{fmtDate(event.date)}</span>
        </div>

        <div className="event-overview-panel">
          <header className="event-identity">
            <h1>{event.name}</h1>
          </header>
          {(isGroup || budgetsEnabled && event.people.length > 0) && <div className="event-summary" aria-label={t("Event summary","Сводка события")}>
            {isGroup && (
              <div className="event-summary-recipients">
                <div className="event-recipient-summary" aria-label={peopleCount}>
                  <div className="event-recipient-copy">
                    <strong>{peopleCount}</strong>
                    <small>{event.people.map(pid => data.people.find(p=>p.id===pid)?.name||t("Unknown","Профиль удалён")).join(", ")}</small>
                  </div>
                  <div className="event-avatar-stack">
                    {event.people.slice(0, 5).map(personId => {
                      const person = data.people.find(p => p.id === personId);
                      return person ? (
                        <Link key={personId} to={`/people/${personId}`}
                          className="event-stack-link" aria-label={t(`Open ${person.name}'s profile`,`Открыть профиль: ${person.name}`)}
                          title={person.name}>
                          <PersonAvatar person={person} className="event-stack-avatar"/>
                        </Link>
                      ) : <PersonAvatar key={personId} className="event-stack-avatar"/>;
                    })}
                    {event.people.length > 5 && <span className="event-stack-more">+{event.people.length - 5}</span>}
                  </div>
                </div>
              </div>
            )}

            {budgetsEnabled && event.people.length > 0 && <div className="event-summary-budget">
              <BudgetLine planned={total(gifts)} paid={bought(gifts)} limit={hasLimit ? eventBudget(event) : undefined} label={t("Event budget","Бюджет события")}/>
            </div>}
          </div>}
        </div>
      </section>

      <Hint id="event">{t("Tap the round badge on a gift once you have bought it.","Купили подарок? Нажмите на круглый значок на его карточке.")}</Hint>
      {event.people.length ? (
        <div className={isGroup ? "event-gift-groups is-group event-recipient-groups" : "event-gift-groups is-single event-single-gifts"}>
          {isGroup && <h2 className="event-gifts-title">{t("Gifts by person","Кому что дарим")}</h2>}
          {gifts.length >= FILTER_FROM && <div className="event-gift-filter" role="group" aria-label={t("Filter gifts","Фильтр подарков")}>
            {([["all", t("All","Все")], ["to_buy", t("To buy","Купить")], ["bought", t("Bought","Куплено")]] as const).map(([value, label]) =>
              <button type="button" key={value} className={`event-gift-filter-tab ${filter === value ? "is-active" : ""}`}
                aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
          </div>}
          {event.people.map(personId => (
            <GiftGroup key={personId} person={data.people.find(p => p.id===personId)}
              items={giftsFor(data,event.id,personId)} limit={event.budgets[personId]}
              filter={gifts.length >= FILTER_FROM ? filter : "all"} showBudget={budgetsEnabled && isGroup}
              onAdd={()=>openGiftFlow({eventId:event.id,personId})}/>
          ))}
        </div>
      ) : <EmptyState className="event-recipient-prompt" Icon={UsersRound}
        title={t("Who gets gifts?","Кому дарим?")}
        description={t("Choose people to plan gifts for this event.","Выберите людей, для которых готовите подарки.")}
        action={{label:t("Choose people","Выбрать людей"),onClick:()=>setUi({recipientPickerEventId:event.id})}}/>}

      {unassigned.length>0 && (
        <section className="event-needs-attention">
          <h2>{t("Needs attention","Нужно проверить")}</h2>
          <p>{t("These gifts belong to someone who is not part of the event.","Эти подарки записаны на тех, кого нет в событии.")}</p>
          <GiftShelf gifts={unassigned}/>
        </section>
      )}

    </div>
  );
}

export function PersonDetail() {
  const { id } = useParams();
  const { data, openEditor, openGiftPreview, openGiftFlow } = useApp();
  const person = data.people.find((candidate) => candidate.id === id);
  if (!person) return <Title name={t("Person not found", "Профиль не найден")} back="/people"/>;
  const now = today();
  const eventById = new Map(data.events.map((event) => [event.id, event]));
  const dateOf = (gift: Gift) => eventById.get(gift.eventId)?.date || "9999-12-31";
  const gifts = data.gifts.filter((gift) => gift.personId === person.id);
  const given = gifts.filter((gift) => gift.status === "bought" && dateOf(gift) < now)
    .sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  const current = gifts.filter((gift) => !given.includes(gift)).sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const ideas = data.ideas.filter((idea) => idea.personId === person.id);
  const birthday = birthdayMonthDay(person.birthday);
  const birthdayEvent = enabledEvents(data).find((event) => event.birthdayPersonId === person.id && event.date >= now);
  const age = ageFromBirthday(person.birthday);
  // Existing separate interest tags and free-form wishes both describe
  // what is good to gift; show them together without erasing legacy data.
  const positive = [person.interests?.trim(), person.likes?.trim()].filter(Boolean).join(" · ");
  const negative = person.avoid?.trim() || "";
  const edit = () => openEditor({ type: "person", id: person.id });

  const date = birthdayEvent
    ? <Link data-ph="person-birthday" className="person-profile-birthday" to={`/events/${birthdayEvent.id}`}>
      <Cake size={16} aria-hidden="true"/>
      <span>{fmtDate(`2000-${birthday}`)}, {inDays(daysUntilDate(birthdayEvent.date))}</span>
      <ChevronRight size={16} aria-hidden="true"/>
    </Link>
    : <button data-ph="person-add-birthday" type="button" className="person-profile-birthday" onClick={edit}>
      <Cake size={16} aria-hidden="true"/>
      <span>{birthday ? fmtDate(`2000-${birthday}`) : t("Add birthday", "Добавить дату")}</span>
    </button>;
  const identity = <div className="person-profile-identity">
    <h1 className="title-xl">{person.name}</h1>
    {age !== null && <span className="person-profile-age">{t(`${age} years old`, `${age} ${plural(age, "год", "года", "лет")}`)}</span>}
  </div>;
  const actions = <>
    <BackLink to="/people" className="person-photo-action person-photo-back"/>
    <button data-ph="person-edit" type="button" className="person-photo-action person-photo-edit"
      aria-label={t("Edit person", "Изменить профиль")} onClick={edit}>
      <Pencil size={16} strokeWidth={2} aria-hidden="true"/>
    </button>
  </>;

  return (
    <div className="person-detail">
      <section className={`person-profile-hero ${person.photo ? "" : "is-compact"}`} aria-label={person.name}>
        {person.photo ? <div className="person-profile-cover">
          <PersonAvatar person={person} className="person-profile-photo"/>
          {actions}
          {date}
        </div> : <div className="person-compact-header">
          {actions}
          <PersonAvatar person={person} className="person-compact-avatar"/>
          <div>{identity}{date}</div>
        </div>}
        <div className="person-profile-panel">
          {person.photo && identity}
          {(positive || negative) ? (
            <div className="person-gift-guidance">
              {positive && (
                <div className="person-guidance person-guidance-positive">
                  <div className="person-guidance-heading">
                    <Plus size={16} aria-hidden="true"/>
                    <strong>{t("Good gifts", "Что подарить")}</strong>
                  </div>
                  <p>{positive}</p>
                </div>
              )}
              {negative && (
                <div className="person-guidance person-guidance-negative">
                  <div className="person-guidance-heading">
                    <Minus size={16} aria-hidden="true"/>
                    <strong>{t("Avoid gifting", "Что не дарить")}</strong>
                  </div>
                  <p>{negative}</p>
                </div>
              )}
            </div>
          ) : (
            <button type="button" data-ph="person-add-preferences" className="person-add-preferences" onClick={edit}>
              <Plus size={17} aria-hidden="true"/>{t("Add what they like", "Добавить, что нравится")}
            </button>
          )}
        </div>
      </section>
      {person.note && (
        <p className="person-profile-note">{person.note}</p>
      )}
      <Hint id="person">{t("Everything for this person is here: current gifts, ideas and what you gave before.",
        "Здесь всё об одном человеке: что готовите, идеи и что уже дарили.")}</Hint>
      <section className="person-feed" aria-label={t("In progress", "Готовлю сейчас")}>
        <h2>{t("In progress", "Готовлю сейчас")}</h2>
        {current.length ? <div className="smallcards-grid person-gift-collection">
          {current.map((gift) => {
            const event = eventById.get(gift.eventId);
            return <Product key={gift.id} item={gift} onClick={() => openGiftPreview(gift.id)}
              captionText={event ? `${event.kind === "birthday" ? t("Birthday", "День рождения") : event.name} · ${fmtDate(event.date)}` : t("Event was deleted", "Событие удалено")}/>;
          })}
        </div> : <EmptyState compact Icon={GiftIcon} title={t("No gifts planned", "Пока ничего не готовите")}
          action={{ label: t("Choose a gift", "Выбрать подарок"), onClick: () => openGiftFlow({ personId: person.id }) }}/>}
      </section>
      {ideas.length > 0 && <section className="person-feed" aria-label={t("Ideas", "Идеи")}>
        <h2>{t("Ideas", "Идеи")}</h2>
        <div className="smallcards-grid person-gift-collection">
          {ideas.map((idea) => <Product key={idea.id} item={idea} onClick={() => openGiftPreview(`idea:${idea.id}`)}/>)}
        </div>
      </section>}
      {given.length > 0 && <section className="person-feed" aria-label={t("Given", "Подарено")}>
        <h2>{t("Given", "Подарено")}</h2>
        <div className="smallcards-grid person-gift-collection">
          {given.map((gift) => {
            const event = eventById.get(gift.eventId)!;
            return <Product key={gift.id} item={gift} onClick={() => openGiftPreview(gift.id)}
              captionText={`${event.name} · ${fmtDate(event.date)}, ${event.date.slice(0, 4)}`}/>;
          })}
        </div>
      </section>}
    </div>
  );
}
