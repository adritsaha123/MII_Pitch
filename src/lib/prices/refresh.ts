import type { SupabaseClient } from "@supabase/supabase-js";
import { dailyCloses, market, type Close, type Keys } from "./alpaca";
import { changed, gentle } from "./gentle";

/** Funds that track the S&P 500, Nasdaq-100, Russell 2000 and short Treasury bills (the risk-free rate). */
const BENCHMARKS = ["SPY", "QQQ", "IWM", "BIL"];
/** Alpaca's history begins here. Loading all of it lets members test a stock from any date. */
const EPOCH = "2016-01-04";

/**
 * Loads adjusted closes for every pitched US stock up to yesterday, plus the benchmark funds.
 * A later split or dividend changes every earlier adjusted close, so each series is checked whole, and only closes that changed are written.
 */
export async function refreshPrices(db: SupabaseClient, keys: Keys, now = Date.now()) {
  const { data, error } = await db.from("pitches").select("ticker, exchange, pitched_on").not("ticker", "is", null).not("pitched_on", "is", null);
  if (error) throw error;
  const start = new Map<string, string>();
  for (const p of data) if (market(p.exchange) === "us") {
    const seen = start.get(p.ticker);
    if (!seen || p.pitched_on < seen) start.set(p.ticker, p.pitched_on);
  }
  if (!start.size) return { loaded: [], failed: [] };
  for (const fund of BENCHMARKS) start.set(fund, EPOCH);

  // The free plan refuses the latest 15 minutes, and today's New York bar isn't final yet.
  const end = new Date(now - 20 * 60_000).toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
  const jobs = [...start];
  const loaded: { ticker: string; days: number; last: string }[] = [];
  const failed: { ticker: string; reason: string }[] = [];
  const turn = gentle();
  // Without the saved prices every close would be written again, so a busy database gets a few more chances to answer.
  let saved = await db.rpc("price_book");
  for (let attempt = 1; saved.error && attempt < 4; attempt++) { await new Promise((r) => setTimeout(r, 10_000 * attempt)); saved = await db.rpc("price_book"); }
  if (saved.error) throw new Error(`Saved prices could not be read: ${saved.error.message}`);
  const save = async (all: Close[]) => {
    const rows = changed(all, saved.data);
    for (let i = 0; i < rows.length; i += 1000) {
      const r = await turn(() => db.from("prices").upsert(rows.slice(i, i + 1000).map((x) => ({ ...x, source: "alpaca" })), { onConflict: "ticker,day" }));
      if (r.error) throw new Error(r.error.message);
    }
  };
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) {
      const [ticker, pitched] = job;
      // Tickers get reused, so the pitch date decides which company is meant.
      const asOf = pitched < EPOCH ? EPOCH : pitched;
      for (let attempt = 1; ; attempt++) try {
        const rows = (await dailyCloses({ symbols: [ticker], start: EPOCH, end, asOf: BENCHMARKS.includes(ticker) ? undefined : asOf }, keys)).filter((r) => r.day < today);
        if (!rows.length) throw new Error("no prices found");
        await save(rows);
        loaded.push({ ticker, days: rows.length, last: rows.at(-1)!.day });
        break;
      } catch (e) {
        if (attempt < 3) { await new Promise((r) => setTimeout(r, 1000 * attempt)); continue; }
        failed.push({ ticker, reason: (e as Error).message });
        break;
      }
    }
  }));
  return { loaded, failed };
}
