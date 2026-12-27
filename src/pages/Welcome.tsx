import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { HomeBrand } from "../components/HomeBrand";
import { t } from "../utils/format";
import candle from "../assets/discovery/candle.jpg";
import blanket from "../assets/discovery/blanket.jpg";

/** The only introduction: what the app looks like, then straight to the account. */
export function Welcome() {
  const [params] = useSearchParams();
  const requested = params.get("next") || "/";
  const next = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";
  const query = encodeURIComponent(next);
  return <div className="guided-onboarding auth-welcome">
    <header className="guided-topbar"><HomeBrand /></header>
    <div className="guided-content">
      <section className="guided-stage guided-intro">
        <div className="welcome-example" role="img" aria-label={t(
          "Example: Mom's birthday in 23 days, one gift bought and one to buy",
          "Пример: день рождения мамы через 23 дня, один подарок куплен, один ещё нужно купить")}>
          <div className="welcome-example-person">
            <span className="person-avatar">{t("M", "М")}</span>
            <span><strong>{t("Mom", "Мама")}</strong><small>{t("Birthday in 23 days", "День рождения через 23 дня")}</small></span>
          </div>
          <div className="welcome-example-gift">
            <img src={candle} alt=""/><span>{t("Scented candle", "Ароматическая свеча")}</span>
            <em className="is-ready"><Check size={14}/>{t("Bought", "Куплено")}</em>
          </div>
          <div className="welcome-example-gift">
            <img src={blanket} alt=""/><span>{t("Throw blanket", "Плед")}</span>
            <em>{t("To buy", "Купить")}</em>
          </div>
        </div>
        <h1>{t("All your gifts, in one place.", "Все подарки в одном месте")}</h1>
        <p>{t("Remember birthdays, save ideas and see what is still left to buy.",
          "Дни рождения, идеи и список того, что ещё нужно купить.")}</p>
        <div className="guided-actions">
          <Link className="guided-primary" to={`/account?mode=sign-up&next=${query}`}>
            {t("Get started", "Начать")} <ArrowRight size={18} />
          </Link>
          <Link className="guided-text-action" to={`/account?mode=sign-in&next=${query}`}>
            {t("I already have an account", "У меня уже есть аккаунт")}
          </Link>
        </div>
      </section>
    </div>
  </div>;
}
