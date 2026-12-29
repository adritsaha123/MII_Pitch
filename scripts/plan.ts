// Dry run, uploads nothing: tsx scripts/plan.ts <out.json> <zip...>
import { writeFile } from "node:fs/promises";
import { group } from "../src/lib/ingest/group";
import { scan, type Item } from "./archive";

const [out, ...zips] = process.argv.slice(2);
const scans = await Promise.all(zips.map(scan));
const unique = new Map<string, Item>();
for (const i of scans.flatMap((s) => s.items)) if (!unique.has(i.sha256)) unique.set(i.sha256, i);
const items = [...unique.values()];
const groups = group(items.filter((i) => i.extraction.kind !== "meeting"));
await writeFile(out, JSON.stringify({ items, skipped: scans.flatMap((s) => s.skipped), groups }));
const mb = (l: Item[]) => Math.round(l.reduce((n, i) => n + i.bytes, 0) / 1e6);
const pitches = groups.filter((g) => g.final);
const finals = pitches.map((g) => g.final!);
console.log({ unique: items.length, allMB: mb(items), pitches: pitches.length, finalsMB: mb(finals), updatesMB: mb(groups.flatMap((g) => g.updates)), draftsMB: mb(groups.flatMap((g) => g.drafts)), over50MB: items.filter((i) => i.bytes > 50 * 1024 * 1024).length, ambiguous: pitches.filter((g) => g.ambiguous).map((g) => g.key) });
for (const g of pitches) { const x = g.final!.extraction; console.log([g.key.slice(0, 48), g.final!.path.split("/").pop()!.slice(0, 40), x.exchange ?? "?", x.ticker ?? "?", x.direction ?? "?", x.pitchedOn ?? "?", x.presenters.length + "p", `d${g.drafts.length} u${g.updates.length}`, `blank${g.final!.textless}/${g.final!.slides}`, x.flags.map((f) => f.field).join(",")].join(" | ")); }
console.log("NO FINAL", groups.filter((g) => !g.final).map((g) => `${g.key} (${g.drafts.length}d ${g.updates.length}u)`));
console.log("SKIPPED", scans.flatMap((s) => s.skipped).join("\n"));
