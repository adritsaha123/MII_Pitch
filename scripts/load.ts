// Loads the archives into Supabase. Safe to rerun: files already stored are skipped by content hash.
// tsx --env-file=.env.local scripts/load.ts <zip...>
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import JSZip from "jszip";
import type { Extraction, Flag } from "../src/lib/ingest/extract";
import { group } from "../src/lib/ingest/group";
import { scan, type Item } from "./archive";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const TYPES = { pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
const zips = process.argv.slice(2);

const unique = new Map<string, Item>();
for (const s of await Promise.all(zips.map(scan))) for (const i of s.items) if (!unique.has(i.sha256)) unique.set(i.sha256, i);
const items = [...unique.values()];

const known = await db.from("decks").select("sha256");
if (known.error) throw known.error;
const have = new Set(known.data.map((d) => d.sha256));
const open = new Map<string, Promise<JSZip>>();
const bytes = async (i: Item) => {
  if (!open.has(i.zip)) open.set(i.zip, readFile(i.zip).then((b) => JSZip.loadAsync(b)));
  return (await open.get(i.zip)!).file(i.path)!.async("nodebuffer");
};

type Kind = "final" | "update" | "other";
let done = 0;
async function store(i: Item, kind: Kind, pitchId: string | null, extra: Flag[] = [], drafts: Item[] = []) {
  if (have.has(i.sha256)) return;
  const storage_path = `archive/${i.sha256}.${i.type}`;
  const data = await bytes(i);
  for (let attempt = 1; ; attempt++) {
    const up = await db.storage.from("decks").upload(storage_path, data, { contentType: TYPES[i.type], upsert: true });
    if (!up.error) break;
    if (attempt === 3) throw new Error(`${i.path}: ${up.error.message}`);
  }
  const flags = [...(kind === "final" ? i.extraction.flags : []), ...extra];
  const row = await db.from("decks").insert({
    sha256: i.sha256, storage_path, original_name: i.path, pitch_id: pitchId, kind,
    status: flags.length ? "needs_review" : "parsed",
    extraction: { ...i.extraction, slides: i.slides, textless: i.textless, drafts: drafts.map((d) => ({ path: d.path, sha256: d.sha256 })) },
  }).select("id").single();
  if (row.error) throw row.error;
  if (flags.length) {
    const f = await db.from("review_flags").insert(flags.map((x) => ({ ...x, deck_id: row.data.id })));
    if (f.error) throw f.error;
  }
  if (++done % 20 === 0) console.log(`${done} files stored`);
}

const flagged = (x: Extraction, field: string) => x.flags.some((f) => f.field === field);
const names = new Map<string, Promise<string>>();
function member(full_name: string): Promise<string> {
  const k = full_name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  if (!names.has(k)) names.set(k, (async () => {
    const found = await db.from("members").select("id").eq("name_key", k).maybeSingle();
    if (found.data) return found.data.id as string;
    const made = await db.from("members").insert({ full_name }).select("id").single();
    if (made.error) throw made.error;
    return made.data.id as string;
  })());
  return names.get(k)!;
}

const groups = group(items.filter((i) => i.extraction.kind !== "meeting"));
const jobs: (() => Promise<void>)[] = [];
const orphans: Item[] = [];
for (const g of groups) {
  if (!g.final) { orphans.push(...g.updates, ...g.drafts.sort((a, b) => b.slides - a.slides).slice(0, 1)); continue; }
  const final = g.final;
  jobs.push(async () => {
    const x = final.extraction;
    let id: string;
    const stored = await db.from("decks").select("pitch_id").eq("sha256", final.sha256).maybeSingle();
    if (stored.data?.pitch_id) id = stored.data.pitch_id;
    else {
      const p = await db.from("pitches").insert({
        ticker: x.ticker, exchange: x.exchange, direction: x.direction, kind: x.freshman ? "freshman" : "team",
        pitched_on: x.pitchedOn, date_source: x.dateSource, horizon_min_months: x.horizonMinMonths,
        horizon_months: x.horizonMonths, horizon_assumed: x.horizonAssumed,
      }).select("id").single();
      if (p.error) throw p.error;
      id = p.data.id;
      // Doubtful names stay on the deck for review instead of creating people who may not exist.
      if (x.presenters.length && !flagged(x, "presenters")) {
        const ids = [...new Set(await Promise.all(x.presenters.map(member)))];
        const r = await db.from("pitch_presenters").insert(ids.map((member_id) => ({ pitch_id: id, member_id })));
        if (r.error) throw r.error;
      }
      await store(final, "final", id, g.ambiguous ? [{ field: "version", reason: "More than one draft could be the final deck" }] : [], g.drafts);
    }
    for (const u of g.updates) await store(u, "update", id);
  });
}
for (const o of orphans) jobs.push(() => store(o, "other", null, [{ field: "pitch", reason: "No full pitch deck found for this file" }]));
for (const m of items.filter((i) => i.extraction.kind === "meeting"))
  jobs.push(() => store(m, "other", null, [{ field: "pitch", reason: "Meeting deck that may contain several pitches" }]));

console.log(`${groups.filter((g) => g.final).length} pitches, ${jobs.length} jobs`);
let next = 0;
const errors: string[] = [];
await Promise.all(Array.from({ length: 5 }, async () => {
  while (next < jobs.length) await jobs[next++]().catch((e) => errors.push(e.message ?? String(e)));
}));
console.log(`stored ${done} files, ${errors.length} errors`, errors);
for (const t of ["pitches", "members", "pitch_presenters", "decks", "review_flags"]) {
  const { count, error } = await db.from(t).select("*", { count: "exact", head: true });
  console.log(t, error?.message ?? count);
}
process.exit(errors.length ? 1 : 0);
