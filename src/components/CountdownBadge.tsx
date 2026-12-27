import type { ReactNode } from "react";
import { inDays, parseDate, t, today } from "../utils/format";

/** One short countdown convention for People and upcoming occasions.
 * Visible labels intentionally stay short; the full phrase is the label.
 * `unit` allows future localized abbreviations (e.g. French `j`). */
export function daysUntilDate(date: string): number {
  return Math.max(0, Math.round(
    (parseDate(date).getTime() - parseDate(today()).getTime()) / 86400000,
  ));
}

export function CountdownBadge({
  days, icon, className = "", label, unit = t("d", " дн"),
}: {
  days: number;
  icon?: ReactNode;
  className?: string;
  label?: string;
  unit?: string;
}) {
  const remaining = Math.max(0, days);
  const urgency = remaining === 0 ? "now" : remaining <= 7 ? "soon" : "later";
  return (
    <span className={`countdown-badge countdown-badge--${urgency} ${className}`.trim()}
      aria-label={label ?? inDays(remaining)}
      title={label ?? inDays(remaining)}>
      {icon}
      <span>{remaining}{unit}</span>
    </span>
  );
}
