import "server-only";
import { loadClub, priceBook } from "./club";
import { fill, simulate, type Book, type Mix } from "./fund";
import { merge, toPositions, type Bought } from "./portfolio";
import { unpack } from "./prices/universe";
import { serviceClient } from "./supabase/server";

/** The fund's prices plus any other stocks asked for. Like the fund's, they never leave the server. */
export async function withStocks(book: Book, tickers: string[]): Promise<Book> {
  // A pitched stock that stopped trading may have passed its ticker to another company.
  const need = [...new Set(tickers)].filter((t) => !Object.hasOwn(book.series, t) || book.series[t].at(-1) == null);
  if (!need.length) return book;
  const { data, error } = await serviceClient().from("stock_history").select("ticker, first_day, closes").in("ticker", need);
  if (error) throw new Error("Prices could not be loaded");
  const more = data.flatMap((r) => { const s = unpack(r, book.days); return s ? [[r.ticker as string, fill(s)] as const] : []; });
  return { days: book.days, series: { ...book.series, ...Object.fromEntries(more) } };
}
export type Official = Bought & { note: string | null };
/** What VP Investments has bought and sold, run as one portfolio. */
export async function loadOfficial() {
  const [base, { data, error }] = await Promise.all([priceBook(), serviceClient().from("official_positions").select("id, ticker, direction, weight, bought_on, sold_on, note").order("bought_on", { ascending: false }).order("ticker")]);
  if (error) throw new Error("The official portfolio could not be loaded");
  const rows = data.map((r) => ({ ...r, weight: Number(r.weight) })) as Official[];
  const book = await withStocks(base, rows.map((r) => r.ticker)), { positions, waiting } = toPositions(book, rows), run = simulate(book, positions);
  const mix: Mix = [...run.held.map(({ position: p, weight }) => ({ ticker: p.ticker, sign: p.sign, weight })), ...(run.spare > 1e-9 ? [{ ticker: "SPY", sign: 1 as const, weight: run.spare }] : [])];
  return { rows, book, positions, waiting, run, mix };
}
/** Where the challenge starts: the official portfolio, or the fund of every pitch until something official is held. */
export async function startingMix() {
  const official = await loadOfficial();
  if (official.run.held.length) return { book: official.book, mix: merge(official.mix), official: true };
  const club = await loadClub();
  return { book: club.book, mix: merge(club.mix), official: false };
}
