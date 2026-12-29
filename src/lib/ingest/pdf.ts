import { getDocumentProxy } from "unpdf";
import { DeckError, type Deck } from "./pptx";

const MAX_PAGES = 150;
const MAX_CHARS = 2_000_000;

export type PdfDeck = Deck & { landscape: boolean };

const pdfDay = (v: unknown) => {
  const m = typeof v === "string" ? v.match(/^D:(\d{4})(\d\d)(\d\d)/) : null;
  return m ? `${m[1]}-${m[2]}-${m[3]}` : undefined;
};

/** Reads page text only. Embedded scripts, forms and attachments are never run or opened. */
export async function readPdf(data: Uint8Array): Promise<PdfDeck> {
  if (Buffer.from(data.subarray(0, 1024)).indexOf("%PDF-") < 0) throw new DeckError("File is not a PDF");
  let doc: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    doc = await getDocumentProxy(new Uint8Array(data), { verbosity: 0 });
  } catch {
    throw new DeckError("PDF is damaged or password-protected");
  }
  try {
    if (doc.numPages > MAX_PAGES) throw new DeckError("PDF has too many pages to be a pitch deck");
    const slides: string[][] = [];
    let chars = 0;
    let wide = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      if (width > height * 1.15) wide++;
      let text = "";
      let lastY: number | undefined;
      for (const item of (await page.getTextContent()).items) {
        if (!("str" in item)) continue;
        const y = item.transform[5] as number;
        if (lastY !== undefined && Math.abs(y - lastY) > 2 && !text.endsWith("\n")) text += "\n";
        text += item.str + (item.hasEOL ? "\n" : "");
        lastY = y;
      }
      chars += text.length;
      if (chars > MAX_CHARS) throw new DeckError("PDF holds more text than allowed");
      slides.push(text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean));
      page.cleanup();
    }
    const info = (await doc.getMetadata().catch(() => null))?.info as Record<string, unknown> | undefined;
    return { slides, landscape: wide > doc.numPages / 2, created: pdfDay(info?.CreationDate), modified: pdfDay(info?.ModDate) };
  } finally {
    await doc.loadingTask.destroy();
  }
}
