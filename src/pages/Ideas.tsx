import { t } from "../utils/format";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Heart, SlidersHorizontal, UsersRound, X } from "lucide-react";
import type { Idea } from "../domain/models";
import { PersonAvatar, Product, Title } from "../components/UI";
import { EmptyState } from "../components/EmptyState";
import { Gift as GiftIcon } from "lucide-react";
import { Button, Sheet } from "../components/Primitives";
import { WAVE_SHAPE_PATH } from "../components/WaveShape";
import { useApp } from "../state/AppState";
import { uid, currencyCode, priceText } from "../utils/format";
import { discoverySuggestions, ideaFromDiscovery, suggestionFits, suggestionName, suggestionPrice } from "../domain/discovery";
import type { Audience, Category, Relationship } from "../domain/discovery";

type Budget = "under1000" | "mid" | "over2000";
type DiscoveryFilters = {
  audience: Audience | "";
  relationship: Relationship | "";
  category: Category | "";
  budget: Budget | "";
};
const suggestions = discoverySuggestions;
const initialFilters: DiscoveryFilters = { audience: "", relationship: "", category: "", budget: "" };
const filterLabels = () => ({
  audience: { adult: t("Adult", "Взрослый"), child: t("Child", "Ребёнок") } as Record<Audience, string>,
  relationship: {
    close: t("Close person", "Близкий человек"), friend: t("Friend", "Друг"),
    colleague: t("Colleague", "Коллега"), acquaintance: t("Acquaintance", "Знакомый"),
  } as Record<Relationship, string>,
  category: { home: t("Home & living", "Дом и уют"), books: t("Books & art", "Книги и искусство") } as Record<Category, string>,
  budget: {
    under1000: t("Under 1,000", "До 1 000"), mid: t("1,000–2,000", "1 000–2 000"), over2000: t("Over 2,000", "Больше 2 000"),
  } as Record<Budget, string>,
});
const matchesBudget = (price: number, budget: Budget) =>
  budget === "under1000" ? price < 1000 :
    budget === "mid" ? price >= 1000 && price <= 2000 : price > 2000;

export function Ideas() {
  const { data, commit, getData, notify, ui, setUi, openGiftFlow, openGiftPreview, budgetsEnabled, discoverEnabled } = useApp();
  const { audience: audienceLabels, relationship: relationshipLabels, category: categoryLabels, budget: budgetLabels } = filterLabels();
  // Without the feed this page is simply the list of saved ideas.
  const tab = discoverEnabled ? ui.ideasTab : "saved";
  const [filters, setFilters] = useState<DiscoveryFilters>(initialFilters);
  const [draftFilters, setDraftFilters] = useState<DiscoveryFilters>(initialFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [likedId, setLikedId] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number; dx: number } | null>(null);
  const [dragX, setDragX] = useState(0);
  const [exiting, setExiting] = useState<"left" | "right" | null>(null);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (exitTimer.current) clearTimeout(exitTimer.current);
  }, []);
  useEffect(() => {
    // Switching tabs never leaves an in-flight gesture that opens a sheet later.
    if (exitTimer.current) clearTimeout(exitTimer.current);
    dragStart.current = null;
    setDragX(0);
    setExiting(null);
    setLikedId(null);
  }, [tab]);
  // Measure the actual top edge of the stage, including dynamic browser chrome
  // and variable filter-chip rows; the wave color must reach the viewport bottom.
  useLayoutEffect(() => {
    if (tab !== "discover") return;
    const element = stageRef.current;
    if (!element) return;
    const measure = () => {
      element.style.setProperty(
        "--discover-stage-top",
        `${Math.max(0, Math.round(element.getBoundingClientRect().top))}px`,
      );
    };
    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [tab, filters]);

  const isAnimating = exiting !== null;
  const showBudgetFilter = budgetsEnabled && currencyCode === "RUB";
  const activeFilterCount = Object.values({...filters, budget: showBudgetFilter ? filters.budget : ""}).filter(Boolean).length;

  const hasSeen = (id: string) => data.skipped.includes(id) ||
    data.ideas.some(idea => idea.sourceDiscoveryId === id);
  const remaining = suggestions.filter(item =>
    !hasSeen(item.id) &&
    (!filters.audience || item.audiences.includes(filters.audience)) &&
    (!filters.relationship || item.relationships.includes(filters.relationship)) &&
    (!filters.category || item.category === filters.category) &&
    (!showBudgetFilter || !filters.budget || matchesBudget(item.price, filters.budget)),
  );
  const suggestion = remaining[0];
  const liked = suggestions.find(item => item.id === likedId);

  const dismissSuggestion = (id: string) => {
    if (data.skipped.includes(id)) return;
    if (commit({ ...data, skipped: [...data.skipped, id] })) {
      notify(t("Skipped", "Пропустили"), "info", { action: { label: t("Bring back", "Вернуть"), onClick: () => {
        const latest = getData();
        commit({ ...latest, skipped: latest.skipped.filter((item) => item !== id) });
      } } });
    } else {
      notify(t("Couldn't skip idea", "Не удалось пропустить"), "error");
    }
  };
  const reactToIdea = (direction: "left" | "right") => {
    if (!suggestion || exiting) return;
    const id = suggestion.id;
    dragStart.current = null;
    setExiting(direction);
    setDragX((direction === "right" ? 1 : -1) * Math.max(520, window.innerWidth + 90));
    if (exitTimer.current) clearTimeout(exitTimer.current);
    exitTimer.current = setTimeout(() => {
      setExiting(null);
      setDragX(0);
      if (direction === "right") setLikedId(id);
      else dismissSuggestion(id);
    }, 280);
  };
  const releaseDrag = () => {
    const x = dragStart.current?.dx ?? dragX;
    dragStart.current = null;
    if (Math.abs(x) > 85) reactToIdea(x > 0 ? "right" : "left");
    else setDragX(0);
  };
  const saveFor = (personId: string) => {
    if (!liked || data.ideas.some(idea => idea.sourceDiscoveryId === liked.id)) {
      setLikedId(null);
      return;
    }
    const idea: Idea = ideaFromDiscovery(liked, personId, uid());
    if (commit({ ...data, ideas: [...data.ideas, idea] })) {
      setLikedId(null);
      notify(t("Saved to ideas", "Сохранили в идеи"), "success", { action: { label: t("Undo", "Отменить"), onClick: () => {
        const latest = getData();
        commit({ ...latest, ideas: latest.ideas.filter((item) => item.id !== idea.id) });
      } } });
    } else {
      notify(t("Couldn't save this idea", "Не удалось сохранить идею"), "error");
    }
  };
  const openFilters = () => {
    setDraftFilters({ ...filters });
    setFiltersOpen(true);
  };
  const savedPerson = ui.filterPerson;
  const savedIdeas = data.ideas.filter(idea =>
    savedPerson === "all" || (savedPerson === "anyone" ? !idea.personId : idea.personId === savedPerson),
  );

  return (
    <div className="ideas-page">
      <Title name={discoverEnabled ? t("Ideas","Идеи") : t("Saved ideas","Сохранённые идеи")} back={discoverEnabled ? undefined : "/"} />
      {discoverEnabled && <div className="pill-tabs ideas-mode-tabs" role="group" aria-label={t("Ideas views","Разделы идей")}>
        <button type="button" className={`pill-tab ${tab === "discover" ? "is-active" : ""}`}
          aria-pressed={tab === "discover"} onClick={() => setUi({ ideasTab: "discover" })}>
          {t("Discover","Подборка")}
        </button>
        <button type="button" className={`pill-tab ${tab === "saved" ? "is-active" : ""}`}
          aria-pressed={tab === "saved"} onClick={() => setUi({ ideasTab: "saved" })}>
          {t("Saved","Сохранённые")}
        </button>
      </div>}

      {tab === "discover" ? (
        <section className="ideas-discover" aria-label={t("Discover gift ideas","Подборка идей")}>
          <div className="ideas-filter-toolbar">
            <button className="ideas-filters-button" type="button" onClick={openFilters}>
              <SlidersHorizontal size={17} aria-hidden="true" />
              {t("Filters","Фильтры")}
              {activeFilterCount > 0 && (
                <span className="ideas-filter-count" aria-label={t("Filters active","Активных фильтров")}>
                  {activeFilterCount}
                </span>
              )}
            </button>
            {activeFilterCount > 0 && (
              <div className="ideas-active-filters" aria-label={t("Active filters","Активные фильтры")}>
                {filters.audience && (
                  <button type="button" className="ideas-filter-chip"
                    aria-label={t(`Remove ${audienceLabels[filters.audience]} filter`,`Убрать фильтр: ${audienceLabels[filters.audience]}`)}
                    onClick={() => setFilters(current => ({ ...current, audience: "" }))}>
                    {audienceLabels[filters.audience]} <X size={13} aria-hidden="true" />
                  </button>
                )}
                {filters.relationship && (
                  <button type="button" className="ideas-filter-chip"
                    aria-label={t(`Remove ${relationshipLabels[filters.relationship]} filter`,`Убрать фильтр: ${relationshipLabels[filters.relationship]}`)}
                    onClick={() => setFilters(current => ({ ...current, relationship: "" }))}>
                    {relationshipLabels[filters.relationship]} <X size={13} aria-hidden="true" />
                  </button>
                )}
                {filters.category && (
                  <button type="button" className="ideas-filter-chip"
                    aria-label={t(`Remove ${categoryLabels[filters.category]} filter`,`Убрать фильтр: ${categoryLabels[filters.category]}`)}
                    onClick={() => setFilters(current => ({ ...current, category: "" }))}>
                    {categoryLabels[filters.category]} <X size={13} aria-hidden="true" />
                  </button>
                )}
                {showBudgetFilter && filters.budget && (
                  <button type="button" className="ideas-filter-chip"
                    aria-label={t(`Remove ${budgetLabels[filters.budget]} filter`,`Убрать фильтр: ${budgetLabels[filters.budget]}`)}
                    onClick={() => setFilters(current => ({ ...current, budget: "" }))}>
                    {budgetLabels[filters.budget]} <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {suggestion ? (
            <div className="ideas-swipe-stage" ref={stageRef}>
              <svg className="ideas-stage-wave" viewBox="0 0 400 500"
                preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="givvy-discover-wave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="var(--discover-wave-top)" />
                    <stop offset=".35" stopColor="var(--discover-wave-middle)" />
                    <stop offset=".8" stopColor="var(--discover-wave-bottom)" />
                    <stop offset="1" stopColor="var(--discover-wave-bottom)" />
                  </linearGradient>
                </defs>
                <path d={WAVE_SHAPE_PATH} fill="url(#givvy-discover-wave)" />
              </svg>
              <article className={`ideas-discovery-card ${exiting ? "is-exiting" : ""} ${dragX ? "is-dragging" : ""}`}
                data-swipe-direction={dragX > 0 ? "right" : dragX < 0 ? "left" : "none"}
                style={{
                  transform: `translate3d(${dragX}px, 0, 0) rotate(${dragX / 24}deg)`,
                  touchAction: "pan-y",
                }}
                onPointerDown={e => {
                  if (isAnimating || liked || (e.pointerType === "mouse" && e.button !== 0)) return;
                  dragStart.current = { x: e.clientX, y: e.clientY, dx: 0 };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={e => {
                  if (!dragStart.current || isAnimating) return;
                  const deltaX = e.clientX - dragStart.current.x;
                  const deltaY = e.clientY - dragStart.current.y;
                  if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) return;
                  if (Math.abs(deltaY) > Math.abs(deltaX) * 1.3 && !dragStart.current.dx) {
                    dragStart.current = null;
                    return;
                  }
                  dragStart.current.dx = deltaX;
                  setDragX(Math.max(-170, Math.min(170, deltaX)));
                }}
                onPointerUp={releaseDrag}
                onPointerCancel={() => { dragStart.current = null; setDragX(0); }}>
                <div className="ideas-discovery-visual">
                  <img className="ideas-discovery-photo" src={suggestion.image} alt={suggestionName(suggestion)} draggable={false}/>
                  <div className={`ideas-swipe-overlay ${dragX >= 0 ? "positive" : "negative"}`}
                    style={{ opacity: Math.min(0.85, Math.abs(dragX) / 150) }} aria-hidden="true">
                    {dragX >= 0 ? <Heart size={65} strokeWidth={2.2} fill="currentColor"/> :
                      <X size={72} strokeWidth={2.4}/>}
                  </div>
                </div>
                <div className="ideas-discovery-caption">
                  <h2>{suggestionName(suggestion)}</h2>
                  <p><strong>{priceText(suggestionPrice(suggestion))}</strong> · {suggestionFits(suggestion)}</p>
                </div>
              </article>
              <div className="ideas-reactions" role="group" aria-label={t("React to gift idea","Нравится или нет")}>
                <button type="button" className="ideas-reaction ideas-dislike"
                  aria-label={t("Dislike idea","Пропустить идею")} disabled={isAnimating}
                  onClick={() => reactToIdea("left")}>
                  <X size={27} strokeWidth={2.6} aria-hidden="true"/>
                </button>
                <button type="button" className="ideas-reaction ideas-like"
                  aria-label={t("Like idea","Сохранить идею")} disabled={isAnimating}
                  onClick={() => reactToIdea("right")}>
                  <Heart size={27} strokeWidth={1.8} fill="currentColor" aria-hidden="true"/>
                </button>
              </div>
            </div>
          ) : (
            <div className="ideas-discover-empty">
              <EmptyState compact Icon={GiftIcon}
                title={t("You've seen all the ideas in this selection.","Все идеи в этой подборке просмотрены")}
                description={t("Explore saved ideas or revisit something you skipped.","Откройте сохранённые идеи или верните пропущенные.")}
                action={{label:t("See saved ideas","К сохранённым идеям"),onClick:()=>setUi({ideasTab:"saved"})}}/>
              {data.skipped.some(id => suggestions.some(suggestion => suggestion.id === id)) && (
                <button type="button" className="ideas-review-skipped"
                  onClick={() => {
                    if (commit({ ...data, skipped: data.skipped.filter(id =>
                      !suggestions.some(suggestion => suggestion.id === id)) })) {
                      notify(t("Skipped ideas are back","Пропущенные идеи вернулись"));
                    }
                  }}>
                  {t("Review skipped ideas","Вернуть пропущенные")}
                </button>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="ideas-saved" aria-label={t("Saved gift ideas","Сохранённые идеи")}>
          <div className="filter-row ideas-people-filters" aria-label={t("Filter ideas by person","Фильтр по людям")}>
            {[{ id: "all", name: t("All","Все") }, { id: "anyone", name: t("Anyone","Для кого угодно") },
              ...data.people].map(person => (
              <button key={person.id} data-ph="ideas-filter-person" type="button"
                className={`filter-pill ${savedPerson === person.id ? "active" : ""}`}
                aria-pressed={savedPerson === person.id}
                onClick={() => setUi({ filterPerson: person.id })}>
                {person.name}
              </button>
            ))}
          </div>
          {savedIdeas.length ? (
            <div className="smallcards-grid ideas-saved-grid">
              {savedIdeas.map(idea => (
                <Product key={idea.id} item={idea}
                  onClick={() => openGiftPreview(`idea:${idea.id}`)}/>
              ))}
            </div>
          ) : (
            <EmptyState Icon={GiftIcon}
              title={savedPerson!=="all"&&data.ideas.length?t("No matches for this person","Для этого человека идей нет"):t("No saved ideas yet","Пока нет сохранённых идей")}
              description={t("Save a gift without an event, and it will wait here.","Сохраните подарок без события, и он будет ждать здесь.")}
              action={savedPerson!=="all"&&data.ideas.length
                ? {label:t("Show all ideas","Все идеи"),onClick:()=>setUi({filterPerson:"all"})}
                : {label:t("Add an idea","Добавить идею"),onClick:()=>openGiftFlow({personId:""})}}/>
          )}
        </section>
      )}

      {filtersOpen && (
        <Sheet title={t("Filters","Фильтры")} onClose={() => setFiltersOpen(false)}>
          <div className="ideas-filter-sheet">
            <label className="ideas-filter-select-field">
              <span>{t("Age","Возраст")}</span>
              <span className="ideas-filter-select-wrap">
                <select aria-label={t("Age","Возраст")} value={draftFilters.audience}
                  onChange={e => setDraftFilters(current => ({ ...current, audience: e.target.value as Audience | "" }))}>
                  <option value="">{t("Any age","Любой возраст")}</option>
                  <option value="adult">{audienceLabels.adult}</option>
                  <option value="child">{audienceLabels.child}</option>
                </select>
                <ChevronDown size={18} aria-hidden="true"/>
              </span>
            </label>
            <label className="ideas-filter-select-field">
              <span>{t("Relationship","Кем приходится")}</span>
              <span className="ideas-filter-select-wrap">
                <select aria-label={t("Relationship","Кем приходится")} value={draftFilters.relationship}
                  onChange={e => setDraftFilters(current => ({ ...current, relationship: e.target.value as Relationship | "" }))}>
                  <option value="">{t("Anyone","Для кого угодно")}</option>
                  <option value="close">{relationshipLabels.close}</option>
                  <option value="friend">{relationshipLabels.friend}</option>
                  <option value="colleague">{relationshipLabels.colleague}</option>
                  <option value="acquaintance">{relationshipLabels.acquaintance}</option>
                </select>
                <ChevronDown size={18} aria-hidden="true"/>
              </span>
            </label>
            <label className="ideas-filter-select-field">
              <span>{t("Category","Категория")}</span>
              <span className="ideas-filter-select-wrap">
                <select aria-label={t("Category","Категория")} value={draftFilters.category}
                  onChange={e => setDraftFilters(current => ({ ...current, category: e.target.value as Category | "" }))}>
                  <option value="">{t("Any category","Любая категория")}</option>
                  <option value="home">{categoryLabels.home}</option>
                  <option value="books">{categoryLabels.books}</option>
                </select>
                <ChevronDown size={18} aria-hidden="true"/>
              </span>
            </label>
            {showBudgetFilter && <label className="ideas-filter-select-field">
              <span>{t("Budget","Бюджет")}</span>
              <span className="ideas-filter-select-wrap">
                <select aria-label={t("Budget","Бюджет")} value={draftFilters.budget}
                  onChange={e => setDraftFilters(current => ({ ...current, budget: e.target.value as Budget | "" }))}>
                  <option value="">{t("Any budget","Любой бюджет")}</option>
                  <option value="under1000">{budgetLabels.under1000}</option>
                  <option value="mid">{budgetLabels.mid}</option>
                  <option value="over2000">{budgetLabels.over2000}</option>
                </select>
                <ChevronDown size={18} aria-hidden="true"/>
              </span>
            </label>}
            <div className="ideas-filter-footer">
              <button type="button" className="button-outline"
                onClick={() => setDraftFilters({ ...initialFilters })}>{t("Clear","Сбросить")}</button>
              <Button type="button" onClick={() => {
                setFilters({ ...draftFilters });
                setFiltersOpen(false);
              }}>{t("Apply filters","Применить")}</Button>
            </div>
          </div>
        </Sheet>
      )}

      {liked && (
        <Sheet title={t("Save this idea for who?","Для кого эта идея?")} onClose={() => setLikedId(null)}>
          <div className="ideas-recipient-sheet">
            <button type="button" className="ideas-recipient-option ideas-recipient-anyone"
              onClick={() => saveFor("")}>
              <span className="ideas-recipient-anyone-icon" aria-hidden="true">
                <UsersRound size={21} aria-hidden="true"/>
              </span>
              <span className="ideas-recipient-text"><strong>{t("Anyone","Для кого угодно")}</strong>
                <small>{t("A universal idea","Универсальная идея")}</small></span>
              <ChevronRight size={19} className="ideas-recipient-chevron" aria-hidden="true"/>
            </button>
            {data.people.map(person => (
              <button type="button" className="ideas-recipient-option" key={person.id}
                onClick={() => saveFor(person.id)}>
                <PersonAvatar person={person} className="ideas-recipient-avatar"/>
                <span className="ideas-recipient-text"><strong>{person.name}</strong></span>
                <ChevronRight size={19} className="ideas-recipient-chevron" aria-hidden="true"/>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
