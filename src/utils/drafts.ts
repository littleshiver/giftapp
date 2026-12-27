/** Unsaved form input, kept for this browser tab only and never synced. */
export interface FormDraft {
  fields: Record<string, string>;
  personId: string;
  eventId: string;
  recipients: string[];
  budgets: Record<string, string>;
  photo: string;
}
const KEY = "givvy_drafts_v1";
const read = (): Record<string, FormDraft> => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "{}") as Record<string, FormDraft>;
  } catch {
    return {};
  }
};
export const loadDraft = (id: string): FormDraft | null => read()[id] ?? null;
/** False when the browser refuses (private mode, or a photo that is too big). */
export function saveDraft(id: string, draft: FormDraft): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: draft }));
    return true;
  } catch {
    return false;
  }
}
export function clearDraft(id: string) {
  try {
    const { [id]: _removed, ...rest } = read();
    sessionStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    /* Nothing was stored. */
  }
}
