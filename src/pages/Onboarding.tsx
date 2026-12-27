import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronDown } from "lucide-react";
import { HomeBrand } from "../components/HomeBrand";
import { Button, Field, FieldError } from "../components/Primitives";
import { PersonAvatar, Photo } from "../components/UI";
import { daysUntilDate } from "../components/CountdownBadge";
import { firstVisitHints } from "../components/Hint";
import { birthdayFromParts, daysInMonth, ensureBirthdayOccasions } from "../domain/birthdays";
import { discoverySuggestions, ideaFromDiscovery } from "../domain/discovery";
import { finishFirstRun } from "../domain/onboardingJourney";
import { nearestEventId } from "../domain/planning";
import { useApp } from "../state/AppState";
import type { AppData, Idea } from "../domain/models";
import { fmtDate, inDays, language, priceText, t, uid } from "../utils/format";

/** Two questions instead of a tour: who is first, and what to give them. */
export function Onboarding() {
  const { data, commit, notify } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preview = params.has("preview");
  // The design preview works on its own copy and never saves anything.
  const [plan, setPlan] = useState<AppData>(data);
  const [personId, setPersonId] = useState(() =>
    !preview && !data.settings.onboardingComplete && data.people.length === 1 ? data.people[0].id : "");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [errors, setErrors] = useState<{ name?: string; birthday?: string; gift?: string }>({});

  const save = (next: AppData) => {
    const ready = ensureBirthdayOccasions(next);
    if (!preview && !commit(ready)) return null;
    setPlan(ready);
    return ready;
  };
  const finish = (next: AppData, path: string) => {
    const started = finishFirstRun(next);
    if (!save({ ...started, settings: { ...started.settings, hintsLeft: firstVisitHints } })) return false;
    navigate(preview ? "/settings" : path, { replace: true });
    return true;
  };
  const addPerson = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") || "").trim();
    if (!name) { setErrors({ name: t("Write a name.", "Напишите имя.") }); return; }
    let birthday = "";
    try {
      birthday = birthdayFromParts(month, day, "");
    } catch (error) {
      setErrors({ birthday: (error as Error).message });
      return;
    }
    const id = uid();
    if (save({ ...plan, people: [...plan.people, { id, name, birthday, note: "", likes: "" }] })) {
      setErrors({});
      setPersonId(id);
      window.scrollTo(0, 0);
    }
  };

  const person = plan.people.find((item) => item.id === personId);
  const event = plan.events.find((item) => item.id === nearestEventId(plan, personId));
  const addGift = (idea: Idea) => {
    // Without a date there is no event yet, so the gift waits among the ideas.
    const next = event
      ? { ...plan, gifts: [...plan.gifts, { ...idea, eventId: event.id, status: "to_buy" as const }] }
      : { ...plan, ideas: [...plan.ideas, idea] };
    if (finish(next, event ? `/events/${event.id}` : `/people/${personId}`))
      notify(t("The first gift is planned ✓", "Первый подарок записан ✓"), "success");
  };
  const addOwn = (submit: FormEvent<HTMLFormElement>) => {
    submit.preventDefault();
    const name = String(new FormData(submit.currentTarget).get("gift") || "").trim();
    if (!name) { setErrors({ gift: t("Write what you want to give.", "Напишите, что хотите подарить.") }); return; }
    addGift({ id: uid(), name, personId, price: 0, note: "", image: "", link: "" });
  };

  return (
    <div className="guided-onboarding">
      <header className="guided-topbar"><HomeBrand /></header>
      <div className="guided-content">
        {!person ? (
          <form className="guided-stage first-question" key="person" noValidate onSubmit={addPerson}>
            <h1>{t("Who are we celebrating first?", "Кого поздравляем первым?")}</h1>
            <Field label={t("Name", "Имя")} error={errors.name}>
              <input className="control" name="name" autoComplete="off" maxLength={70} placeholder={t("Mom, Alex…", "Мама, Саша…")}/>
            </Field>
            <div className={`field ${errors.birthday ? "has-error" : ""}`}>
              <span className="field-label">{t("Birthday", "День рождения")}</span>
              <div className="person-birthday-fields is-short">
                <div className="person-select-wrap">
                  <select className="control" aria-label={t("Birth day", "Число")} value={day} onChange={(e) => setDay(e.target.value)}>
                    <option value="">{t("Day", "Число")}</option>
                    {Array.from({ length: daysInMonth(month) }, (_, i) =>
                      <option key={i} value={String(i + 1).padStart(2, "0")}>{i + 1}</option>)}
                  </select>
                  <ChevronDown size={19} strokeWidth={2.7} aria-hidden="true"/>
                </div>
                <div className="person-select-wrap">
                  <select className="control" aria-label={t("Birth month", "Месяц")} value={month} onChange={(e) => {
                    setMonth(e.target.value);
                    if (Number(day) > daysInMonth(e.target.value)) setDay("");
                  }}>
                    <option value="">{t("Month", "Месяц")}</option>
                    {Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>
                      {new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-US", { month: "long" }).format(new Date(2000, i, 1))}</option>)}
                  </select>
                  <ChevronDown size={19} strokeWidth={2.7} aria-hidden="true"/>
                </div>
              </div>
              <FieldError>{errors.birthday}</FieldError>
              <p className="field-help">{t("Don't remember? You can add it later.", "Не помните? Можно добавить потом.")}</p>
            </div>
            <div className="guided-actions">
              <Button type="submit" data-ph="onboarding-person" className="button-full guided-primary">
                {t("Next", "Дальше")} <ArrowRight size={18}/>
              </Button>
              <button type="button" data-ph="onboarding-skip" className="guided-text-action"
                onClick={() => finish(plan, "/")}>{t("Look around first", "Сначала осмотрюсь")}</button>
            </div>
          </form>
        ) : (
          <section className="guided-stage first-question" key="gift">
            <div className="first-question-person">
              <PersonAvatar person={person}/>
              <span><strong>{person.name}</strong>
                {event && <small>{fmtDate(event.date)}, {inDays(daysUntilDate(event.date))}</small>}</span>
            </div>
            <h1>{t("What will you give?", "Что подарим?")}</h1>
            <form className="first-gift-own" noValidate onSubmit={addOwn}>
              <Field label={t("Your own idea", "Свой вариант")} error={errors.gift}>
                <input className="control" name="gift" autoComplete="off" maxLength={100} placeholder={t("Tea set, concert ticket…", "Чайный набор, билет на концерт…")}/>
              </Field>
              <Button type="submit" data-ph="onboarding-own-gift">{t("Add", "Добавить")}</Button>
            </form>
            <p className="field-label">{t("Or pick one of ours", "Или выберите из наших")}</p>
            <div className="first-gift-ideas">
              {discoverySuggestions.map((item) => {
                const idea = ideaFromDiscovery(item, personId, uid());
                return <button type="button" key={item.id} data-ph="onboarding-idea" onClick={() => addGift(idea)}>
                  <Photo src={idea.image} name=""/>
                  <span><strong>{idea.name}</strong><small>{priceText(idea.price)}</small></span>
                </button>;
              })}
            </div>
            <button type="button" data-ph="onboarding-later" className="guided-text-action"
              onClick={() => finish(plan, "/")}>{t("I'll decide later", "Решу позже")}</button>
          </section>
        )}
      </div>
    </div>
  );
}
