/** Works out the club fund from pitches and daily prices. Nothing here reads the database, so it can be tested alone. */
export type Book = { days: string[]; series: Record<string, (number | null)[]> };
export type Position = { id: string; ticker: string; sign: 1 | -1; from: number; to: number; open: boolean; weight?: number };
export const INDEXES = { SPY: "S&P 500", QQQ: "Nasdaq-100", IWM: "Russell 2000" } as const;
export type Index = keyof typeof INDEXES;
/** What a pitch is bought at, about what the club's own meeting slides show per position. The rest sits in the S&P 500, as the club's did. */
export const STAKE = 0.05;
export const YEAR = 252;

/** Carries the last price across gaps, but never past a stock's final day of trading. */
export function fill(series: (number | null)[]) {
  const out = [...series], end = series.findLastIndex((v) => v !== null);
  let seen = -1;
  for (let i = 0; i <= end; i++) {
    if (series[i] === null) { if (seen >= 0) out[i] = out[i - 1]; continue; }
    // After a month without trading, a ticker belongs to a new listing, so the old one is dropped.
    if (seen >= 0 && i - seen > 21) out.fill(null, 0, i);
    seen = i;
  }
  return out;
}
/** Each day's return from the close before. Days without a price earn nothing. */
export function moves(series: (number | null)[]) {
  return series.map((v, i) => (i && v !== null && series[i - 1] !== null ? v / series[i - 1]! - 1 : 0));
}
/** The share of the fund a pitch is bought at. A listed weight belongs to the stock, so pitches of it held together split it. */
export function stake(p: Position, all: Position[]) {
  if (p.weight === undefined) return STAKE;
  return p.weight / all.filter((o) => o.ticker === p.ticker && o.from < p.to && p.from < o.to || o === p).length;
}
export type Holding = { position: Position; weight: number };
export type Run = { start: number; returns: number[]; count: number[]; held: Holding[]; spare: number };

/**
 * Runs the fund from the first pitch to the newest price. Each pitch is bought at the close on its day with money from the S&P 500
 * holding, then left alone, so its weight follows its price. When it is sold, the money goes back. If the S&P 500 holding is too
 * small to pay for a pitch, everything else is trimmed by the same share. A short that loses its whole stake is closed.
 */
export function simulate(book: Book, positions: Position[]): Run {
  const last = book.days.length - 1, start = positions.length ? Math.min(...positions.map((p) => p.from)) : last;
  const returns: number[] = [], count: number[] = [], spy = moves(book.series.SPY);
  let spare = 1, total = 1, held: { position: Position; paid: number; now: number }[] = [];
  const worth = (h: (typeof held)[number], i: number) => {
    const p = book.series[h.position.ticker], change = p[Math.min(i, h.position.to)]! / p[h.position.from]! - 1;
    return Math.max(0, h.paid * (1 + h.position.sign * change));
  };
  for (let i = start; i <= last; i++) {
    count.push(held.length);
    if (i > start) spare *= 1 + spy[i];
    for (const h of held) h.now = worth(h, i);
    const value = spare + held.reduce((n, h) => n + h.now, 0);
    returns.push(i > start ? value / total - 1 : 0);
    total = value;
    held = held.filter((h) => { const out = h.now === 0 || (!h.position.open && h.position.to <= i); if (out) spare += h.now; return !out; });
    for (const p of positions) if (p.from === i && (p.open || p.to > i)) {
      const cost = Math.min(1, stake(p, positions)) * total;
      if (cost > spare) {
        const others = total - spare, keep = (others - (cost - spare)) / others;
        for (const h of held) { h.paid *= keep; h.now *= keep; }
        spare = 0;
      } else spare -= cost;
      held.push({ position: p, paid: cost, now: cost });
    }
  }
  return { start, returns, count, held: held.map((h) => ({ position: h.position, weight: h.now / total })), spare: spare / total };
}
export const growth = (r: number[]) => r.reduce((n, x) => n * (1 + x), 1) - 1;
export function running(r: number[]) { let n = 1; return r.map((x) => (n *= 1 + x) - 1); }

export type Metrics = { total: number; annual: number; volatility: number; sharpe: number; beta: number; alpha: number; drawdown: number };
/** Yearly figures from daily returns. `safe` is the Treasury-bill return and `market` the S&P 500's, day by day. */
export function metrics(r: number[], safe: number[], market: number[]): Metrics {
  const n = r.length, mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / n;
  const spread = (x: number[], y: number[]) => { const [a, b] = [mean(x), mean(y)]; return x.reduce((t, v, i) => t + (v - a) * (y[i] - b), 0) / (n - 1); };
  const over = r.map((x, i) => x - safe[i]), base = market.map((x, i) => x - safe[i]);
  const beta = spread(over, base) / spread(base, base), total = growth(r);
  let peak = 1, value = 1, drawdown = 0;
  for (const x of r) { value *= 1 + x; peak = Math.max(peak, value); drawdown = Math.min(drawdown, value / peak - 1); }
  return {
    total, annual: (1 + total) ** (YEAR / n) - 1, volatility: Math.sqrt(spread(r, r) * YEAR),
    sharpe: (mean(over) / Math.sqrt(spread(over, over))) * Math.sqrt(YEAR), beta, alpha: (mean(over) - beta * mean(base)) * YEAR, drawdown,
  };
}
/** The return between two closes, by position in the book. */
export const between = (series: (number | null)[], from: number, to: number) =>
  series[from] != null && series[to] != null ? series[to]! / series[from]! - 1 : null;

export type Mix = { ticker: string; sign: 1 | -1; weight: number }[];
/** Adds one stock and shrinks everything else to make room. */
export const mixWith = (mix: Mix, added: Mix[number]): Mix => [...mix.map((m) => ({ ...m, weight: m.weight * (1 - added.weight) })), added];
/** Daily returns of a mix bought at one close and left alone until a later one. */
export function mixReturns(book: Book, mix: Mix, from: number, to: number) {
  const value = (i: number) => mix.reduce((n, m) => { const p = book.series[m.ticker]; return n + m.weight * Math.max(0, 1 + m.sign * (p[i]! / p[from]! - 1)); }, 0);
  const values = Array.from({ length: to - from + 1 }, (_, k) => value(from + k));
  return values.slice(1).map((v, i) => v / values[i] - 1);
}
/** The fund with part of it moved into one stock at a close. If the stock stops trading, its money rejoins the fund. */
export function addTo(fund: number[], stock: (number | null)[], from: number, end: number, sign: 1 | -1, size: number) {
  let rest = 1 - size, extra = size, before = 1;
  return fund.map((r, k) => {
    const i = from + 1 + k;
    rest *= 1 + r;
    if (i <= end && extra > 0) extra = Math.max(0, size * (1 + sign * (stock[i]! / stock[from]! - 1)));
    const now = rest + extra, day = now / before - 1;
    before = now;
    if (i === end) { rest += extra; extra = 0; }
    return day;
  });
}
/** The fund's running line, moved by the gap between two sets of daily returns that begin the day after its first point. */
export function redraw(fund: number[], before: number[], after: number[]) {
  const a = running(before), b = running(after);
  return fund.map((v, i) => (i ? ((1 + v) * (1 + b[i - 1])) / (1 + a[i - 1]) - 1 : v));
}
export type Slice = { name: string; long: number; short: number; parts?: [string, number][] };
/** Industries for a ring: the largest few, then everything else as one slice that lists its parts. */
export function slices(mix: Mix, sector: (ticker: string) => string, keep = 4): Slice[] {
  const all = new Map<string, Slice>();
  for (const m of mix) {
    const name = m.ticker === "SPY" ? "S&P 500 fund" : sector(m.ticker), s = all.get(name) ?? { name, long: 0, short: 0 };
    s[m.sign < 0 ? "short" : "long"] += m.weight;
    all.set(name, s);
  }
  const size = (s: Slice) => s.long + s.short, sorted = [...all.values()].filter((s) => size(s) > 1e-6).sort((a, b) => size(b) - size(a));
  if (sorted.length <= keep + 1) return sorted;
  const rest = sorted.slice(keep);
  return [...sorted.slice(0, keep), { name: "Everything else", long: rest.reduce((n, s) => n + s.long, 0), short: rest.reduce((n, s) => n + s.short, 0), parts: rest.map((s) => [s.name, size(s)]) }];
}
/** Weight by industry, largest first. Shorts are counted apart because they pull the other way. */
export function byIndustry(mix: Mix, sector: (ticker: string) => string) {
  const out = new Map<string, number>();
  for (const m of mix) { const k = (m.ticker === "SPY" ? "S&P 500 fund" : sector(m.ticker)) + (m.sign < 0 ? ", short" : ""); out.set(k, (out.get(k) ?? 0) + m.weight); }
  return [...out].filter(([, w]) => w > 1e-6).sort((a, b) => b[1] - a[1]);
}
