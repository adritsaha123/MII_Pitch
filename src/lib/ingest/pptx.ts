import JSZip from "jszip";

const MAX_ENTRIES = 5000;
const MAX_XML_BYTES = 40 * 1024 * 1024;

export class DeckError extends Error {}

export type Deck = { slides: string[][]; created?: string; modified?: string };

/** Inflate one entry, stopping as soon as the shared budget is spent (declared sizes can lie). */
function read(file: JSZip.JSZipObject, budget: { left: number }): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const stream = file.nodeStream("nodebuffer") as NodeJS.ReadableStream;
    stream.on("data", (c: Buffer) => {
      budget.left -= c.length;
      if (budget.left < 0) {
        stream.pause();
        reject(new DeckError("Deck expands to more text than allowed"));
      } else chunks.push(c);
    });
    stream.on("error", () => reject(new DeckError("Deck contains a damaged part")));
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] !== "#") return NAMED[e.toLowerCase()];
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
  });

/** Text lines of one slide, in document order. No XML entities or DTDs are ever expanded. */
export function slideLines(xml: string): string[] {
  const lines: string[] = [];
  for (const block of xml.split("</a:p>")) {
    let text = "";
    for (const m of block.matchAll(/<a:br\b|<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g))
      text += m[1] === undefined ? "\n" : decode(m[1]);
    for (const l of text.split(/[\n\v]/)) {
      const clean = l.replace(/[\s\u00a0]+/g, " ").trim();
      if (clean && clean !== "‹#›") lines.push(clean);
    }
  }
  return lines;
}

export async function readPptx(data: Uint8Array): Promise<Deck> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new DeckError("File is not a readable PowerPoint deck");
  }
  const names = Object.keys(zip.files);
  if (names.length > MAX_ENTRIES) throw new DeckError("Deck has too many parts");
  const num = (s: string) => Number(s.match(/(\d+)\.xml$/)![1]);
  const slideNames = names
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => num(a) - num(b));
  if (!slideNames.length) throw new DeckError("Deck has no slides");

  const budget = { left: MAX_XML_BYTES };
  // Slide file numbers do not follow display order once slides are moved; the presentation part does.
  const pres = zip.file("ppt/presentation.xml");
  const rels = zip.file("ppt/_rels/presentation.xml.rels");
  let ordered = slideNames;
  if (pres && rels) {
    const target = new Map<string, string>();
    for (const [tag] of (await read(rels, budget)).matchAll(/<Relationship\b[^>]*>/g)) {
      const id = tag.match(/\bId="([^"]+)"/)?.[1];
      const t = tag.match(/\bTarget="([^"]+)"/)?.[1];
      if (id && t) target.set(id, "ppt/" + t.replace(/^\/?(ppt\/)?/, ""));
    }
    const ids = [...(await read(pres, budget)).matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)];
    const list = ids.map((m) => target.get(m[1])).filter((n): n is string => !!n && slideNames.includes(n));
    if (list.length) ordered = list;
  }
  const slides: string[][] = [];
  for (const n of ordered) slides.push(slideLines(await read(zip.file(n)!, budget)));
  const core = zip.file("docProps/core.xml");
  const props = core ? await read(core, budget) : "";
  const day = (tag: string) => props.match(new RegExp(`<dcterms:${tag}[^>]*>(\\d{4}-\\d\\d-\\d\\d)`))?.[1];
  return { slides, created: day("created"), modified: day("modified") };
}
