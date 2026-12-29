// Read-only integrity check of what is stored: tsx --env-file=.env.local scripts/verify-load.ts
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const p = await db.from("pitches").select("ticker,exchange,direction,pitched_on,horizon_months,horizon_assumed,kind,pitch_presenters(members(full_name)),decks(kind,sha256,storage_path)");
if (p.error) throw p.error;
console.log("pitches", p.data.length, "| without exactly one final deck", p.data.filter((x) => x.decks.filter((d) => d.kind === "final").length !== 1).length,
  "| no presenter", p.data.filter((x) => !x.pitch_presenters.length).length, "| no date", p.data.filter((x) => !x.pitched_on).length,
  "| no exchange", p.data.filter((x) => !x.exchange).length, "| no direction", p.data.filter((x) => !x.direction).length, "| horizon assumed", p.data.filter((x) => x.horizon_assumed).length);
for (const x of p.data.slice(0, 5)) console.log(x.exchange, x.ticker, x.direction, x.pitched_on, x.horizon_months, JSON.stringify(x.pitch_presenters.map((m: any) => m.members.full_name)));
const sample = p.data.flatMap((x) => x.decks).sort((a, b) => a.sha256.localeCompare(b.sha256)).slice(0, 4);
const ok = await Promise.all(sample.map(async (d) => {
  const f = await db.storage.from("decks").download(d.storage_path);
  return !!f.data && createHash("sha256").update(Buffer.from(await f.data.arrayBuffer())).digest("hex") === d.sha256;
}));
console.log("stored files match their fingerprint:", ok);
const pub = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/decks/${sample[0].storage_path}`);
console.log("public link to a deck:", pub.status);
