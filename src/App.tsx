import { useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Navigation } from "./components/UI";
import { EditorSheet } from "./components/EditorSheet";
import { GiftPreviewSheet, GiftDetailPage, GiftEditPage } from "./components/GiftPreview";
import { OccasionRecipientPicker, GiftFlowSheet } from "./components/OccasionPickers";
import { Onboarding } from "./pages/Onboarding";
import { Components } from "./pages/Components";
import { Home } from "./pages/Home";
import { Events } from "./pages/Events";
import { People } from "./pages/People";
import { Ideas } from "./pages/Ideas";
import { Settings } from "./pages/Settings";
import { SettingsBudgets, SettingsHolidays, SettingsReminders, SettingsAbout, SettingsDeveloper } from "./pages/SettingsSections";
import { Account } from "./pages/Account";
import { EventDetail, PersonDetail } from "./pages/Details";
import { useApp } from "./state/AppState";
import { useAuth } from "./auth/AuthContext";
import { ConsentBanner } from "./analytics/AnalyticsTracker";
import { t } from "./utils/format";
import { Welcome } from "./pages/Welcome";
function AuthLoading({ failed }: { failed?: boolean }) {
  return <div className="auth-gate-loading" role={failed ? "alert" : "status"}>
    <strong>{failed ? t("Could not load your account","Не удалось открыть аккаунт") : t("Getting your gifts ready…","Открываем ваши подарки…")}</strong>
    <p>{failed ? t("Check your connection and try again. Your saved gifts have not been deleted.","Проверьте интернет и попробуйте ещё раз. Ваши подарки на месте.") : t("This takes a moment.","Это займёт пару секунд.")}</p>
    {failed && <button type="button" className="button-secondary" onClick={() => window.location.reload()}>{t("Try again","Попробовать ещё раз")}</button>}
  </div>;
}

/** Only verified Firebase sessions can enter the real app. */
export function App() {
  const auth = useAuth();
  const { accountDataUid, syncStatus, data } = useApp();
  const location = useLocation();
  if (auth.status === "loading") return <AuthLoading />;
  if (auth.status !== "signed-in" && auth.status !== "testing") {
    const intended = location.pathname + location.search;
    return <Routes>
      <Route path="/welcome" element={<Welcome />} />
      <Route path="/account" element={<Account />} />
      <Route path="*" element={<Navigate to={`/welcome?next=${encodeURIComponent(intended)}`} replace />} />
    </Routes>;
  }
  // Do not render old guest records or data from another account while loading.
  if (auth.status === "signed-in" && auth.user && accountDataUid !== auth.user.uid)
    return <AuthLoading failed={syncStatus === "error"} />;
  // New accounts answer the first question even when opening a deep link.
  if (auth.status === "signed-in" && syncStatus !== "loading" && !data.settings.onboardingComplete &&
      !data.people.length && !data.events.length && !data.gifts.length &&
      !data.ideas.length && location.pathname !== "/onboarding" && location.pathname !== "/account")
    return <Navigate to="/onboarding" replace />;
  return <AuthenticatedApp />;
}

function AuthenticatedApp() {
  const { data, editor, giftPreviewId, giftFlow, closeGiftPreview, openGiftPreview, openGiftFlow, closeGiftFlow, warning, upgradeNotice, closeEditor, syncStatus, budgetsEnabled } = useApp(),
    location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    closeEditor();
    closeGiftPreview();
    closeGiftFlow();
    // Deep-linked Home gift actions land on the real occasion page first,
    // then open its read-only gift sheet. This also works on reload/back.
    const occasionId = location.pathname.match(/^\/events\/([^/]+)$/)?.[1];
    if (!occasionId || !data.events.some((e) => e.id === occasionId)) return;
    const query = new URLSearchParams(location.search);
    const giftId = query.get("gift");
    if (giftId && data.gifts.some((g) => g.id === giftId && g.eventId === occasionId)) {
      openGiftPreview(giftId);
    } else if (query.get("addGift") === "1") {
      openGiftFlow({ eventId: occasionId });
    }
  }, [location.pathname, location.search]);
  const sheetOpen = Boolean(editor || giftPreviewId || giftFlow);
  return (
    <div className="app-shell" data-budgets={budgetsEnabled ? "on" : "off"}>
      <div inert={sheetOpen} aria-hidden={sheetOpen || undefined}>
        <main className={[
          "app-main",
          location.pathname === "/" ? "app-main-home" : "",
          location.pathname === "/ideas" ? "app-main-ideas" : "",
          location.pathname.startsWith("/people/") ? "app-main-profile" : "",
          location.pathname.startsWith("/events/") ? "app-main-event-detail" : "",
        ].filter(Boolean).join(" ")}>
          {warning && (
            <div className="notice" role="alert">
              {warning}
            </div>
          )}
          {upgradeNotice && (
            <details className="notice">
              <summary>{t("Saved data upgrade preview","Мы обновили формат данных")}</summary>
              <p>{t("Your old storage is untouched. Ideas are now separate, Planned became To buy and Given became Bought. Original records remain in backups. A new copy is written only when you save a change.",
                "Старые записи не изменились. Идеи теперь хранятся отдельно, «Запланировано» стало «Купить», а «Подарено» — «Куплено». Новая копия появится, когда вы что-нибудь сохраните.")}</p>
              <Link data-ph="upgrade-review-backups" to="/settings">{t("Review and export backups","Скачать копию данных")}</Link>
            </details>
          )}
          <Routes>
            <Route
              path="/"
              element={
                !warning &&
                // Wait for a signed-in account to load before deciding the
                // user is new (a fresh device starts with an empty cache).
                syncStatus !== "loading" &&
                !data.settings.onboardingComplete &&
                !data.people.length &&
                !data.events.length &&
                !data.gifts.length &&
                !data.ideas.length ? (
                  <Navigate to="/onboarding" replace />
                ) : (
                  <Home />
                )
              }
            />
            <Route path="/events" element={<Events />} />
            <Route path="/events/:id" element={<EventDetail />} />
            <Route path="/gifts/:id" element={<GiftDetailPage />} />
            <Route path="/gifts/:id/edit" element={<GiftEditPage />} />
            <Route path="/people" element={<People />} />
            <Route path="/people/:id" element={<PersonDetail />} />
            <Route path="/ideas" element={<Ideas />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/settings/budgets" element={<SettingsBudgets />} />
            <Route path="/settings/holidays" element={<SettingsHolidays />} />
            <Route path="/settings/reminders" element={<SettingsReminders />} />
            <Route path="/settings/about" element={<SettingsAbout />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/account" element={<Account />} />
            <Route path="/welcome" element={<Navigate to="/" replace />} />
            {import.meta.env.DEV && (
              <>
                <Route path="/components" element={<Components />} />
                <Route path="/settings/developer" element={<SettingsDeveloper />} />
              </>
            )}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        {location.pathname !== "/onboarding" && <>
          {/* Asked once there is something to look at, never over the first steps. */}
          {data.gifts.length > 0 && <ConsentBanner />}
          <Navigation />
        </>}
      </div>
      <GiftPreviewSheet />
      <OccasionRecipientPicker />
      <GiftFlowSheet />
      {editor && (
        <EditorSheet
          key={`${editor.type}-${editor.id || "new"}-${editor.prefill?.id || ""}-${editor.nonce || ""}`}
        />
      )}
    </div>
  );
}
