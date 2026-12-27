import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, Image as ImageIcon, Trash2, UsersRound } from "lucide-react";
import { useApp } from "../state/AppState";
import type { AppData, Editor, Event, Gift, Idea, Person } from "../domain/models";
import { currencyUnit, fmtDate, language, plural, t, today, uid } from "../utils/format";
import { clearDraft, loadDraft, saveDraft } from "../utils/drafts";
import { useLayer } from "../utils/layers";
import { birthdayFromParts, daysInMonth } from "../domain/birthdays";
import { giftEventOptions, nearestEventId } from "../domain/planning";
import { occasionKind } from "../domain/occasionKind";
import { Button, Field, FieldError, Sheet } from "./Primitives";
import { Photo, PersonAvatar } from "./UI";
import { PhotoCropSheet, validatePhoto } from "./PhotoCropSheet";
import { EmptyState } from "./EmptyState";

type Errors = Partial<Record<"name" | "birthday" | "date" | "recipients" | "personId" | "eventId" | "price" | "link", string>>;
class FieldProblem extends Error {
  constructor(readonly field: keyof Errors, message: string) { super(message); }
}
const isLink = (value: string) => {
  try { return Boolean(new URL(value).hostname); }
  catch { return false; }
};
const monthNames = () => Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-US", { month: "long" }).format(new Date(2000, month, 1)));

/** Fields most people never need. They stay in the form, so nothing is lost. */
function MoreFields({ label, open, children }: { label: string; open: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  return <div className="form-more">
    <button type="button" className="form-more-toggle" aria-expanded={shown} onClick={() => setShown(!shown)}>
      {label}<ChevronDown size={18} strokeWidth={2.5} aria-hidden="true"/>
    </button>
    <div className="form-more-fields" hidden={!shown}>{children}</div>
  </div>;
}

/** The one form for people, events, gifts and ideas. */
export function EditorSheet({ standalone = false, editId, onRestart }: {
  standalone?: boolean; editId?: string; onRestart?: () => void;
} = {}) {
  const app = useApp();
  const editor = standalone && editId ? ({ type: "gift", id: editId } as Editor) : app.editor;
  return editor ? <EditorForm editor={editor} standalone={standalone} onRestart={onRestart}/> : null;
}

function EditorForm({ editor, standalone, onRestart }: { editor: Editor; standalone: boolean; onRestart?: () => void }) {
  const { data, commit, closeEditor: closeGlobalEditor, notify, openEditor, openGiftFlow, ask, budgetsEnabled } = useApp();
  const navigate = useNavigate();
  const { type, id, prefill } = editor;
  const isGift = type === "gift" || type === "idea";
  const gift = type === "gift" ? data.gifts.find((g) => g.id === id) : undefined;
  const idea = type === "idea" ? data.ideas.find((i) => i.id === id) : undefined;
  const person = type === "person" ? data.people.find((p) => p.id === id) : undefined;
  const event = type === "event" ? data.events.find((e) => e.id === id) : undefined;
  const source = gift || idea || prefill;

  // A draft belongs to one record, or to one context of a new record.
  const draftKey = [isGift ? (id ? type : "gift") : type, id || "new", prefill?.name, id ? "" : editor.personId, id ? "" : editor.eventId,
    editor.date || editor.birthdayDate].filter(Boolean).join(":");
  const [draft] = useState(() => loadDraft(draftKey));
  const initial = (name: string, fallback: string | undefined) => draft?.fields[name] ?? fallback ?? "";

  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saveError, setSaveError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [photo, setPhoto] = useState(draft?.photo || "");
  const [photoName, setPhotoName] = useState("");
  const [cropSource, setCropSource] = useState("");
  const [removePhoto, setRemovePhoto] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const dirty = useRef(Boolean(draft));

  const contextEvent = data.events.find((e) => e.id === editor.eventId);
  const [personId, setPersonId] = useState(() => draft?.personId ??
    (gift?.personId || editor.personId || idea?.personId || prefill?.personId ||
      (contextEvent?.people.length === 1 ? contextEvent.people[0] : "")));
  const [eventId, setEventId] = useState(() => draft?.eventId ??
    (gift ? gift.eventId : idea ? "" : editor.eventId || nearestEventId(data, personId)));
  const [eventTouched, setEventTouched] = useState(Boolean(draft));
  const { own, other } = giftEventOptions(data, personId, eventId);
  const selectedEvent = data.events.find((e) => e.id === eventId);
  const willPlan = isGift && (Boolean(eventId) || Boolean(gift));

  const birthdayPerson = event?.kind === "birthday" && event.people.length === 1
    ? data.people.find((p) => p.id === (event.birthdayPersonId || event.people[0])) : undefined;
  const [recipients, setRecipients] = useState<string[]>(() => draft?.recipients ?? event?.people ?? []);
  const [recipientsOpen, setRecipientsOpen] = useState(false);
  const [budgets, setBudgets] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(data.people.map((p) => [p.id, event?.budgets[p.id] !== undefined
      ? String(event.budgets[p.id]) : String(data.settings.occasionBudget ?? data.settings.birthdayBudget)])),
    ...draft?.budgets,
  }));

  const [year, month, day] = person?.birthday.length === 10 ? person.birthday.split("-")
    : ["", ...(person?.birthday || editor.birthdayDate?.slice(5) || "-").split("-")];
  const [birthMonth, setBirthMonth] = useState(() => initial("birthMonth", month));
  const [birthDay, setBirthDay] = useState(() => initial("birthDay", day));

  useEffect(() => () => {
    if (cropSource.startsWith("blob:")) URL.revokeObjectURL(cropSource);
  }, [cropSource]);
  // After a failed save, go straight to the first field that needs attention.
  useEffect(() => {
    if (!Object.keys(errors).length) return;
    const field = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    field?.focus();
    field?.scrollIntoView({ block: "center" });
  }, [errors]);

  const close = () => {
    if (standalone) navigate(`/gifts/${id}`, { replace: true });
    else closeGlobalEditor();
  };
  const requestClose = () => {
    if (dirty.current) setLeaving(true);
    else close();
  };
  // The full-page gift editor has no sheet of its own, but Back must ask too.
  useLayer(requestClose, standalone);
  const keepDraft = () => {
    const fields: Record<string, string> = {};
    if (formRef.current) new FormData(formRef.current).forEach((value, key) => {
      if (typeof value === "string") fields[key] = value;
    });
    if (saveDraft(draftKey, { fields, personId, eventId, recipients, budgets, photo }))
      notify(t("Draft saved. Open the same form to continue.", "Черновик сохранён. Откройте эту же форму, чтобы продолжить."));
    else
      notify(t("Couldn't keep the draft in this browser.", "Не удалось сохранить черновик в этом браузере."), "error");
    close();
  };
  const startOver = () => {
    clearDraft(draftKey);
    if (standalone) onRestart?.();
    else openEditor({ ...editor, nonce: Date.now() });
  };

  const heading = type === "person"
    ? id ? t("Edit person", "Изменить профиль") : t("Add person", "Новый человек")
    : type === "event"
      ? id ? t("Edit event", "Изменить событие") : t("Add event", "Новое событие")
      : idea ? t("Edit idea", "Изменить идею")
        : id ? t("Edit gift", "Изменить подарок") : t("Add gift", "Новый подарок");

  const choosePerson = (next: string) => {
    setPersonId(next);
    if (idea && !eventId) return;
    const options = giftEventOptions(data, next, eventId);
    const stillFits = [...options.own, ...options.other].some((e) => e.id === eventId);
    // Keep a deliberate choice; otherwise suggest this person's nearest event.
    if (eventId ? !stillFits || !eventTouched && !editor.eventId && !gift : !eventTouched)
      setEventId(nearestEventId(data, next));
  };

  const buildPerson = (text: (key: string) => string): AppData => {
    let birthday = "";
    try {
      birthday = birthdayFromParts(text("birthMonth"), text("birthDay"), text("birthYear"));
    } catch (error) {
      throw new FieldProblem("birthday", (error as Error).message);
    }
    const value: Person = {
      ...person,
      id: id || uid(),
      name: text("name"),
      photo: photo || (removePhoto ? "" : person?.photo || ""),
      birthday,
      interests: "", // Legacy tags are consolidated into one positive preference field.
      likes: text("likes"),
      avoid: text("avoid"),
      note: person?.note || "", // Keep legacy notes stored; no obsolete input in new UI.
    };
    return {
      ...data,
      people: id ? data.people.map((p) => (p.id === id ? value : p)) : [...data.people, value],
      // Created from an event's empty state: link them to it immediately.
      events: !id && editor.eventId
        ? data.events.map((e) => e.id === editor.eventId && e.kind !== "birthday"
          ? { ...e, people: [...new Set([...e.people, value.id])] } : e)
        : data.events,
    };
  };
  const buildEvent = (text: (key: string) => string): AppData => {
    if (!birthdayPerson && !text("date")) throw new FieldProblem("date", t("Choose a date.", "Выберите дату."));
    const people = birthdayPerson ? [birthdayPerson.id]
      : recipients.filter((pid) => data.people.some((p) => p.id === pid));
    const withGifts = id ? data.people.filter((p) => !people.includes(p.id) &&
      data.gifts.some((g) => g.eventId === id && g.personId === p.id)) : [];
    if (withGifts.length) throw new FieldProblem("recipients", t(
      `${withGifts.map((p) => p.name).join(", ")} already has gifts here. Move or delete them first.`,
      `Здесь уже есть подарки: ${withGifts.map((p) => p.name).join(", ")}. Сначала перенесите или удалите их.`));
    const limits = budgetsEnabled
      ? Object.fromEntries(people.filter((pid) => (budgets[pid] ?? "").trim() !== "").map((pid) => {
        const value = Number(budgets[pid]);
        if (!Number.isFinite(value) || value < 0)
          throw new FieldProblem("recipients", t("A budget can't be negative.", "Бюджет не может быть отрицательным."));
        return [pid, value];
      }))
      : Object.fromEntries(Object.entries(event?.budgets || {}).filter(([pid]) => people.includes(pid)));
    const value: Event = {
      ...event,
      id: id || uid(),
      name: birthdayPerson ? event!.name : text("name"),
      date: birthdayPerson ? event!.date : text("date"),
      kind: birthdayPerson ? "birthday" : occasionKind(text("name"), event?.kind),
      people,
      budgets: limits,
      enabled: event?.enabled ?? true,
      demo: false,
    };
    return { ...data, events: id ? data.events.map((e) => (e.id === id ? value : e)) : [...data.events, value] };
  };
  const buildGift = (text: (key: string) => string): AppData => {
    const price = Number(text("price").replace(",", "."));
    if (!Number.isFinite(price) || price < 0)
      throw new FieldProblem("price", t("Enter a price as a number, or leave it empty.", "Укажите цену числом или оставьте поле пустым."));
    if (willPlan) {
      if (!data.people.some((p) => p.id === personId))
        throw new FieldProblem("personId", t("Choose who this gift is for.", "Выберите, кому этот подарок."));
      if (!selectedEvent)
        throw new FieldProblem("eventId", t("Choose an event.", "Выберите событие."));
    }
    let link = text("link");
    if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
    if (link && !isLink(link))
      throw new FieldProblem("link", t("Check the link.", "Проверьте ссылку."));
    const old = gift || idea;
    const value: Idea = {
      ...old,
      id: id || uid(),
      name: text("name"),
      personId,
      price,
      link,
      note: text("note"),
      image: photo || source?.image || "",
      sourceDiscoveryId: old?.sourceDiscoveryId || prefill?.sourceDiscoveryId,
    };
    if (!willPlan) {
      // A chosen idea saved without an event is still that idea, not a copy.
      const known = idea || data.ideas.find((i) => i.id === prefill?.id);
      return {
        ...data,
        ideas: known ? data.ideas.map((i) => (i.id === known.id ? { ...known, ...value, id: known.id } : i)) : [...data.ideas, value],
      };
    }
    const saved: Gift = {
      ...value,
      // Planning an idea makes an independent gift; the idea itself stays as it was.
      id: gift?.id || uid(),
      eventId,
      status: text("status") === "bought" ? "bought" : "to_buy",
      sourceIdeaId: gift?.sourceIdeaId || idea?.id ||
        (prefill && data.ideas.some((i) => i.id === prefill.id) ? prefill.id : undefined),
    };
    return {
      ...data,
      gifts: gift ? data.gifts.map((g) => (g.id === gift.id ? saved : g)) : [...data.gifts, saved],
      // Choosing someone new for this event also adds them to it, with no invented budget.
      events: data.events.map((e) => e.id === eventId && !e.people.includes(personId)
        ? { ...e, people: [...e.people, personId] } : e),
    };
  };

  const save = (submit: FormEvent<HTMLFormElement>) => {
    submit.preventDefault();
    if (busy) return;
    const form = new FormData(submit.currentTarget);
    const text = (key: string) => String(form.get(key) || "").trim();
    setSaveError("");
    let next: AppData;
    try {
      if (!text("name")) throw new FieldProblem("name", type === "person"
        ? t("Write a name.", "Напишите имя.")
        : t("Write a name for it.", "Напишите название."));
      next = type === "person" ? buildPerson(text) : type === "event" ? buildEvent(text) : buildGift(text);
      setErrors({});
    } catch (error) {
      if (error instanceof FieldProblem) setErrors({ [error.field]: error.message });
      else setSaveError((error as Error).message);
      return;
    }
    setBusy(true);
    const saved = commit(next);
    setBusy(false);
    if (!saved) {
      setSaveError(t("Changes were not saved. Browser storage may be full or blocked.",
        "Изменения не сохранены. Возможно, память браузера заполнена или недоступна."));
      return;
    }
    clearDraft(draftKey);
    dirty.current = false;
    close();
    if (type === "person" && !id && editor.thenGift) {
      openGiftFlow({ personId: next.people[next.people.length - 1].id, eventId: editor.eventId });
    } else if (willPlan && !gift) {
      navigate(`/gifts/${next.gifts[next.gifts.length - 1].id}`);
    }
    notify(isGift && !willPlan ? t("Saved to ideas ✓", "Сохранено в идеях ✓") : t("Saved ✓", "Сохранено ✓"));
  };

  const remove = async () => {
    const gifts = data.gifts.filter((g) => type === "event" ? g.eventId === id : type === "person" && g.personId === id).length;
    const giftsRu = `${gifts} ${plural(gifts, "подарок", "подарка", "подарков")}`;
    const name = (person || event || gift || idea)?.name || "";
    const yes = await ask({
      danger: true,
      title: t(`Delete “${name}”?`, `Удалить «${name}»?`),
      confirmLabel: t("Delete", "Удалить"),
      text: type === "person"
        ? t(`This also removes ${gifts} planned gifts and their birthday. Saved ideas stay without a person. This can't be undone.`,
          `Вместе с профилем удалятся ${giftsRu} и день рождения. Сохранённые идеи останутся без адресата. Отменить это нельзя.`)
        : gifts
          ? t(`This also deletes ${gifts} gifts. This can't be undone.`, `Вместе с событием удалятся ${giftsRu}. Отменить это нельзя.`)
          : t("This can't be undone.", "Отменить это нельзя."),
    });
    if (!yes) return;
    const next: AppData = type === "person" ? {
      ...data,
      people: data.people.filter((p) => p.id !== id),
      ideas: data.ideas.map((i) => (i.personId === id ? { ...i, personId: "" } : i)),
      gifts: data.gifts.filter((g) => g.personId !== id),
      events: data.events
        .filter((e) => !(e.kind === "birthday" && e.people.length === 1 && e.people[0] === id))
        .map((e) => ({
          ...e,
          people: e.people.filter((pid) => pid !== id),
          budgets: Object.fromEntries(Object.entries(e.budgets).filter(([pid]) => pid !== id)),
        })),
    } : type === "event" ? {
      ...data,
      events: data.events.filter((e) => e.id !== id),
      gifts: data.gifts.filter((g) => g.eventId !== id),
    } : type === "gift"
      ? { ...data, gifts: data.gifts.filter((g) => g.id !== id) }
      : { ...data, ideas: data.ideas.filter((i) => i.id !== id) };
    if (!commit(next)) return;
    clearDraft(draftKey);
    close();
    if (type === "person") navigate("/people", { replace: true });
    else if (type === "event") navigate("/events", { replace: true });
    else if (gift && standalone) navigate(`/events/${gift.eventId}`, { replace: true });
    notify(t("Deleted", "Удалено"));
  };

  const photoField = (label: string, current: string | undefined, inputName: string) => {
    const shown = photo || (removePhoto ? "" : current);
    return <div className="field">
      <span className="field-label">{t("Photo", "Фото")}</span>
      <div className="photo-upload">
        <div className={`photo-upload-preview ${type === "person" ? "person-photo-preview" : ""}`} aria-label={t("Photo preview", "Предпросмотр фото")}>
          {shown ? <Photo src={shown} name={source?.name || person?.name || label}/>
            : type === "person" ? <span className="person-photo-placeholder" aria-hidden="true"/>
              : <ImageIcon size={29} aria-hidden="true"/>}
        </div>
        <div className="photo-upload-detail">
          {isGift && <strong>{photo ? t("New photo selected", "Новое фото выбрано")
            : shown ? t("Current photo", "Текущее фото") : t("No photo yet", "Пока без фото")}</strong>}
          <label className="photo-upload-button">
            <ImageIcon size={16} aria-hidden="true"/>
            {shown ? t("Change photo", "Заменить фото") : t("Choose photo", "Выбрать фото")}
            <input name={inputName} type="file" accept="image/*" aria-label={label} disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = "";
                if (!file) return;
                try {
                  validatePhoto(file);
                  setPhotoName(file.name);
                  setCropSource(URL.createObjectURL(file));
                } catch (error) {
                  setSaveError((error as Error).message);
                }
              }}/>
          </label>
          {shown?.startsWith("data:") && <button type="button" className="person-photo-remove" onClick={() => setCropSource(shown)}>
            {t("Adjust crop", "Кадрировать")}</button>}
          {type === "person" && shown && <button data-ph="person-photo-remove" className="person-photo-remove" type="button"
            onClick={() => { setPhoto(""); setRemovePhoto(true); dirty.current = true; }}>{t("Remove photo", "Удалить фото")}</button>}
          {isGift && <span className="photo-upload-help">{(photo && photoName) || t("JPG, PNG or WebP", "JPG, PNG или WebP")}</span>}
        </div>
      </div>
    </div>;
  };
  const eventLabel = (e: Event) => `${e.name} · ${fmtDate(e.date)}`;

  const form = <form id={standalone ? "gift-editor-form" : undefined} noValidate
    className={type === "person" ? "person-editor-form" : ""} ref={formRef}
    onChange={() => { dirty.current = true; }} onSubmit={save}>
    {draft && <div className="draft-note" role="status">
      <span>{t("Continuing your draft", "Продолжаем ваш черновик")}</span>
      <button type="button" onClick={startOver}>{t("Start over", "Начать заново")}</button>
    </div>}

    {birthdayPerson
      ? <input type="hidden" name="name" value={event?.name || ""}/>
      : <Field error={errors.name} label={type === "person" ? t("Name", "Имя")
        : type === "event" ? t("Event name", "Название события")
          : t("Gift name", "Название подарка")}>
        <input className="control" name="name" autoComplete="off" maxLength={isGift ? 100 : 70}
          defaultValue={initial("name", (person || event || source)?.name)}
          placeholder={type === "person" ? t("Mom, Alex…", "Мама, Саша…")
            : type === "event" ? t("Housewarming, graduation…", "Новоселье, выпускной…")
              : t("Tea set, concert ticket…", "Чайный набор, билет на концерт…")}/>
      </Field>}

    {type === "person" && <>
      <div className={`field ${errors.birthday ? "has-error" : ""}`}>
        <div className="field-label person-birthday-label">{t("Birthday", "День рождения")}</div>
        <div className="person-birthday-fields is-short">
          <div className="person-select-wrap">
            <select className="control" name="birthDay" aria-label={t("Birth day", "Число")} value={birthDay}
              aria-invalid={errors.birthday && !birthDay ? true : undefined} onChange={(e) => setBirthDay(e.target.value)}>
              <option value="">{t("Day", "Число")}</option>
              {Array.from({ length: daysInMonth(birthMonth) }, (_, i) =>
                <option key={i + 1} value={String(i + 1).padStart(2, "0")}>{i + 1}</option>)}
            </select>
            <ChevronDown size={19} strokeWidth={2.7} aria-hidden="true"/>
          </div>
          <div className="person-select-wrap">
            <select className="control" name="birthMonth" aria-label={t("Birth month", "Месяц")} value={birthMonth}
              aria-invalid={errors.birthday && (birthDay || !birthMonth) ? true : undefined}
              onChange={(e) => {
                setBirthMonth(e.target.value);
                if (Number(birthDay) > daysInMonth(e.target.value)) setBirthDay("");
              }}>
              <option value="">{t("Month", "Месяц")}</option>
              {monthNames().map((name, i) => <option key={name} value={String(i + 1).padStart(2, "0")}>{name}</option>)}
            </select>
            <ChevronDown size={19} strokeWidth={2.7} aria-hidden="true"/>
          </div>
        </div>
        <FieldError>{errors.birthday}</FieldError>
      </div>
      <MoreFields label={t("Add details", "Добавить детали")}
        open={Boolean(person && (person.photo || person.likes || person.interests || person.avoid || year)) || Boolean(draft)}>
        <Field label={t("Birth year", "Год рождения")}>
          <input className="control" name="birthYear" type="number" inputMode="numeric"
            defaultValue={initial("birthYear", year)} placeholder={t("To see their age", "Чтобы видеть возраст")}/>
        </Field>
        <Field label={t("Good gifts", "Что подарить")}>
          <textarea className="control textarea" name="likes"
            defaultValue={initial("likes", [person?.interests, person?.likes].filter(Boolean).join(" · "))}
            placeholder={t("Hobbies, wishes, favorite things…", "Увлечения, желания, любимые вещи…")}/>
        </Field>
        <Field label={t("Avoid gifting", "Что не дарить")}>
          <textarea className="control textarea" name="avoid" defaultValue={initial("avoid", person?.avoid)}
            placeholder={t("Dislikes, or already has…", "Не любит или уже есть…")}/>
        </Field>
        {photoField(t("Person photo", "Фото человека"), person?.photo, "personPhoto")}
      </MoreFields>
    </>}

    {type === "event" && (birthdayPerson ? <>
      <p className="section-note person-birthday-help">{t(
        `The date comes from ${birthdayPerson.name}'s profile.`, `Дата берётся из профиля: ${birthdayPerson.name}.`)}</p>
      <div className="event-recipient-locked">
        <PersonAvatar person={birthdayPerson}/>
        <span>{birthdayPerson.name}</span>
        {budgetsEnabled && <input className="control" type="number" min="0" inputMode="decimal"
          aria-label={t(`Budget for ${birthdayPerson.name}`, `Бюджет: ${birthdayPerson.name}`)}
          value={budgets[birthdayPerson.id] ?? ""} placeholder={t("Budget", "Бюджет")}
          onChange={(e) => setBudgets((all) => ({ ...all, [birthdayPerson.id]: e.target.value }))}/>}
      </div>
    </> : <>
      <Field label={t("Date", "Дата")} error={errors.date}>
        <input className="control" type="date" name="date" defaultValue={initial("date", event?.date || editor.date || today())}/>
      </Field>
      <div className={`event-recipient-control ${errors.recipients ? "has-error" : ""}`}>
        <span className="field-label">{t("Who gets gifts", "Кому дарим")}</span>
        <button className="event-recipient-trigger control" type="button" aria-invalid={errors.recipients ? true : undefined}
          aria-expanded={recipientsOpen} aria-controls="event-recipient-options" onClick={() => setRecipientsOpen(!recipientsOpen)}>
          <span className={recipients.length ? "event-recipient-trigger-value" : "event-recipient-trigger-placeholder"}>
            {recipients.length ? data.people.filter((p) => recipients.includes(p.id)).map((p) => p.name).join(", ")
              : t("Choose people", "Выберите людей")}
          </span>
          <ChevronDown size={19} strokeWidth={2.7} aria-hidden="true"/>
        </button>
        <FieldError>{errors.recipients}</FieldError>
        {recipientsOpen && <div id="event-recipient-options" className="event-recipient-options" role="group" aria-label={t("Who gets gifts", "Кому дарим")}>
          {data.people.length ? data.people.map((p) => {
            const selected = recipients.includes(p.id);
            return <div className="event-recipient-option" key={p.id}>
              <label>
                <input aria-label={t(`Include ${p.name}`, `Добавить: ${p.name}`)} type="checkbox" checked={selected}
                  onChange={(e) => setRecipients((all) => e.target.checked ? [...all, p.id] : all.filter((pid) => pid !== p.id))}/>
                <span>{p.name}</span>
              </label>
              {selected && budgetsEnabled && <input className="control" type="number" min="0" inputMode="decimal"
                aria-label={t(`Budget for ${p.name}`, `Бюджет: ${p.name}`)} value={budgets[p.id] ?? ""} placeholder={t("Budget", "Бюджет")}
                onChange={(e) => setBudgets((all) => ({ ...all, [p.id]: e.target.value }))}/>}
            </div>;
          }) : <EmptyState compact Icon={UsersRound} title={t("No people yet", "Пока нет людей")}
            description={t("Add a person to select them here.", "Добавьте человека, чтобы выбрать его здесь.")}
            action={{ label: t("Add person", "Добавить человека"), onClick: () => openEditor({ type: "person", eventId: id }) }}/>}
        </div>}
      </div>
    </>)}

    {isGift && <>
      <Field label={t("For", "Для кого")} error={errors.personId}>
        <select className="control" value={personId} onChange={(e) => choosePerson(e.target.value)}>
          <option value="">{gift || editor.eventId ? t("Choose a person", "Выберите человека") : t("Not sure yet", "Пока не знаю")}</option>
          {personId && !data.people.some((p) => p.id === personId) &&
            <option value={personId}>{t("This person was deleted, choose another", "Профиль удалён, выберите другой")}</option>}
          {[...data.people].sort((a, b) => Number(selectedEvent?.people.includes(b.id) ?? 0) - Number(selectedEvent?.people.includes(a.id) ?? 0))
            .map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      {(personId || eventId) && <Field label={t("Event", "Событие")} error={errors.eventId}>
        <select className="control" value={eventId} onChange={(e) => { setEventId(e.target.value); setEventTouched(true); }}>
          {!gift && <option value="">{t("No event, just an idea", "Без события, просто идея")}</option>}
          {gift && !eventId && <option value="">{t("Choose an event", "Выберите событие")}</option>}
          {eventId && !selectedEvent && <option value={eventId}>{t("This event was deleted, choose another", "Событие удалено, выберите другое")}</option>}
          {own.map((e) => <option key={e.id} value={e.id}>{eventLabel(e)}</option>)}
          {other.length > 0 && <optgroup label={t("Other events", "Другие события")}>
            {other.map((e) => <option key={e.id} value={e.id}>{eventLabel(e)}</option>)}
          </optgroup>}
        </select>
      </Field>}
      {selectedEvent && personId && !selectedEvent.people.includes(personId) && <p className="section-note" role="status">{t(
        `Saving also adds ${data.people.find((p) => p.id === personId)?.name} to “${selectedEvent.name}”.`,
        `Заодно добавим в «${selectedEvent.name}»: ${data.people.find((p) => p.id === personId)?.name}.`)}</p>}
      <Field label={`${t("Price", "Цена")} (${currencyUnit()})`} error={errors.price}>
        <input className="control" name="price" type="text" inputMode="decimal" autoComplete="off"
          defaultValue={initial("price", source?.price ? String(source.price) : "")}
          placeholder={t("How much is it?", "Сколько стоит?")}/>
      </Field>
      <MoreFields label={t("More", "Ещё")} open={standalone || Boolean(source?.note || source?.link) || Boolean(draft)}>
        {willPlan && !standalone && <Field label={t("Status", "Статус")}>
          <select className="control" name="status" defaultValue={initial("status", gift?.status || "to_buy")}>
            <option value="to_buy">{t("To buy", "Купить")}</option>
            <option value="bought">{t("Bought", "Куплено")}</option>
          </select>
        </Field>}
        <Field label={t("Product link", "Ссылка на товар")} error={errors.link}>
          <input className="control" name="link" type="url" inputMode="url" defaultValue={initial("link", source?.link)} placeholder="https://…"/>
        </Field>
        <Field label={t("Notes", "Заметки")}>
          <textarea className="control textarea" name="note" defaultValue={initial("note", source?.note)}
            placeholder={t("Color, size, where to buy…", "Цвет, размер, где купить…")}/>
        </Field>
        {photoField(t("Gift photo", "Фото подарка"), source?.image, "imageFile")}
      </MoreFields>
    </>}

    {saveError && <p className="warning" role="alert">{saveError}</p>}
    <div className="sheet-cta">
      <Button data-ph={`editor-save-${type}`} className="button-full" type="submit" disabled={busy}>
        <Check size={17}/>{t("Save", "Сохранить")}
      </Button>
      {id && <Button data-ph={`editor-delete-${type}`} type="button" variant="secondary"
        className="button-full button-danger" disabled={busy} onClick={() => void remove()}>
        <Trash2 size={15}/>{t("Delete", "Удалить")}
      </Button>}
    </div>
  </form>;

  return <>
    {standalone ? <div className="gift-edit-page">
      <header className="gift-edit-page-bar">
        <button type="button" onClick={requestClose}>{t("‹ Gift details", "‹ К подарку")}</button>
        <strong>{heading}</strong>
        <label className="gift-edit-top-status"><span>{t("Status", "Статус")}</span>
          <select className="control" name="status" form="gift-editor-form" defaultValue={initial("status", gift?.status || "to_buy")}
            onChange={() => { dirty.current = true; }}>
            <option value="to_buy">{t("To buy", "Купить")}</option>
            <option value="bought">{t("Bought", "Куплено")}</option>
          </select>
        </label>
      </header>
      <div className="gift-edit-page-body">{form}</div>
    </div> : <Sheet title={heading} busy={busy} onClose={requestClose}>{form}</Sheet>}
    {cropSource && <PhotoCropSheet src={cropSource} aspect={1} onClose={() => setCropSource("")} onApply={(next) => {
      setPhoto(next);
      setRemovePhoto(false);
      setSaveError("");
      dirty.current = true;
    }}/>}
    {leaving && createPortal(<div className="question-layer">
      <Sheet title={t("Keep a draft?", "Сохранить черновик?")} onClose={() => setLeaving(false)}>
        <p className="question-text">{t("You haven't saved what you entered.", "Вы ещё не сохранили то, что заполнили.")}</p>
        <div className="question-actions">
          <Button type="button" onClick={keepDraft}>{t("Keep draft", "Сохранить черновик")}</Button>
          <Button type="button" variant="secondary" onClick={() => { clearDraft(draftKey); close(); }}>
            {t("Don't save", "Не сохранять")}</Button>
          <button type="button" className="question-continue" onClick={() => setLeaving(false)}>
            {t("Continue editing", "Продолжить заполнять")}</button>
        </div>
      </Sheet>
    </div>, document.body)}
  </>;
}
