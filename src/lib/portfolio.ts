import { z } from "zod";
import { growth, INDEXES, metrics, mixReturns, moves, running, YEAR, type Book, type Metrics, type Mix, type Position } from "./fund";

/** Works on portfolios people put together: the official one and challenge entries. Nothing here reads the database. */
export type Bought = { id: string; ticker: string; direction: "long" | "short"; weight: number; bought_on: string; sold_on: string | null };
export const LEAST = 60; // Trading days needed before yearly figures mean anything.

/** Turns purchases into fund positions on trading days. Those without a price yet are returned apart. */
export function toPositions(book: Book, rows: Bought[]) {
  const positions: Position[] = [], waiting: string[] = [], last = book.days.length - 1;
  const on = (day: string) => book.days.findIndex((d) => d >= day);
  for (const r of rows) {
    const s = book.series[r.ticker], end = s?.findLastIndex((v) => v !== null) ?? -1, from = on(r.bought_on);
    if (from < 0 || !s || s[from] == null) { if (!r.sold_on) waiting.push(r.id); continue; }
    const sold = r.sold_on ? on(r.sold_on) : -1, to = Math.min(end, sold < 0 ? last : sold);
    // A sale after the newest price hasn't happened yet as far as the prices know.
    const open = sold < 0 && end === last;
    if (to > from || open) positions.push({ id: r.id, ticker: r.ticker, sign: r.direction === "short" ? -1 : 1, from, to, open, weight: r.weight });
  }
  return { positions, waiting };
}
/** One line a stock and direction, without the S&P 500 fund, which holds whatever is left over. */
export function merge(mix: Mix): Mix {
  const out = new Map<string, Mix[number]>();
  for (const m of mix) if (m.ticker !== "SPY" || m.sign < 0) { const k = `${m.ticker} ${m.sign}`, was = out.get(k); out.set(k, { ...m, weight: m.weight + (was?.weight ?? 0) }); }
  return [...out.values()].sort((a, b) => b.weight - a.weight || a.ticker.localeCompare(b.ticker));
}
export const whole = (mix: Mix): Mix => { const rest = 1 - mix.reduce((n, m) => n + m.weight, 0); return rest > 1e-9 ? [...mix, { ticker: "SPY", sign: 1, weight: rest }] : mix; };

const Rows = z.array(z.object({ ticker: z.string().regex(/^[A-Z0-9.\-]{1,12}$/), sign: z.union([z.literal(1), z.literal(-1)]), weight: z.number().min(0.001).max(1) })).max(60);
export function readMix(raw: unknown): { mix: Mix } | { problem: string } {
  const f = Rows.safeParse(raw);
  if (!f.success) return { problem: "Use up to 60 stocks, each from 0.1% to 100%. Remove a stock instead of setting it to zero." };
  if (f.data.some((m) => m.ticker === "SPY" && m.sign > 0)) return { problem: "Whatever you don’t assign already goes into the S&P 500 fund, so SPY can’t be added." };
  if (new Set(f.data.map((m) => `${m.ticker} ${m.sign}`)).size < f.data.length) return { problem: "A stock is listed twice. Keep one line for it." };
  if (f.data.reduce((n, m) => n + m.weight, 0) > 1 + 1e-6) return { problem: "The weights add up to more than 100%." };
  return { mix: f.data };
}
/** Holds a stock's last price after it stops trading, as cash would. */
const kept = (book: Book, mixes: Mix[]): Book => ({ ...book, series: { ...book.series, ...Object.fromEntries(mixes.flat().map(({ ticker: t }) => { const s = book.series[t], end = s.findLastIndex((v) => v !== null); return [t, s.map((v, i) => (i > end ? s[end] : v))]; })) } });

export type Judged = { from: string; to: string; columns: [string, Metrics][] | null; days: [string, number, number, number][]; yours: number[]; short: string | null };
/** The past year of two portfolios, each bought at the start and left alone. A recent listing shortens it for both. */
export function judge(book: Book, now: Mix, yours: Mix, name: string): Judged {
  const last = book.days.length - 1, a = whole(now), b = whole(yours), year = last - YEAR;
  const begins = [...a, ...b].map((m) => ({ t: m.ticker, i: book.series[m.ticker].findIndex((v) => v !== null) })).sort((x, y) => y.i - x.i)[0];
  const from = Math.max(year, begins.i), full = kept(book, [a, b]);
  const cut = (t: string) => moves(book.series[t]).slice(from + 1), [ra, rb] = [mixReturns(full, a, from, last), mixReturns(full, b, from, last)];
  const [la, lb, ls] = [ra, rb, cut("SPY")].map((r) => running([0, ...r]).map((v) => +v.toFixed(5)));
  return {
    from: book.days[from], to: book.days[last], short: from > year ? begins.t : null,
    columns: ra.length < LEAST ? null : [[name, metrics(ra, cut("BIL"), cut("SPY"))], ["Yours", metrics(rb, cut("BIL"), cut("SPY"))], [INDEXES.SPY, metrics(cut("SPY"), cut("BIL"), cut("SPY"))]],
    days: la.map((v, k) => [book.days[from + k], v, ls[k], 0]), yours: lb,
  };
}
/** Returns since an entry was sent in, from the close of the next trading day, so nobody can use a price they already knew. */
export function since(book: Book, day: string, base: Mix, yours: Mix) {
  const from = book.days.findIndex((d) => d > day), last = book.days.length - 1;
  if (from < 0 || from >= last) return null;
  const a = whole(base), b = whole(yours);
  if ([...a, ...b].some((m) => book.series[m.ticker]?.[from] == null)) return null;
  const full = kept(book, [a, b]);
  return { from: book.days[from], base: growth(mixReturns(full, a, from, last)), yours: growth(mixReturns(full, b, from, last)), market: growth(moves(book.series.SPY).slice(from + 1)) };
}
/** What someone changed, in words. */
export function changes(base: Mix, mix: Mix) {
  const k = (m: Mix[number]) => `${m.ticker}${m.sign < 0 ? " (short)" : ""}`, was = new Map(base.map((m) => [k(m), m.weight])), is = new Map(mix.map((m) => [k(m), m.weight]));
  return { added: [...is.keys()].filter((t) => !was.has(t)), dropped: [...was.keys()].filter((t) => !is.has(t)), resized: [...is].filter(([t, w]) => was.has(t) && Math.abs(was.get(t)! - w) > 0.0011).map(([t]) => t) };
}
