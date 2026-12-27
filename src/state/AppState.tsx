import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AppData, Editor, Idea } from "../domain/models";
/** Optional transient picker context; never saved into account data. */
export interface PreviewContext {eventId?:string;personId?:string;prefill?:Idea;}
import { today, setFormatPreferences, language, t } from "../utils/format";
import { ConfirmSheet, type ConfirmRequest } from "../components/Primitives";
import { discoverySuggestions } from "../domain/discovery";
import { CheckCircle2, AlertCircle, Info } from "lucide-react";
import { ensureBirthdayOccasions } from "../domain/birthdays";
import { load, write } from "../persistence/storage";
import { initialData } from "../domain/initial";
import { useAuth } from "../auth/AuthContext";
import {
  hasContent,
  loadRemote,
  mergeGuestInto,
  subscribe,
  writeDiff,
} from "../sync/cloud";

export type SyncStatus = "local" | "loading" | "synced" | "saving" | "error";
const ACCOUNT_CACHE = (uid: string) => `givvy_account_${uid}`;
const GUEST_BACKUP_KEY = "givvy_guest_backup_v3";
function readCache(uid: string): AppData | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_CACHE(uid));
    return raw ? (JSON.parse(raw) as AppData) : null;
  } catch {
    return null;
  }
}
function writeCache(uid: string, data: AppData) {
  try {
    localStorage.setItem(ACCOUNT_CACHE(uid), JSON.stringify(data));
  } catch {
    /* Cache is optional; Firestore keeps its own offline copy. */
  }
}
import { emptyDemo, filledDemo } from "../domain/demo";

export type PreviewMode = "my" | "empty" | "filled";
const PREVIEW_KEY = "givvy_preview_mode";
const DISCOVER_KEY = "givvy_discover_preview";
/** Swiping through a handful of ideas is a dead end, so the section waits. */
const DISCOVER_MINIMUM = 50;
export interface ToastAction { label: string; onClick: () => void; }
/** Known context of the single "add a gift" path; missing parts are asked. */
export interface GiftFlow { eventId?: string; personId?: string; }
interface UiState {
  selected: string;
  month: string;
  filterPerson: string;
  ideasTab: "discover" | "saved";
  greetingDismissed: boolean;
  recipientPickerEventId: string;
}
interface State {
  upgradeNotice: boolean;
  ui: UiState;
  setUi: (patch: Partial<UiState>) => void;
  data: AppData;
  personalData: AppData;
  previewMode: PreviewMode;
  setPreviewMode: (mode: PreviewMode) => void;
  budgetsEnabled: boolean;
  setBudgetsEnabled: (enabled: boolean) => void;
  commit: (data: AppData, recovery?: boolean) => boolean;
  /** "local" for guests; otherwise the state of the account sync. */
  syncStatus: SyncStatus;
  /** Account whose saved data is ready to display (never a previous guest). */
  accountDataUid: string | null;
  editor: Editor | null;
  giftPreviewId: string | null;
  giftPreviewContext: PreviewContext | null;
  openGiftPreview: (id: string, context?: PreviewContext) => void;
  closeGiftPreview: () => void;
  /** Who → an idea or your own name → save. Every "add gift" starts here. */
  giftFlow: GiftFlow | null;
  openGiftFlow: (context?: GiftFlow) => void;
  closeGiftFlow: () => void;
  discoverEnabled: boolean;
  setDiscoverEnabled: (enabled: boolean) => void;
  /** Latest data, for undo buttons that run after later edits. */
  getData: () => AppData;
  /** In-app yes/no question; resolves to the answer. */
  ask: (request: ConfirmRequest) => Promise<boolean>;
  openEditor: (e: Editor) => void;
  closeEditor: () => void;
  notify: (
    s: string,
    tone?: "success" | "error" | "info",
    options?: { persistent?: boolean; action?: ToastAction },
  ) => void;
  warning: string;
}
const Context = createContext<State | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const [ui, updateUi] = useState<UiState>(() => ({
    selected: today(),
    month: today(),
    filterPerson: "all",
    ideasTab: "discover",
    greetingDismissed: false,
    recipientPickerEventId: "",
  }));
  const setUi = (patch: Partial<UiState>) =>
    updateUi((current) => ({ ...current, ...patch }));
  const [loaded] = useState(() => {
    const result = load();
    setFormatPreferences(result.data.settings);
    return { ...result, data: ensureBirthdayOccasions(result.data) };
  }),
    [personalData, setPersonalData] = useState(loaded.data),
    [upgradeNotice, setUpgradeNotice] = useState(loaded.upgraded),
    [blocked, setBlocked] = useState(loaded.blocked),
    [warning, setWarning] = useState(loaded.warning);
  const auth = useAuth(),
    uid = auth.status === "signed-in" ? auth.user!.uid : null,
    [accountDataUid, setAccountDataUid] = useState<string | null>(null),
    [syncStatus, setSyncStatus] = useState<SyncStatus>(
      auth.status === "loading" ? "loading" : "local",
    ),
    /** Last version known to be in Firestore: the base for diffs. */
    remote = useRef<AppData | null>(null),
    accountUid = useRef<string | null>(null);
  useEffect(() => {
    if (auth.status === "loading") return;
    if (!uid) {
      setAccountDataUid(null);
      if (accountUid.current) {
        // Signed out: show this browser's guest data again (empty after a
        // migration), never the previous account's lists.
        accountUid.current = null;
        remote.current = null;
        setEditor(null);
        setPersonalData(ensureBirthdayOccasions(load().data));
      }
      setSyncStatus("local");
      return;
    }
    accountUid.current = uid;
    setAccountDataUid(null);
    let stop: (() => void) | undefined,
      cancelled = false;
    setSyncStatus("loading");
    const cached = readCache(uid);
    if (cached) {
      setPersonalData(ensureBirthdayOccasions(cached));
      setAccountDataUid(uid);
    }
    (async () => {
      const current = await loadRemote(uid);
      if (cancelled) return;
      const guest = load();
      if (
        !guest.blocked &&
        (hasContent(guest.data) || (!current && guest.data.settings.onboardingComplete))
      ) {
        // Everything entered as a guest (including onboarding) moves into
        // the account, then the guest copy is cleared so it can't be merged
        // into a different account later. A raw backup stays in this browser.
        const merged = ensureBirthdayOccasions(mergeGuestInto(current, guest.data));
        await writeDiff(uid, current, merged);
        try {
          localStorage.setItem(GUEST_BACKUP_KEY, JSON.stringify({ version: 3, data: guest.data }));
          write(initialData());
        } catch {
          /* Backup is best-effort. */
        }
        if (hasContent(guest.data)) notify(t("Your lists are now saved to your account ✓", "Ваши списки сохранены в аккаунте ✓"));
      } else if (!current) {
        await writeDiff(uid, null, initialData());
      }
      if (cancelled) return;
      stop = await subscribe(
        uid,
        (data) => {
          remote.current = data;
          const ready = ensureBirthdayOccasions(data);
          setPersonalData(ready);
          writeCache(uid, ready);
          setAccountDataUid(uid);
          setSyncStatus("synced");
        },
        () => setSyncStatus("error"),
      );
      if (cancelled) stop();
    })().catch(() => !cancelled && setSyncStatus("error"));
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [uid, auth.status]);
  const [previewMode, changePreviewMode] = useState<PreviewMode>(() => {
    try {
      const mode = sessionStorage.getItem(PREVIEW_KEY);
      return mode === "empty" || mode === "filled" ? mode : "my";
    } catch {
      return "my";
    }
  });
  const [previewData, setPreviewData] = useState<AppData>(() =>
    previewMode === "filled" ? filledDemo() : emptyDemo(),
  );
  const data = previewMode === "my" ? personalData : previewData;
  // Developer-only, tab-local and reversible. Never write this flag or alter saved budgets.
  const [budgetsEnabled, changeBudgetsEnabled] = useState(() => {
    try { return sessionStorage.getItem("givvy_budget_preview") !== "off"; }
    catch { return true; }
  });
  const setBudgetsEnabled = (enabled: boolean) => {
    changeBudgetsEnabled(enabled);
    try {
      if (enabled) sessionStorage.removeItem("givvy_budget_preview");
      else sessionStorage.setItem("givvy_budget_preview", "off");
    } catch { /* Still works for the current session. */ }
  };
  setFormatPreferences(data.settings);
  useEffect(() => { document.documentElement.lang = language; }, [data.settings.language]);
  const latest = useRef(data);
  latest.current = data;
  // The Ideas feed can be previewed before the catalog is big enough.
  const [discoverPreview, changeDiscoverPreview] = useState(() => {
    try { return sessionStorage.getItem(DISCOVER_KEY) === "on"; }
    catch { return false; }
  });
  const discoverEnabled = discoverPreview || discoverySuggestions.length >= DISCOVER_MINIMUM;
  const setDiscoverEnabled = (enabled: boolean) => {
    changeDiscoverPreview(enabled);
    try {
      if (enabled) sessionStorage.setItem(DISCOVER_KEY, "on");
      else sessionStorage.removeItem(DISCOVER_KEY);
    } catch { /* Still works for the current session. */ }
  };
  const [question, setQuestion] = useState<(ConfirmRequest & { resolve: (yes: boolean) => void }) | null>(null);
  const ask = (request: ConfirmRequest) =>
    new Promise<boolean>((resolve) => setQuestion({ ...request, resolve }));
  const setPreviewMode = (mode: PreviewMode) => {
    if (mode === previewMode) return;
    setEditor(null);
    changePreviewMode(mode);
    setPreviewData(mode === "filled" ? filledDemo() : emptyDemo());
    updateUi((prev) => ({ ...prev, filterPerson: "all", recipientPickerEventId: "" }));
    try {
      if (mode === "my") sessionStorage.removeItem(PREVIEW_KEY);
      else sessionStorage.setItem(PREVIEW_KEY, mode);
    } catch { /* Preview still works without session storage. */ }
  };
  const [giftFlow, setGiftFlow] = useState<GiftFlow | null>(null);
  const [giftPreviewId, setGiftPreviewId] = useState<string | null>(null);
  const [giftPreviewContext, setGiftPreviewContext] = useState<PreviewContext|null>(null);
  const [editor, setEditor] = useState<Editor | null>(null),
    [toast, setToast] = useState<{
      message: string;
      tone: "success" | "error" | "info";
      persistent: boolean;
      action?: ToastAction;
    } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = (
    s: string,
    tone: "success" | "error" | "info" = "info",
    options?: { persistent?: boolean; action?: ToastAction },
  ) => {
    // Transient feedback is hands-free; actionable/error notices persist
    // with an explicit dismiss control. Any caller can override the default.
    const persistent = options?.persistent ?? tone === "error";
    clearTimeout(timer.current);
    setToast({ message: s, tone, persistent, action: options?.action });
    // Leave enough time to reach for Undo.
    if (!persistent) timer.current = setTimeout(() => setToast(null), options?.action ? 7000 : 3500);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const commit = (next: AppData, recovery = false) => {
    const ready = ensureBirthdayOccasions(next);
    // Sandbox edits never touch the real browser storage or migration keys.
    if (previewMode !== "my") {
      setPreviewData(ready);
      return true;
    }
    if (uid && accountUid.current === uid) {
      setPersonalData(ready);
      writeCache(uid, ready);
      const base = remote.current;
      remote.current = ready;
      setSyncStatus("saving");
      writeDiff(uid, base, ready)
        .then(() => setSyncStatus("synced"))
        .catch(() => {
          if (remote.current === ready) remote.current = base;
          setSyncStatus("error");
          notify(t("Couldn't save to your account. Changes are kept and will retry.", "Не получилось сохранить в аккаунт. Изменения не потеряны, попробуем ещё раз."), "error");
        });
      return true;
    }
    if (blocked && !recovery) {
      notify(
        t("Storage needs recovery. Your saved data could not be read.", "Не удалось прочитать сохранённые данные, поэтому новые изменения не записаны."),
        "error",
      );
      return false;
    }
    try {
      write(ready);
      setPersonalData(ready);
      setUpgradeNotice(false);
      setBlocked(false);
      setWarning("");
      return true;
    } catch {
      setWarning(
        t("Browser storage is full or blocked. Changes were not saved. Export a backup in Settings.", "Память браузера заполнена или недоступна. Изменения не сохранены. Скачайте копию данных в настройках."),
      );
      notify(t("Couldn’t save your changes", "Не удалось сохранить изменения"), "error");
      return false;
    }
  };
  const openEditor = (e: Editor) => setEditor(e);
  return (
    <Context.Provider
      value={{
        upgradeNotice,
        ui,
        setUi,
        data,
        personalData,
        previewMode,
        setPreviewMode,
        budgetsEnabled,
        setBudgetsEnabled,
        commit,
        syncStatus,
        accountDataUid,
        editor,
        giftPreviewId,
        giftPreviewContext,
        openGiftPreview: (id: string, context?: PreviewContext) => {
          setEditor(null);setGiftPreviewContext(context||null);setGiftPreviewId(id);
        },
        closeGiftPreview: () => {setGiftPreviewId(null);setGiftPreviewContext(null);},
        giftFlow,
        openGiftFlow: (context = {}) => { setEditor(null); setGiftFlow(context); },
        closeGiftFlow: () => setGiftFlow(null),
        discoverEnabled,
        setDiscoverEnabled,
        getData: () => latest.current,
        ask,
        openEditor,
        closeEditor: () => setEditor(null),
        notify,
        warning,
      }}
    >
      {children}
      {question && <ConfirmSheet {...question} onAnswer={(yes) => { setQuestion(null); question.resolve(yes); }}/>}
      {toast && (
        <div key={toast.message + toast.tone + toast.persistent} role={toast.tone === "error" ? "alert" : "status"}
          className={`toast app-toast toast-${toast.tone}`}>
          <span className="app-toast-symbol" aria-hidden="true">
            {toast.tone === "success" ? <CheckCircle2 size={20}/> :
              toast.tone === "error" ? <AlertCircle size={20}/> : <Info size={20}/>}
          </span>
          <span className="app-toast-message">{toast.message}</span>
          {toast.action && (
            <button type="button" className="app-toast-action" data-ph="toast-action"
              onClick={() => { clearTimeout(timer.current); setToast(null); toast.action!.onClick(); }}>
              {toast.action.label}
            </button>
          )}
          {toast.persistent && (
            <button type="button" className="app-toast-dismiss" aria-label={t("Dismiss notification","Закрыть уведомление")}
              onClick={() => { clearTimeout(timer.current); setToast(null); }}>
              ×
            </button>
          )}
        </div>
      )}
    </Context.Provider>
  );
}
export function useApp() {
  const value = useContext(Context);
  if (!value) throw Error("AppProvider missing");
  return value;
}
