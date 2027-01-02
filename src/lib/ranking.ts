/** Ranks members by their pitches. Nothing here reads the database, so it can be tested alone. */
export const LEAST_PITCHES = 3;
export type Result = { gain: number; market: number };
/** One pitch on the price book: its stock and the S&P 500, between its own two days. */
export type Leg = { stock: (number | null)[]; market: (number | null)[]; sign: 1 | -1; from: number; to: number };
export type By = "lead" | "gain";

/** Every pitch counts the same, whatever its length. `lead` is how far the average pitch ran ahead of the S&P 500 over its own dates. */
export function score(results: Result[]) {
  const mean = (f: (r: Result) => number) => results.reduce((n, r) => n + f(r), 0) / results.length;
  return { count: results.length, beat: results.filter((r) => r.gain > r.market).length, gain: mean((r) => r.gain), market: mean((r) => r.market), lead: mean((r) => r.gain - r.market) };
}
/** Best first. People level to a tenth of a point share a place, as a team that pitched everything together does. */
export function place<T extends { name: string }>(people: T[], value: (p: T) => number): (T & { place: number })[] {
  const tenth = (p: T) => Math.round(value(p) * 1000), sorted = [...people].sort((a, b) => tenth(b) - tenth(a) || a.name.localeCompare(b.name));
  let at = 0;
  return sorted.map((p, i) => { if (!i || tenth(p) !== tenth(sorted[i - 1])) at = i + 1; return { ...p, place: at }; });
}
/** The last trading day of each month, and the newest day. */
export const monthEnds = (days: string[]) => days.flatMap((d, i) => (i === days.length - 1 || d.slice(0, 7) !== days[i + 1].slice(0, 7) ? [i] : []));

/** A member's average at each mark, over the pitches made by then. A pitch stops moving once it ends, so the last mark is the member's score. */
export function track(legs: Leg[], marks: number[], by: By): { start: number; values: number[] } {
  const start = marks.findIndex((m) => legs.some((l) => l.from <= m));
  if (start < 0) return { start: 0, values: [] };
  return { start, values: marks.slice(start).map((m) => {
    const live = legs.filter((l) => l.from <= m);
    const move = (s: (number | null)[], l: Leg) => { const i = Math.min(m, l.to); return s[i] != null && s[l.from] != null ? s[i]! / s[l.from]! - 1 : 0; };
    return live.reduce((n, l) => n + l.sign * move(l.stock, l) - (by === "lead" ? move(l.market, l) : 0), 0) / live.length;
  }) };
}
