import { extract, type Extraction } from "./extract";
import { gradeDeck, type Graded } from "./grade";
import { readPdf } from "./pdf";
import { DeckError, readPptx } from "./pptx";

export const MAX_BYTES = 50 * 1024 * 1024;
export type DeckType = "pptx" | "pdf";
export const MIME: Record<DeckType, string> = {
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", pdf: "application/pdf",
};
export const typeOf = (name: string) => name.match(/\.(pptx|pdf)$/i)?.[1].toLowerCase() as DeckType | undefined;

/** One path part with nothing invisible in it. Archive rules read folders, so a file name must never look like one. */
export const cleanName = (name: string) =>
  name.toWellFormed().replace(/[\p{C}/\\]+/gu, " ").replace(/\s+/g, " ").trim().slice(-140);

/** Postgres can't store NUL or broken characters. */
const storable = <T,>(v: T): T =>
  JSON.parse(JSON.stringify(v, (_, s) => (typeof s === "string" ? s.toWellFormed().replaceAll("\0", "").slice(0, 400) : s)));

export type Hints = { date?: string; freshman: boolean; today: string };
export type Upload = Graded & { extraction: Omit<Extraction, "dateSource"> & { dateSource?: "cover" | "file" | "uploader"; slides: number } };

export async function readUpload(data: Uint8Array, name: string, type: DeckType, hints: Hints): Promise<Upload> {
  if (data.length > MAX_BYTES) throw new DeckError("The file is larger than 50 MB");
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.length);
  if (type === "pptx" && bytes.includes("vbaProject.bin")) throw new DeckError("The deck contains macros. Save a copy without them");
  const deck = type === "pdf" ? await readPdf(data) : await readPptx(data);
  const x = extract(deck, cleanName(name));
  const given = x.dateSource !== "cover" && hints.date;
  const extraction = {
    ...x, slides: deck.slides.length, freshman: x.freshman || hints.freshman,
    ...(given ? { pitchedOn: hints.date, dateSource: "uploader" as const, flags: x.flags.filter((f) => f.field !== "date") } : {}),
  };
  const graded = gradeDeck(extraction as Extraction, hints.today);
  return storable({ ...graded, extraction: { ...extraction, flags: graded.flags } });
}
