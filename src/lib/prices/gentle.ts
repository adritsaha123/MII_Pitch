import type { Close } from "./alpaca";

/** Runs saves one at a time and rests twice as long as each one took, so the site stays quick while prices load. */
export function gentle(rest = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))) {
  let line: Promise<unknown> = Promise.resolve();
  return <T>(save: () => PromiseLike<T>): Promise<T> => {
    const turn = line.then(async () => {
      const from = Date.now();
      try { return await save(); } finally { await rest(Math.min(10_000, 2 * (Date.now() - from))); }
    });
    line = turn.catch(() => {});
    return turn;
  };
}

/** The closes that are new or different from what is saved. A dividend or split changes a stock's whole history, but most days only add one. */
export function changed(rows: Close[], saved: { days: string[] | null; series: Record<string, (number | null)[]> | null }): Close[] {
  const at = new Map((saved.days ?? []).map((d, i) => [d, i]));
  return rows.filter((r) => { const i = at.get(r.day); return i === undefined || saved.series?.[r.ticker]?.[i] !== r.adj_close; });
}
