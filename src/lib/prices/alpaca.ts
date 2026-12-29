import { z } from "zod";

const URL_BARS = "https://data.alpaca.markets/v2/stocks/bars";
const US = new Set(["NYSE", "NASDAQ", "NASDAG", "NSDQ", "AMEX"]);
const SYMBOL = /^[A-Z]{1,5}(\.[A-Z])?$/;
const MAX_PAGES = 200;

/**
 * Bare tickers repeat across countries (AMP is Amplifon in Milan and Ameriprise in New York),
 * so a pitch is only priced here when its exchange is known to be in the US.
 */
export function market(exchange: string | null | undefined): "us" | "foreign" | "unknown" {
  if (!exchange) return "unknown";
  return US.has(exchange.toUpperCase()) ? "us" : "foreign";
}

const Page = z.object({
  bars: z.record(z.string(), z.array(z.object({ t: z.string(), c: z.number().positive() }))),
  next_page_token: z.string().nullable(),
});

export type Close = { ticker: string; day: string; adj_close: number };
export type Keys = { id: string; secret: string };

/**
 * Daily closes adjusted for splits, dividends and spin-offs.
 * `end` must be at least 15 minutes ago: the free plan refuses anything newer.
 * `asOf` resolves a ticker as it was used on that day, following later renames.
 */
export async function dailyCloses(
  q: { symbols: string[]; start: string; end: string; asOf?: string },
  keys: Keys,
  get: typeof fetch = fetch,
): Promise<Close[]> {
  const bad = q.symbols.find((s) => !SYMBOL.test(s));
  if (bad) throw new Error(`Not a US ticker: ${bad}`);
  if (!q.symbols.length) return [];
  const out: Close[] = [];
  let token: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({
      symbols: q.symbols.join(","), timeframe: "1Day", start: q.start, end: q.end,
      adjustment: "all", feed: "sip", limit: "10000",
    });
    if (q.asOf) params.set("asof", q.asOf);
    if (token) params.set("page_token", token);
    const res = await get(`${URL_BARS}?${params}`, {
      headers: { "APCA-API-KEY-ID": keys.id, "APCA-API-SECRET-KEY": keys.secret },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Alpaca returned ${res.status}`);
    const body = Page.parse(await res.json());
    for (const [ticker, bars] of Object.entries(body.bars))
      for (const b of bars) out.push({ ticker, day: b.t.slice(0, 10), adj_close: b.c });
    token = body.next_page_token;
    if (!token) return out;
  }
  throw new Error("Alpaca returned more pages than expected");
}
