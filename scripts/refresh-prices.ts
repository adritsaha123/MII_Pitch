// Loads or updates US price history: tsx --env-file=.env.local scripts/refresh-prices.ts
import { createClient } from "@supabase/supabase-js";
import { refreshPrices } from "../src/lib/prices/refresh";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const { loaded, failed } = await refreshPrices(db, { id: process.env.ALPACA_API_KEY_ID!, secret: process.env.ALPACA_API_SECRET_KEY! });
const newest = loaded.map((l) => l.last).sort().at(-1)!;
console.log(`${loaded.length} tickers, ${loaded.reduce((n, l) => n + l.days, 0)} days of prices, newest ${newest}`);
console.log("ended early:", loaded.filter((l) => l.last < newest).map((l) => `${l.ticker} ${l.last}`).join("; ") || "none");
console.log("failed:", failed.map((f) => `${f.ticker}: ${f.reason}`).join("; ") || "none");
// The stocks members can try must end on the same day as the fund.
await import("./load-stocks");
