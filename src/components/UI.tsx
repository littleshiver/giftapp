import { t } from "../utils/format";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  House,
  CalendarDays,
  UsersRound,
  Lightbulb,
  Settings,
  ChevronLeft,
  ChevronRight,
  Plus,
  Gift as GiftIcon,
  Cake,
  Check,
  ShoppingBasket,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Event, Gift, Idea, Person } from "../domain/models";
import { useApp } from "../state/AppState";
import demoPhotoSheet from "../assets/demo/catalog-hifi.avif";

/** A single 5x2 sprite of the ten user-supplied gift photos.
 * Loaded only in the design fixture; personal photos use original image data.
 */

import { currency, fmtDate, inDays, plural, priceText } from "../utils/format";
import { eventBudget } from "../domain/selectors";
import { plannedGift } from "../domain/planning";
import { birthdayMonthDay, nextBirthdayDate } from "../domain/birthdays";
import { today } from "../utils/format";
import { CountdownBadge, daysUntilDate } from "./CountdownBadge";
import demoPersonSheet from "../assets/demo/people-portraits.webp";
export { Empty } from "./Primitives";
export function Navigation() {
  const { discoverEnabled } = useApp();
  const link = ({ to, id, label, Icon }: { to: string; id: string; label: string; Icon: typeof House }) => (
    <NavLink data-ph={`nav-${id}`} key={to} to={to} end={to === "/"}
      className={({ isActive }) => `nav-item ${isActive ? "is-active" : ""}`}>
      <Icon size={20} />
      <span>{label}</span>
    </NavLink>
  );
  const items = [
    { to: "/", id: "home", label: t("Home", "Главная"), Icon: House },
    { to: "/people", id: "people", label: t("People", "Люди"), Icon: UsersRound },
    ...(discoverEnabled ? [{ to: "/ideas", id: "ideas", label: t("Ideas", "Идеи"), Icon: Lightbulb }] : []),
    { to: "/events", id: "events", label: t("Events", "События"), Icon: CalendarDays },
    { to: "/settings", id: "settings", label: t("Settings", "Настройки"), Icon: Settings },
  ];
  return (
    <div className="nav-wrap">
      <nav className={`bottom-nav ${discoverEnabled ? "has-ideas" : ""}`} aria-label={t("Primary", "Основная навигация")}>
        {items.slice(0, 2).map(link)}
        <CreateMenu />
        {items.slice(2).map(link)}
      </nav>
    </div>
  );
}
/** The add button lives inside the navigation bar, so it never covers a page. */
function CreateMenu() {
  const { openEditor, openGiftFlow, data } = useApp(),
    [open, setOpen] = useState(false),
    location = useLocation(),
    root = useRef<HTMLDivElement>(null);
  // Close on navigation before paint, so a rapid click on Create is not discarded.
  useLayoutEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  // Adding from a person's or an event's page already answers "for whom / when".
  const [, page, id] = location.pathname.split("/");
  const eventId = page === "events" && data.events.some((e) => e.id === id) ? id : undefined;
  const personId = page === "people" && data.people.some((p) => p.id === id) ? id : undefined;
  const actions = [
    { type: "gift", label: t("Add gift", "Подарок"), Icon: GiftIcon, run: () => openGiftFlow({ eventId, personId }) },
    { type: "person", label: t("Add person", "Человек"), Icon: UsersRound, run: () => openEditor({ type: "person", eventId }) },
    { type: "event", label: t("Add event", "Событие"), Icon: CalendarDays, run: () => openEditor({ type: "event" }) },
  ];
  return (
    <div className="create-menu" ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          root.current?.querySelector<HTMLButtonElement>(".fab")?.focus();
        }
      }}
    >
      {open && (
        <div className="fab-menu" id="create-menu" role="group" aria-label={t("Create options", "Что добавить")}>
          {actions.map(({ type, label, Icon, run }) => (
            <button data-ph={`create-${type}`} type="button" key={type} onClick={() => { setOpen(false); run(); }}>
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>
      )}
      <button data-ph="create-menu-toggle" type="button"
        className="fab"
        aria-expanded={open}
        aria-controls="create-menu"
        aria-label={open ? t("Close create menu", "Закрыть меню") : t("Create", "Добавить")}
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={24} /> : <Plus size={25} />}
      </button>
    </div>
  );
}
/** Single back-navigation component for all routed detail pages. */
export function BackLink({
  to,
  className = "",
  label,
}: {
  to: string;
  className?: string;
  label?: string;
}) {
  const destination = to === "/people" ? t("Back to People", "К списку людей")
    : to === "/events" ? t("Back to Events", "К событиям") : t("Back", "Назад");
  return (
    <Link data-ph={`back-to-${to.split("/")[1] || "home"}`} to={to} className={`back-link back-navigation ${className}`}
      aria-label={label || destination}>
      <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
    </Link>
  );
}

export function Title({
  name,
  subtitle,
  back,
}: {
  name: string;
  subtitle?: string;
  back?: string;
}) {
  return (
    <header className={`page-heading ${back ? "detail-page-heading" : "root-page-heading"}`}>
      {back && <BackLink to={back} />}
      <h1 className="title-xl">{name}</h1>
      {subtitle && <p className="subheading">{subtitle}</p>}
    </header>
  );
}
export function Section({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-top">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
const gradients = [
  "linear-gradient(130deg,#e2eff7,#f4e9ef)",
  "linear-gradient(145deg,#e8eedf,#f9edd8)",
  "linear-gradient(135deg,#f7e5ea,#ebe4f5)",
  "linear-gradient(140deg,#eee5f5,#dfeaf7)",
  "linear-gradient(120deg,#ffefd7,#f4e8e9)",
];
export const gradientFor = (name: string) =>
  gradients[name.length % gradients.length];
export function Photo({
  src,
  name = "",
  birthday = false,
}: {
  src?: string;
  name?: string;
  birthday?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src?.startsWith("demo-person:")) {
    const index = Number(src.slice("demo-person:".length));
    if (Number.isInteger(index) && index >= 0 && index < 4) {
      return (
        <span role="img" aria-label={name || t("Portrait", "Портрет")} className="demo-person-sprite"
          style={{
            backgroundImage: `url("${demoPersonSheet}")`,
            backgroundSize: "200% 200%",
            backgroundPosition: `${index % 2 ? 100 : 0}% ${index >= 2 ? 100 : 0}%`,
          }}
        />
      );
    }
  }
  const demoIndex = src?.startsWith("demo-photo:")
    ? Number(src.slice("demo-photo:".length))
    : -1;
  if (Number.isInteger(demoIndex) && demoIndex >= 0 && demoIndex < 10) {
    return (
      <span
        role="img"
        aria-label={name || t("Gift photo", "Фото подарка")}
        className="demo-product-sprite"
        style={{
          backgroundImage: `url("${demoPhotoSheet}")`,
          backgroundSize: "500% 200%",
          backgroundPosition: `${(demoIndex % 5) * 25}% ${demoIndex >= 5 ? 100 : 0}%`,
        }}
      />
    );
  }
  return src && !failed ? (
    <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} />
  ) : birthday ? (
    <Cake size={27} />
  ) : (
    <GiftIcon size={29} className="ph-icon" />
  );
}
/** Changes the purchase status everywhere the same way, with a way back. */
export function useMarkGift() {
  const { commit, getData, notify } = useApp();
  return (gift: Gift, status: Gift["status"]) => {
    if (gift.status === status) return;
    const set = (next: Gift["status"]) => {
      const data = getData();
      return commit({ ...data, gifts: data.gifts.map((g) => g.id === gift.id ? { ...g, status: next } : g) });
    };
    if (set(status)) notify(
      status === "bought" ? t("Marked as bought ✓", "Отмечено: куплено ✓") : t("Moved back to To buy", "Вернули в «Купить»"),
      "success",
      { action: { label: t("Undo", "Отменить"), onClick: () => set(gift.status) } },
    );
  };
}
/**
 * Givvy's single gift-card design. Gift ideas share its photography and
 * typography but never display a purchase status. Overlay actions are sibling
 * buttons, never nested inside the main edit/open control.
 */
export function GiftStatus({
  status,
  name,
  onToggle,
}: {
  status: Gift["status"];
  name: string;
  onToggle?: () => void;
}) {
  const purchased = status === "bought";
  const Icon = purchased ? Check : ShoppingBasket;
  const description = purchased ? t("Bought", "Куплено") : t("To buy", "Купить");
  const className = `gift-status-icon ${purchased ? "is-bought" : "is-to-buy"}`;
  const content = <Icon size={18} strokeWidth={2.5} aria-hidden="true" />;
  return onToggle ? (
    <button data-ph="gift-status-toggle" type="button" className={className}
      aria-label={purchased ? t(`Mark ${name} as To buy`, `Отметить «Купить»: ${name}`) : t(`Mark ${name} as Bought`, `Отметить «Куплено»: ${name}`)}
      aria-pressed={purchased}
      title={description}
      onClick={onToggle}>
      {content}
    </button>
  ) : (
    <span className={className} role="img" aria-label={`${name}: ${description}`} title={description}>
      {content}
    </span>
  );
}
/** Static shorthand for component previews; live gift cards use GiftStatus. */
export function StatusTag({ status }: { status: Gift["status"] }) {
  return <GiftStatus status={status} name="Gift" />;
}

export function Product({
  item,
  onClick,
  captionText,
  noteText,
}: {
  item: Gift | Idea;
  onClick?: () => void;
  captionText?: string;
  /** A second quiet line, e.g. who a suggestion suits. */
  noteText?: string;
}) {
  const { data } = useApp();
  const markGift = useMarkGift();
  const gift = "status" in item ? item as Gift : null;
  const planned = !gift && plannedGift(data, item);
  const caption = captionText ?? priceText(item.price);
  return (
    <article className={`product-card gift-card ${gift ? "is-gift" : "is-idea"}`}>
      {onClick ? (
        <button data-ph="gift-card-open"
          type="button"
          className="product-open"
          aria-label={gift ? t(`View gift ${item.name}`, `Открыть подарок: ${item.name}`) : t(`View idea ${item.name}`, `Открыть идею: ${item.name}`)}
          onClick={onClick}
        >
          <span className="product-visual" style={{ background: gradientFor(item.name) }}>
            <Photo src={item.image} name={item.name} />
          </span>
          <span className="gift-card-copy">
            <strong className="product-title">{item.name}</strong>
            <span className="product-caption">{caption}</span>
            {noteText && <span className="product-note">{noteText}</span>}
          </span>
        </button>
      ) : (
        <div className="product-open">
          <span className="product-visual" style={{ background: gradientFor(item.name) }}>
            <Photo src={item.image} name={item.name} />
          </span>
          <span className="gift-card-copy">
            <strong className="product-title">{item.name}</strong>
            <span className="product-caption">{caption}</span>
            {noteText && <span className="product-note">{noteText}</span>}
          </span>
        </div>
      )}
      {gift && <GiftStatus status={gift.status} name={gift.name}
        onToggle={() => markGift(gift, gift.status === "bought" ? "to_buy" : "bought")} />}
      {planned && <span className="gift-planned-tag">{t("Planned", "Запланировано")}</span>}
    </article>
  );
}

export function BudgetBar({
  bought,
  committed,
  budget,
}: {
  bought: number;
  committed: number;
  budget: number;
}) {
  const scale = Math.max(budget, committed, 1);
  return (
    <div
      className="progress"
      role="img"
      aria-label={t(`${currency(bought)} bought, ${currency(Math.max(0, committed - bought))} to buy`, `Куплено ${currency(bought)}, осталось купить ${currency(Math.max(0, committed - bought))}`)}
    >
      <span className="spent" style={{ width: `${(bought / scale) * 100}%` }} />
      <span
        className={committed > budget ? "reserved over" : "reserved"}
        style={{ width: `${(Math.max(0, committed - bought) / scale) * 100}%` }}
      />
    </div>
  );
}
export function EventRow({ event: e }: { event: Event }) {
  const { budgetsEnabled } = useApp();
  return (
    <Link data-ph="occasion-list-item" className="event-list-item" to={`/events/${e.id}`}>
      <span className="item-photo">
        <Photo src={e.image} birthday={e.kind === "birthday"} />
      </span>
      <span className="item-body">
        <strong>{e.name}</strong>
        <small>
          {fmtDate(e.date)} · {e.people.length}{" "}
          {t(e.people.length === 1 ? "person" : "people", plural(e.people.length, "человек", "человека", "человек"))}
          {budgetsEnabled && <> · {currency(eventBudget(e))}</>}
        </small>
      </span>
      <ChevronRight size={19} className="item-arrow" />
    </Link>
  );
}
/** One person portrait/fallback across directory, profile and events. */
export function PersonAvatar({
  person,
  className = "",
}: {
  person?: Person;
  className?: string;
}) {
  const palette = ["var(--blue)", "var(--mint)", "var(--rose)", "var(--butter)"];
  const key = person?.id || person?.name || "";
  const tone = [...key].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length;
  return (
    <span className={`person-avatar ${className}`} style={{ background: palette[tone] }} aria-hidden="true">
      {person?.photo?.startsWith("demo-person:") ? (
        <span className="demo-person-sprite"
          style={{
            backgroundImage: `url("${demoPersonSheet}")`,
            backgroundSize: "200% 200%",
            backgroundPosition: `${Number(person.photo.slice(12)) % 2 ? 100 : 0}% ${Number(person.photo.slice(12)) >= 2 ? 100 : 0}%`,
          }}
        />
      ) : person?.photo ? (
        <img src={person.photo} alt="" loading="lazy"/>
      ) : (
        <span>{person?.name?.[0]?.toUpperCase() || "?"}</span>
      )}
    </span>
  );
}

/**
 * Compact, birthday-first portrait tile for a small circle of people.
 * An approaching birthday is the only supplementary signal; occasion and
 * shopping data belongs to Events, not the People gallery.
 */
export function PersonRow({person: p}: {person: Person}) {
  const monthDay = birthdayMonthDay(p.birthday);
  const birthday = monthDay ? fmtDate(`2000-${monthDay}`) : "";
  const from = today();
  const nextBirthday = monthDay ? nextBirthdayDate(p.birthday, from) : "";
  const days = nextBirthday ? daysUntilDate(nextBirthday) : null;
  const comingSoon = days !== null && days <= 30;
  return (
    <Link data-ph="person-card" className="person-gallery-card" to={`/people/${p.id}`}>
      <span className="person-gallery-image">
        <PersonAvatar person={p} className="person-gallery-portrait" />
        {comingSoon && (
          <CountdownBadge days={days!} className="person-birthday-countdown"
            label={t(`Birthday ${inDays(days!)}`, `День рождения ${inDays(days!)}`)}
            icon={<Cake size={12} aria-hidden="true"/>}/>
        )}
      </span>
      <span className="person-gallery-info">
        <strong>{p.name}</strong>
        <span className="person-gallery-birthday">
          <Cake size={13} aria-hidden="true"/>
          <span>{birthday || t("Date not set", "Дата не указана")}</span>
        </span>
      </span>
    </Link>
  );
}
export function IdeaRow({ idea: i }: { idea: Idea }) {
  const { data, openEditor } = useApp();
  return (
    <button data-ph="idea-list-item"
      className="idea-list-item"
      onClick={() => openEditor({ type: "idea", id: i.id })}
    >
      <span className="item-photo">
        <Photo src={i.image} />
      </span>
      <span className="item-body">
        <strong>{i.name}</strong>
        <small>
          {data.people.find((p) => p.id === i.personId)?.name || t("Anyone", "Для кого угодно")} ·{" "}
          {priceText(i.price)}
        </small>
      </span>
      <ChevronRight size={18} />
    </button>
  );
}
