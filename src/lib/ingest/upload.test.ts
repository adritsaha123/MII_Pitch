import JSZip from "jszip";
import { expect, it } from "vitest";
import { extract } from "./extract";
import { cleanName, readUpload } from "./upload";

const pptx = (cover: string[], slides = 10, extra?: string) => {
  const zip = new JSZip();
  for (let i = 1; i <= slides; i++)
    zip.file(`ppt/slides/slide${i}.xml`, (i === 1 ? cover : [`Slide ${i}`]).map((t) => `<a:p><a:r><a:t>${t}</a:t></a:r></a:p>`).join(""));
  if (extra) zip.file(extra, "x");
  return zip.generateAsync({ type: "uint8array" });
};
const hints = { freshman: false, today: "2026-12-28" };
const COVER = ["Twilio (NYSE: TWLO)", "Recommendation: Long", "Ada Lovelace, Alan Turing", "October 3, 2026"];

it("approves a deck that states everything", async () => {
  const full = await readUpload(await pptx([...COVER, "Holding period: 2 years"]), "a.pptx", "pptx", hints);
  expect(full).toMatchObject({ grade: "A", passed: true, flags: [], extraction: { ticker: "TWLO", presenters: ["Ada Lovelace", "Alan Turing"], pitchedOn: "2026-10-03" } });
  expect(await readUpload(await pptx(COVER), "a.pptx", "pptx", hints)).toMatchObject({ grade: "B", passed: true });
});
it("uses the uploader's date only when the deck has none", async () => {
  const none = await pptx(COVER.slice(0, 3));
  expect(await readUpload(none, "a.pptx", "pptx", hints)).toMatchObject({ grade: "C", passed: false, flags: [{ field: "date" }] });
  expect((await readUpload(none, "a.pptx", "pptx", { ...hints, date: "2026-11-01" })).extraction).toMatchObject({ pitchedOn: "2026-11-01", dateSource: "uploader" });
  expect((await readUpload(await pptx(COVER), "a.pptx", "pptx", { ...hints, date: "2026-11-01" })).extraction.pitchedOn).toBe("2026-10-03");
});
it("approves one presenter who is labelled as one", async () => {
  const solo = (line: string) => pptx([COVER[0], COVER[1], line, COVER[3]]).then((d) => readUpload(d, "a.pptx", "pptx", hints));
  expect(await solo("Presented by Ada Lovelace")).toMatchObject({ grade: "B", extraction: { presenters: ["Ada Lovelace"] } });
  expect(await solo("Ada Lovelace")).toMatchObject({ grade: "C", flags: [{ field: "presenters" }] });
});
it("holds decks that are doubtful, future-dated or not pitches", async () => {
  expect(await readUpload(await pptx(["Hello"]), "a.pptx", "pptx", hints)).toMatchObject({ grade: "D", passed: false });
  expect(await readUpload(await pptx(COVER, 3), "a.pptx", "pptx", hints)).toMatchObject({ grade: "F", passed: false });
  expect(await readUpload(await pptx([...COVER.slice(0, 3), "October 3, 2027"]), "a.pptx", "pptx", hints)).toMatchObject({ grade: "C", passed: false });
});
it("refuses macros and files that aren't what they claim", async () => {
  await expect(readUpload(await pptx(COVER, 10, "ppt/vbaProject.bin"), "a.pptx", "pptx", hints)).rejects.toThrow("macros");
  await expect(readUpload(await pptx(COVER), "a.pdf", "pdf", hints)).rejects.toThrow("not a PDF");
  await expect(readUpload(new TextEncoder().encode("<html>"), "a.pptx", "pptx", hints)).rejects.toThrow("not a readable");
});
it("stays fast on hostile slide text", async () => {
  const n = 20_000;
  const bait = ["holding period 1" + " ".repeat(n) + "x", "holding period " + "1".repeat(n) + "x", "holding period " + "1.1".repeat(n), "NYSE " + ":".repeat(n), "NYSE" + " ".repeat(n) + "x", "Jan" + " ".repeat(n) + "x", "1" + " ".repeat(n) + "x", "A".repeat(n) + "1", "Aa ".repeat(n), "a,".repeat(n), "$".repeat(n) + "(".repeat(n), "by ".repeat(n), "recommendation ".repeat(n), "jan ".repeat(n), "1/".repeat(n)];
  for (const text of bait) {
    const start = performance.now();
    extract({ slides: [[text], ...Array.from({ length: 9 }, () => ["x"])] }, "a.pptx");
    expect(performance.now() - start, text.slice(0, 20)).toBeLessThan(1000);
  }
});
it("keeps file names from posing as folders", () => {
  expect(cleanName("2017-2018/TWLO - Ada Lovelace\\x\u202e\0.pptx")).toBe("2017-2018 TWLO - Ada Lovelace x .pptx");
});
