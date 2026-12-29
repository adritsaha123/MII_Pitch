// Loads price history for every US stock members can try in the fund: tsx --env-file=.env.local scripts/load-stocks.ts
import { createClient } from "@supabase/supabase-js";
import { loadUniverse } from "../src/lib/prices/universe";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const r = await loadUniverse(db, { id: process.env.ALPACA_API_KEY_ID!, secret: process.env.ALPACA_API_SECRET_KEY! }, (n, all) => { if (n % 500 < 25) console.log(`${n} of ${all}`); });
console.log(`${r.saved} of ${r.listed} stocks saved, through ${r.last}`, r.failed.length ? `failed: ${r.failed.join("; ")}` : "none failed");
