import type { ReactNode } from "react";
import { Lightbulb, X } from "lucide-react";
import { useApp } from "../state/AppState";
import { t } from "../utils/format";

/** Given to people who have just started; each one disappears after "got it". */
export const firstVisitHints = ["event", "person", "calendar"];
/** One sentence on the first visit to a screen, instead of a guided tour. */
export function Hint({ id, children }: { id: string; children: ReactNode }) {
  const { data, commit } = useApp();
  if (!data.settings.hintsLeft?.includes(id)) return null;
  return <div className="visit-hint" role="note">
    <Lightbulb size={18} aria-hidden="true"/>
    <p>{children}</p>
    <button type="button" aria-label={t("Hide the hint", "Скрыть подсказку")} onClick={() =>
      commit({ ...data, settings: { ...data.settings, hintsLeft: data.settings.hintsLeft!.filter((item) => item !== id) } })}>
      <X size={17} aria-hidden="true"/>
    </button>
  </div>;
}
