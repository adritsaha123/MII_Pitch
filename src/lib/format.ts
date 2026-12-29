export const date = (d: string | null) =>
  d ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(d)) : "Date unknown";
export const horizon = (p: { horizon_months: number; horizon_min_months: number | null; horizon_assumed: boolean }) => {
  const span = (m: number) => (m % 12 ? `${m} months` : `${m / 12} ${m === 12 ? "year" : "years"}`);
  const low = p.horizon_min_months && p.horizon_min_months < p.horizon_months ? `${span(p.horizon_min_months)} to ` : "";
  return low + span(p.horizon_months) + (p.horizon_assumed ? " (assumed)" : "");
};
export const call = (d: string | null) => (d === "long" ? "Long" : d === "short" ? "Short" : "Unknown");
/** U-M's main graduation is in early May, so a class counts as students until then. */
export const student = (year: number | null, now = new Date()) => year !== null && now < new Date(Date.UTC(year, 4, 1));
/** A student's workplace is an internship or job they haven't started, and it says so. */
export const workplace = (p: { workplace: string | null; class_year: number | null }) => p.workplace && (student(p.class_year) ? `Incoming at ${p.workplace}` : p.workplace);
