import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Button, FieldError } from "../components/Primitives";
import { HomeBrand } from "../components/HomeBrand";
import { AccountProfile } from "./AccountProfile";
import { useAuth } from "../auth/AuthContext";
import {
  authErrorField,
  authErrorMessage,
  resetPassword,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "../auth/providers";
import { t } from "../utils/format";

// Apple is only an actual sign-in option when configured by the owner.
const appleEnabled = import.meta.env.VITE_AUTH_APPLE === "1";
function GoogleMark() {
  return (
    <svg width="19" height="19" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
function AppleMark() {
  return (
    <svg width="17" height="19" viewBox="0 0 814 1000" aria-hidden="true" fill="currentColor">
      <path d="M788 341c-6 4-108 62-108 190 0 149 131 202 135 203-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-164-40c-77 0-104 41-167 41s-106-57-156-128C46 790 0 664 0 544c0-193 125-295 249-295 66 0 121 43 162 43 40 0 102-46 177-46 29 0 131 3 200 95zM554 159c31-37 53-88 53-139 0-7-1-14-2-20-50 2-110 34-146 76-28 32-55 83-55 135 0 8 1 16 2 18 3 1 9 2 14 2 45 0 102-30 134-72z" />
    </svg>
  );
}

export function Account() {
  const { status } = useAuth();

  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Only authenticated users can access design-only previews.
  const preview = (status === "signed-in" || status === "testing") &&
    (params.get("preview") === "sign-in" || params.get("preview") === "sign-up");
  const requestedMode = params.get("preview") === "sign-up" || (!preview && params.get("mode") === "sign-up") ? "sign-up" : "sign-in";
  const requestedNext = params.get("next") || "/";
  const next = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/";
  const [mode, setMode] = useState<"sign-in" | "sign-up">(requestedMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [byEmail, setByEmail] = useState(false);
  const [info, setInfo] = useState("");
  const [resetMode, setResetMode] = useState(false);

  const setScreen = (screen: "sign-in" | "sign-up") => {
    setMode(screen);
    setError("");
    setFieldErrors({});
    setInfo("");
    setResetMode(false);
    setPassword("");
    if (preview) navigate(`/account?preview=${screen}`, { replace: true });
  };

  const run = async (action: () => Promise<void>, after?: string) => {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await action();
      if (after) setInfo(after);
      else navigate(next, { replace: true });
    } catch (err) {
      const message = authErrorMessage(err), field = authErrorField(err);
      if (message && field && byEmail) setFieldErrors({ [field]: message });
      else if (message) setError(message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    const problems = {
      ...(mode === "sign-up" && !name.trim() && { name: t("Write your name.", "Напишите ваше имя.") }),
      ...(!/^\S+@\S+\.\S+$/.test(email.trim()) && { email: t("Enter a valid email address.", "Проверьте адрес почты.") }),
      ...(password.length < 6 && { password: t("At least 6 characters.", "Не меньше 6 символов.") }),
    };
    setFieldErrors(problems);
    if (Object.keys(problems).length) return;
    if (preview) {
      setInfo(mode === "sign-up"
        ? t("Preview only — your account wasn't created and nothing was saved.", "Это пример: аккаунт не создан, ничего не сохранено.")
        : t("Preview only — no sign-in request was sent.", "Это пример: запрос на вход не отправлен."));
      return;
    }
    void run(() => mode === "sign-in"
      ? signInWithEmail(email, password)
      : signUpWithEmail(email, password, name));
  };

  const providerClick = (provider: "google" | "apple") => {
    if (preview) {
      setError("");
      const label = provider === "google" ? "Google" : "Apple";
      setInfo(t(`Preview only — ${label} sign-in wasn't started.`, `Это пример: вход через ${label} не запущен.`));
      return;
    }
    void run(provider === "google" ? signInWithGoogle : signInWithApple);
  };

  // A design preview stays available regardless of Firebase credentials or
  // current signed-in account and must never change auth or persistent data.
  if (!preview && status === "disabled")
    return <div className="auth-unavailable">
      <HomeBrand />
      <h1>{t("Sign-in is temporarily unavailable", "Вход временно недоступен")}</h1>
      <p>{t("Authentication isn't configured for this build. Your existing data remains untouched.", "В этой сборке вход не настроен. Ваши данные не изменились.")}</p>
      <Link className="button-secondary" to="/welcome">{t("Back", "Назад")}</Link>
    </div>;

  if (!preview && (status==="signed-in" || status==="testing"))
    return <AccountProfile/>;

  return (
    <div className="auth-screen">
      <header className="auth-brand">
        <Link to={preview || status === "signed-in" || status === "testing" ? "/settings" : "/welcome"} className="auth-back"
          aria-label={preview ? t("Back to Settings", "К настройкам") : t("Back", "Назад")}>
          <ArrowLeft size={20} aria-hidden="true"/>
        </Link>
        <HomeBrand />
      </header>
      <div className="auth-bottom-sheet">
      <div className="auth-wave" aria-hidden="true">
        <svg viewBox="0 0 400 94" preserveAspectRatio="none">
          <path d="M0 51 C85 10 142 64 225 41 C302 19 351 35 400 48 L400 94 L0 94 Z" fill="var(--surface)" />
        </svg>
      </div>
      <section className="auth-panel" aria-label={mode === "sign-in" ? t("Sign in", "Вход") : t("Create account", "Регистрация")}>
        <h1>{mode === "sign-in" ? t("Welcome back", "С возвращением") : t("Create your account", "Создайте аккаунт")}</h1>
        <p className="auth-intro">{mode === "sign-in"
          ? t("Your gifts are waiting.", "Ваши подарки на месте.")
          : t("So your gifts are safe and open on any device.", "Чтобы подарки не потерялись и открывались на любом устройстве.")}</p>
        {preview && (
          <p className="auth-preview-badge" role="status">{t("Design preview · no account changes", "Пример экрана, аккаунт не изменится")}</p>
        )}
<div className="auth-providers">
              <button data-ph="account-google" className="auth-provider" type="button"
                disabled={busy || (!preview && status === "loading")} onClick={() => providerClick("google")}>
                <GoogleMark/> {t("Continue with Google", "Продолжить с Google")}
              </button>
              {(appleEnabled || preview) && (
                <button data-ph="account-apple" className="auth-provider" type="button"
                  disabled={busy || (!preview && status === "loading")} onClick={() => providerClick("apple")}>
                  <AppleMark/> {t("Continue with Apple", "Продолжить с Apple")}
                </button>
              )}
            </div>
        {error && <p className="warning auth-feedback" role="alert">{error}</p>}
        {!byEmail ? <>
          {info && <p className="auth-feedback auth-info" role="status">{info}</p>}
          <div className="auth-divider"><span>{t("or", "или")}</span></div>
          <button data-ph="account-by-email" type="button" className="auth-provider auth-by-email" onClick={() => setByEmail(true)}>
            <Mail size={18} aria-hidden="true"/> {t("Use email", "Через почту")}
          </button>
        </> : <>
        <form className="auth-form" noValidate onSubmit={submit}>
          {mode === "sign-up" && <div>
            <label className="auth-field">
              <UserRound size={19} aria-hidden="true"/>
              <input type="text" autoComplete="name" placeholder={t("Your name", "Ваше имя")} autoFocus
                maxLength={70} value={name} onChange={e => setName(e.target.value)}
                aria-label={t("Name", "Имя")} aria-invalid={fieldErrors.name ? true : undefined}/>
            </label>
            <FieldError>{fieldErrors.name}</FieldError>
          </div>}
          <div><label className="auth-field">
            <Mail size={19} aria-hidden="true"/>
            <input type="email" autoComplete="email" placeholder={t("Email", "Почта")}
              value={email} onChange={e => setEmail(e.target.value)} aria-label={t("Email", "Почта")}
              aria-invalid={fieldErrors.email ? true : undefined}/>
          </label>
            <FieldError>{fieldErrors.email}</FieldError></div>
          <div><label className="auth-field">
            <LockKeyhole size={19} aria-hidden="true"/>
            <input type={showPassword ? "text" : "password"}
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              placeholder={t("Password", "Пароль")} value={password}
              aria-invalid={fieldErrors.password ? true : undefined}
              onChange={e => setPassword(e.target.value)} aria-label={t("Password", "Пароль")}/>
            <button className="auth-eye" type="button"
              aria-label={showPassword ? t("Hide password", "Скрыть пароль") : t("Show password", "Показать пароль")}
              onClick={() => setShowPassword(v => !v)}>
              {showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}
            </button>
          </label>
            <FieldError>{fieldErrors.password}</FieldError>
            {mode === "sign-up" && !fieldErrors.password && <p className="field-help">{t("At least 6 characters", "Не меньше 6 символов")}</p>}</div>
          {info && <p className="auth-feedback auth-info" role="status">{info}</p>}
          <Button data-ph={mode === "sign-in" ? "account-email-sign-in" : "account-email-sign-up"}
            className="button-full auth-primary" disabled={busy || (!preview && status === "loading")}>
            {busy ? t("Please wait…", "Подождите…") : mode === "sign-in" ? t("Sign in", "Войти") : t("Create account", "Создать аккаунт")}
          </Button>
        </form>
        {mode === "sign-in" && (
          <button data-ph="account-forgot-password" className="auth-forgot" type="button"
            disabled={busy} onClick={() => { setError("");setInfo("");setResetMode(true); }}>
            {t("Forgot password?", "Забыли пароль?")}
          </button>
        )}
        {mode === "sign-in" && resetMode && (
          <div className="auth-reset" role="group" aria-label={t("Reset password", "Сброс пароля")}>
            <p>{t("Enter your email above, then request a reset link.", "Укажите почту выше, и мы пришлём ссылку для нового пароля.")}</p>
            <button type="button" disabled={busy} onClick={() => {
              if (!email.trim()) { setFieldErrors({ email: t("Enter your email first.", "Сначала укажите почту.") });return; }
              if (preview) { setInfo(t("Preview only — no reset email was sent.", "Это пример: письмо не отправлено."));setResetMode(false);return; }
              void run(() => resetPassword(email), t("If an account exists for this email, a reset link is on its way.", "Если аккаунт с этой почтой есть, мы отправили ссылку."));
              setResetMode(false);
            }}>{t("Send reset link", "Прислать ссылку")}</button>
          </div>
        )}
        </>}
      </section>
      <div className="auth-switch">
        {mode === "sign-in" ? t("New to Givvy?", "Впервые в Givvy?") : t("Already have an account?", "Уже есть аккаунт?")}
        <button data-ph="account-switch-mode" type="button"
          onClick={() => setScreen(mode === "sign-in" ? "sign-up" : "sign-in")}>
          {mode === "sign-in" ? t("Create account", "Создать аккаунт") : t("Sign in", "Войти")}
        </button>
      </div>
      {preview && <Link to="/settings" className="auth-return">{t("Back to Settings", "К настройкам")}</Link>}
      </div>
    </div>
  );
}
