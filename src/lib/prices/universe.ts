import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { dailyCloses, type Keys } from "./alpaca";
import { gentle } from "./gentle";

const Assets = z.array(z.object({ symbol: z.string(), name: z.string().nullable(), exchange: z.string(), tradable: z.boolean(), fractionable: z.boolean() }));
const Volumes = z.object({ bars: z.record(z.string(), z.array(z.object({ c: z.number(), v: z.number() }))) });

/** "Apple Inc. Common Stock" becomes "Apple Inc." */
export const shortName = (s: string) =>
  s.replace(/\s+/g, " ").replace(/,?\s*\(?(Class [A-Z] )?(Common (Stock|Shares?)|Ordinary Shares?|American Depositary (Shares?|Receipts?))\b.*$/i, (_, c?: string) => (c ? ` ${c.trim()}` : "")).trim().slice(0, 120) || s.trim().slice(0, 120);

/** Lines closes up with the trading days, from the first day that has one. */
export function pack(rows: { day: string; adj_close: number }[], days: string[]) {
  const by = new Map(rows.map((r) => [r.day, r.adj_close])), from = days.findIndex((d) => by.has(d));
  return from < 0 ? null : { first_day: days[from], closes: days.slice(from).map((d) => by.get(d) ?? null) };
}

/**
 * Undoes `pack`. A quiet stock may not trade every day, so its last price carries to the newest day.
 * A history up to a week behind the fund's is treated the same way, so a stock stays usable while prices load. Older ones return null.
 */
export function unpack(row: { first_day: string; closes: (number | null)[] }, days: string[]) {
  const from = days.indexOf(row.first_day);
  const behind = days.length - from - row.closes.length;
  if (from < 0 || behind < 0 || behind > 5) return null;
  const out: (number | null)[] = [...Array(from).fill(null), ...row.closes, ...Array(behind).fill(null)], end = out.findLastIndex((v) => v !== null);
  return out.length - end > 21 ? out : out.map((v, i) => (i > end ? out[end] : v));
}

/** Loads every US stock and fund that Alpaca sells in fractions, which leaves out over-the-counter and barely traded names. */
export async function loadUniverse(db: SupabaseClient, keys: Keys, report: (done: number, all: number) => void = () => {}) {
  const headers = { "APCA-API-KEY-ID": keys.id, "APCA-API-SECRET-KEY": keys.secret };
  // The free plan allows 200 requests a minute.
  let slot = Date.now();
  const get: typeof fetch = async (url, init) => {
    for (let attempt = 1; ; attempt++) {
      const wait = (slot = Math.max(slot + 320, Date.now())) - Date.now();
      await new Promise((r) => setTimeout(r, wait));
      try {
        const res = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(30_000) });
        if ((res.status !== 429 && res.status < 500) || attempt > 5) return res;
      } catch (e) { if (attempt > 5) throw e; }
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  };
  // Days come from the fund's own prices, so both always end on the same one.
  const days: string[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await db.from("prices").select("day").eq("ticker", "SPY").order("day").range(i, i + 999);
    if (error) throw new Error(error.message);
    days.push(...data.map((r) => r.day as string));
    if (data.length < 1000) break;
  }
  if (!days.length) throw new Error("Load the fund's prices first");
  const list = await get("https://paper-api.alpaca.markets/v2/assets?status=active&asset_class=us_equity");
  if (!list.ok) throw new Error(`Alpaca returned ${list.status}`);
  const names = new Map(Assets.parse(await list.json()).filter((a) => a.tradable && a.fractionable && a.exchange !== "OTC" && a.name && /^[A-Z]{1,5}(\.[A-Z])?$/.test(a.symbol)).map((a) => [a.symbol, shortName(a.name!)]));
  const last = days.at(-1)!, symbols = [...names.keys()].sort(), end = `${last}T23:59:59Z`, failed: string[] = [];
  const jobs = Array.from({ length: Math.ceil(symbols.length / 25) }, (_, i) => symbols.slice(i * 25, i * 25 + 25));
  const save = gentle();
  let done = 0, saved = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let group = jobs.pop(); group; group = jobs.pop()) {
      try {
        const lately = await get(`https://data.alpaca.markets/v2/stocks/bars?${new URLSearchParams({ symbols: group.join(","), timeframe: "1Day", start: days.at(-10)!, end, feed: "sip", limit: "10000" })}`);
        if (!lately.ok) throw new Error(`Alpaca returned ${lately.status}`);
        const volume = Volumes.parse(await lately.json()).bars;
        const by = Map.groupBy(await dailyCloses({ symbols: group, start: days[0], end }, keys, get), (r) => r.ticker);
        const rows = group.flatMap((ticker) => {
          const p = pack(by.get(ticker) ?? [], days), v = volume[ticker] ?? [];
          return p ? [{ ticker, name: names.get(ticker)!, ...p, traded: v.reduce((n, b) => n + b.c * b.v, 0) / Math.max(1, v.length) }] : [];
        });
        if (rows.length) { const { error } = await save(() => db.from("stock_history").upsert(rows)); if (error) throw new Error(error.message); }
        saved += rows.length;
      } catch (e) { failed.push(`${group[0]} to ${group.at(-1)}: ${(e as Error).message}`); }
      report((done += group.length), symbols.length);
    }
  }));
  // A stock that has left the list would stop updating, so it goes. Pitched ones keep their own prices.
  const gone: string[] = [];
  if (!failed.length && names.size > 1000) {
    for (let from = ""; ; ) {
      const { data, error } = await db.from("stock_history").select("ticker").gt("ticker", from).order("ticker").limit(1000);
      if (error) throw new Error(error.message);
      gone.push(...data.map((r) => r.ticker as string).filter((t) => !names.has(t)));
      if (data.length < 1000) break;
      from = data.at(-1)!.ticker;
    }
    for (let i = 0; i < gone.length; i += 100) { const { error } = await db.from("stock_history").delete().in("ticker", gone.slice(i, i + 100)); if (error) throw new Error(error.message); }
  }
  return { saved, listed: symbols.length, last, failed, gone: gone.length };
}
