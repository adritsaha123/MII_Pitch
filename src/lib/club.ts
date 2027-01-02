import "server-only";
import { unstable_cache } from "next/cache";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import { FIELDS, type Performance } from "./performance";
import { fill, INDEXES, simulate, type Book, type Holding, type Index, type Mix, type Position, type Run } from "./fund";
import { unpack } from "./prices/universe";
import { serviceClient } from "./supabase/server";

// Raw prices are closed to members in the database. Pages call this after checking who is asking, and show only results.
/** The ticker belonged to another company, or a spin-off broke the price series, before these days. */
const BEGINS: Record<string, string> = { HRI: "2016-07-01", LION: "2024-05-15" };
/** Reading every price takes the database over two seconds, so all servers share one packed copy. Once it is ten minutes old, the next visitor still gets it at once while a new one loads. */
const packed = unstable_cache(async () => {
  const { data, error } = await serviceClient().rpc("price_book");
  if (error || !data?.days?.length) throw new Error("Prices could not be loaded");
  const { days, series } = data as Book;
  return brotliCompressSync(JSON.stringify({ days, series: Object.fromEntries(Object.entries(series).map(([t, s]) => [t, s.map((v) => (v === null ? null : +v.toPrecision(7)))])) }), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).toString("base64");
}, ["price-book"], { revalidate: 600 });
let kept: { at: number; book: Promise<Book> } | null = null;
/** Prices change once a day at most, so each server keeps them for ten minutes. */
export function priceBook(): Promise<Book> {
  if (kept && Date.now() - kept.at < 600_000) return kept.book;
  const book = (async () => {
    const { days, series } = JSON.parse(brotliDecompressSync(Buffer.from(await packed(), "base64")).toString()) as Book;
    return { days, series: Object.fromEntries(Object.entries(series).map(([t, s]) => [t, fill(BEGINS[t] ? s.map((v, i) => (days[i] < BEGINS[t] ? null : v)) : s)])) };
  })();
  kept = { at: Date.now(), book };
  book.catch(() => { kept = null; });
  return book;
}

type Row = { id: string; company: string | null; ticker: string | null; direction: string | null; kind: string };
export type Club = { book: Book; run: Run; positions: Position[]; mix: Mix; now: Holding[]; sectors: Map<string, string>; /** Company by pitch. */ names: Map<string, string>; at: (day: string | null) => number };

/** The fund as members see it. Sell or hold at the horizon, all pitches or the team's. */
export async function loadClub({ hold = false, team = false } = {}): Promise<Club> {
  const db = serviceClient();
  const [book, pitches, perf, list, sectors] = await Promise.all([
    priceBook(), db.from("pitches").select("id, company, ticker, direction, kind"), db.from("pitch_performance").select(FIELDS),
    db.from("holdings_lists").select("holdings(ticker, held, weight)").order("created_at", { ascending: false }).order("id").limit(1).maybeSingle(),
    db.from("stock_sectors").select("ticker, sector"),
  ]);
  if (pitches.error || perf.error || list.error || sectors.error) throw new Error("The fund could not be loaded");
  const where = new Map(book.days.map((d, i) => [d, i])), last = book.days.length - 1;
  const rows = new Map((pitches.data as Row[]).map((p) => [p.id, p]));
  const listed = new Map((list.data?.holdings ?? []).map((h) => [h.ticker as string, h as { held: boolean; weight: number | null }]));
  const positions = (perf.data as Performance[]).flatMap((f): Position[] => {
    const p = rows.get(f.pitch_id), from = where.get(f.entry_day ?? ""), out = where.get(f.exit_day ?? "");
    if (f.pitch_return == null || !p?.ticker || !book.series[p.ticker] || from === undefined || out === undefined) return [];
    const rule = listed.get(p.ticker);
    if (rule?.held === false || (team && p.kind !== "team")) return [];
    const end = book.series[p.ticker].findLastIndex((v) => v !== null);
    const open = hold ? end === last : f.status === "open";
    return [{ id: p.id, ticker: p.ticker, sign: p.direction === "short" ? -1 : 1, from, to: hold ? end : out, open, weight: rule?.weight == null ? undefined : Number(rule.weight) }];
  });
  const run = simulate(book, positions), { held, spare } = run;
  return {
    book, positions, run, at: (day) => where.get(day ?? "") ?? -1,
    now: held,
    mix: [...held.map(({ position: p, weight }) => ({ ticker: p.ticker, sign: p.sign, weight })), ...(spare > 1e-9 ? [{ ticker: "SPY", sign: 1 as const, weight: spare }] : [])],
    sectors: new Map(sectors.data.map((s) => [s.ticker, s.sector])),
    names: new Map([...rows.values()].map((p) => [p.id, p.company ?? p.ticker ?? ""])),
  };
}
export async function loadSectors() {
  const { data, error } = await serviceClient().from("stock_sectors").select("ticker, sector");
  if (error) throw new Error("Industries could not be loaded");
  return new Map(data.map((s) => [s.ticker as string, s.sector as string]));
}
/** Fund return between two days, matching a pitch's own dates. */
export function fundBetween({ run }: Club, from: number, to: number) {
  let n = 1;
  for (let i = Math.max(from + 1, run.start); i <= to; i++) n *= 1 + run.returns[i - run.start];
  return n - 1;
}
export const indexes = Object.keys(INDEXES) as Index[];

/** Stocks and funds whose ticker or name matches. Only names leave the server, never prices. */
export async function searchStocks(text: string): Promise<{ ticker: string; name: string }[]> {
  // Phones type a curly apostrophe; the names use a straight one.
  const { data, error } = await serviceClient().rpc("search_stocks", { q: text.replace(/[\u2018\u2019]/g, "'") });
  if (error) throw new Error("Stocks could not be searched");
  return data;
}
/** One stock by ticker, pitched or not. `series` is null while its prices are being updated. */
export async function findStock(book: Book, text: string) {
  const ticker = text.trim().toUpperCase();
  if (!/^[A-Z0-9.\-]{1,12}$/.test(ticker)) return null;
  const db = serviceClient();
  const [row, pitch] = await Promise.all([
    db.from("stock_history").select("name, first_day, closes").eq("ticker", ticker).maybeSingle(),
    db.from("pitches").select("company").eq("ticker", ticker).not("company", "is", null).limit(1).maybeSingle(),
  ]);
  if (row.error || pitch.error) throw new Error("The stock could not be loaded");
  const own = Object.hasOwn(book.series, ticker) ? book.series[ticker] : null;
  // A pitched stock keeps the fund's own prices, unless it stopped trading and another company now has the ticker.
  if (own?.some((v) => v !== null) && (!row.data || own.at(-1) !== null)) return { ticker, name: (row.data?.name ?? pitch.data?.company ?? "") as string, series: own, through: null };
  if (!row.data) return null;
  const series = unpack(row.data, book.days);
  const last = book.days.indexOf(row.data.first_day) + row.data.closes.length - 1;
  return { ticker, name: row.data.name as string, series: series && fill(series), through: last < book.days.length - 1 ? book.days[last] : null };
}
