// Runs the extractor over the archive zips without storing anything: tsx scripts/survey.ts <zip...>
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { extract } from "../src/lib/ingest/extract";
import { readPptx } from "../src/lib/ingest/pptx";

const seen = new Set<string>();
const count: Record<string, number> = {};
const add = (k: string) => (count[k] = (count[k] ?? 0) + 1);
for (const path of process.argv.slice(2)) {
  const zip = await JSZip.loadAsync(await readFile(path));
  for (const f of Object.values(zip.files)) {
    if (f.dir || !/\.pptx$/i.test(f.name) || f.name.includes("~$")) continue;
    const data = await f.async("nodebuffer");
    const hash = createHash("sha256").update(data).digest("hex");
    if (seen.has(hash)) { add("exact duplicate"); continue; }
    seen.add(hash);
    try {
      const r = extract(await readPptx(data), f.name, f.date.toISOString().slice(0, 10));
      add(r.kind);
      if (r.kind !== "pitch") continue;
      r.flags.forEach((x) => add(`pitch flag: ${x.field}`));
      if (!r.flags.length) add("pitch with no flags");
      if (r.horizonAssumed) add("pitch horizon assumed");
      console.log([f.name.split("/").slice(1).join("/").slice(-46), r.ticker, r.direction, r.pitchedOn, r.dateSource, r.horizonAssumed ? "assumed" : `${r.horizonMinMonths}-${r.horizonMonths}m`, r.presenters.join("; "), "FLAGS " + r.flags.map((x) => x.field).join(",")].join(" | "));
    } catch (e) { add("failed"); console.log("FAILED", f.name, String(e)); }
  }
}
console.log(count);
