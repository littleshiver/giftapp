import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import {
  analyticsAvailable,
  capturePageview,
  getConsent,
  setAnalyticsUser,
  setConsent,
  subscribeConsent,
} from "./analytics";
import { t } from "../utils/format";

export const useAnalyticsConsent = () =>
  useSyncExternalStore(subscribeConsent, getConsent, () => null);

/** Sends hash-route pageviews and keeps the Firebase uid in sync. */
export function AnalyticsTracker() {
  const location = useLocation(),
    auth = useAuth();
  useEffect(() => {
    capturePageview(location.pathname);
  }, [location.pathname]);
  useEffect(() => {
    if (auth.status === "signed-in") setAnalyticsUser(auth.user?.uid ?? null);
    else if (auth.status === "guest") setAnalyticsUser(null);
  }, [auth.status, auth.user?.uid]);
  return null;
}

/** A thin bar above the navigation. Nothing is collected until "Allow". */
export function ConsentBanner() {
  const consent = useAnalyticsConsent();
  if (!analyticsAvailable || consent !== null) return null;
  return (
    <div className="consent-banner" role="region" aria-label={t("Analytics consent", "Согласие на статистику")}>
      <p>{t("Share anonymous usage stats? Names, dates and notes are never recorded.",
        "Поделиться анонимной статистикой? Имена, даты и заметки мы не записываем.")}</p>
      <div className="consent-actions">
        <button data-ph="consent-deny" type="button" className="button-secondary" onClick={() => setConsent("denied")}>
          {t("No", "Нет")}
        </button>
        <button data-ph="consent-allow" type="button" className="button-primary" onClick={() => setConsent("granted")}>
          {t("Allow", "Разрешить")}
        </button>
      </div>
    </div>
  );
}
