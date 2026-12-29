import { date } from "./format";

export type Performance = {
  pitch_id: string; target_day: string | null; entry_day: string | null; exit_day: string | null;
  pitch_return: number | null; sp500_return: number | null; status: "complete" | "open" | "stopped" | "no_price";
};
export const FIELDS = "pitch_id, target_day, entry_day, exit_day, pitch_return, sp500_return, status";

export const percent = (n: number | null | undefined) =>
  n == null ? "" : `${Math.round(n * 1000) < 0 ? "−" : "+"}${Math.abs(n * 100).toFixed(1)}%`;
/** A plain share or size, without a sign. */
export const share = (n: number) => `${(n * 100).toFixed(1)}%`;
export const measured = (p?: Performance): p is Performance & { pitch_return: number; sp500_return: number } =>
  p?.pitch_return != null && p.sp500_return != null;
const TAGS = { complete: "", open: "so far", stopped: "stopped trading", no_price: "" };
export const shortResult = (p?: Performance) =>
  measured(p) ? [percent(p.pitch_return), TAGS[p.status]].filter(Boolean).join(" ") : "Not measured";

/** Why a pitch has no return, in the order an admin would fix it. */
export function missing(p: { pitched_on: string | null; exchange: string | null; direction: string | null; ticker: string | null }) {
  const gaps = [!p.ticker && "ticker", !p.exchange && "exchange", !p.pitched_on && "pitch date", !p.direction && "long or short call"].filter(Boolean);
  return gaps.length ? `Not measured. Missing: ${gaps.join(", ")}.` : "Not measured. No price history has been loaded for this stock.";
}

export function sentence(p: Performance, direction: string | null) {
  if (!measured(p)) return "";
  const when = { complete: "over its horizon", open: "so far", stopped: "by the stock’s last trading day", no_price: "" }[p.status];
  const tail = p.status === "open" ? ` The horizon ends ${date(p.target_day)}.` : p.status === "stopped" ? " The stock stopped trading before the horizon ended." : "";
  return `${direction === "short" ? "The short" : "The pitch"} returned ${percent(p.pitch_return)} ${when}, against ${percent(p.sp500_return)} for the S&P 500.${tail}`;
}

/** Closed pitches count toward a track record: the horizon ended, or the stock stopped trading. */
export function record(all: Performance[]) {
  const done = all.filter((p) => p.status !== "open").filter(measured);
  if (!done.length) return null;
  const mean = (f: (p: (typeof done)[number]) => number) => done.reduce((n, p) => n + f(p), 0) / done.length;
  return { count: done.length, beat: done.filter((p) => p.pitch_return > p.sp500_return).length, average: mean((p) => p.pitch_return), sp500: mean((p) => p.sp500_return) };
}
