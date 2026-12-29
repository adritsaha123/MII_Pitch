import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { extract, type Extraction } from "../src/lib/ingest/extract";
import { readPdf } from "../src/lib/ingest/pdf";
import { readPptx } from "../src/lib/ingest/pptx";

export type Item = {
  zip: string; path: string; sha256: string; bytes: number; type: "pptx" | "pdf";
  slides: number; textless: number; modified?: string; extraction: Extraction;
};
// Broker research, filings and course material sit in these folders and are not club work.
const NOT_CLUB = /\/(research|files|company documents|equity research|equity research reports|analyst coverage|notes & research|research materials|old work|ccc)\//i;

export async function scan(zipPath: string) {
  const items: Item[] = [];
  const skipped: string[] = [];
  const zip = await JSZip.loadAsync(await readFile(zipPath));
  for (const f of Object.values(zip.files)) {
    const type = f.name.match(/\.(pptx|pdf)$/i)?.[1].toLowerCase() as Item["type"] | undefined;
    if (f.dir || !type || f.name.includes("~$")) continue;
    if (type === "pdf" && NOT_CLUB.test(f.name)) { skipped.push(`research folder | ${f.name}`); continue; }
    const data = await f.async("nodebuffer");
    try {
      const deck = type === "pdf" ? await readPdf(data) : await readPptx(data);
      if ("landscape" in deck && (!deck.landscape || deck.slides.length < 8)) { skipped.push(`not a slide deck | ${f.name}`); continue; }
      const extraction = extract(deck, f.name, f.date.toISOString().slice(0, 10));
      items.push({
        zip: zipPath, path: f.name, sha256: createHash("sha256").update(data).digest("hex"), bytes: data.length, type,
        slides: deck.slides.length, textless: deck.slides.filter((s) => s.join("").length < 40).length,
        modified: deck.modified, extraction,
      });
    } catch (e) { skipped.push(`unreadable: ${(e as Error).message} | ${f.name}`); }
  }
  return { items, skipped };
}
