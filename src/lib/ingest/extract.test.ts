import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { extract, findDate, findHorizon } from "./extract";
import { readPptx, slideLines } from "./pptx";

const body = Array.from({ length: 9 }, () => ["Company overview"]);

describe("extract", () => {
  it("reads a complete team cover", () => {
    const r = extract(
      { slides: [["Long: Avantor, Inc", "NYSE: AVTR", "Holding Period: 8-12 months", "Hector Diaz, Jane Roe and Sam Poe", "April 6, 2023"], ...body] },
      "Fall 2022 - Winter 2023/AVTR/AVTR_vF.pptx",
    );
    expect(r).toMatchObject({
      kind: "pitch", ticker: "AVTR", direction: "long", pitchedOn: "2023-04-06",
      horizonMinMonths: 8, horizonMonths: 12, horizonAssumed: false, flags: [],
      presenters: ["Hector Diaz", "Jane Roe", "Sam Poe"],
    });
  });
  it("flags gaps instead of guessing", () => {
    const r = extract({ slides: [["Welcome"], ...body] }, "upload/deck.pptx");
    expect(r.flags.map((f) => f.field).sort()).toEqual(["date", "direction", "presenters", "ticker"]);
    expect(r).toMatchObject({ horizonMonths: 12, horizonAssumed: true });
  });
  it("never accepts a lone capitalized phrase as a presenter without review", () => {
    const r = extract({ slides: [["NYSE: AVTR", "Long", "Jane Roe, Sam Poe", "Key Chart"], ...body] }, "x/AVTR/a.pptx");
    expect(r.flags.map((f) => f.field)).toContain("presenters");
  });
  it("uses the nested folder's ticker when the deck confirms it", () => {
    const r = extract({ slides: [["Wingstop (WING)"], ...body] }, "2017-2018 - Copy/UNP/WING/WING Deck.pptx");
    expect(r.ticker).toBe("WING");
  });
  it("does not trust a US exchange on a stock priced in euros", () => {
    const r = extract({ slides: [["NASDAQ: CGCBV", "Price Target: 50 Euros"], ...body] }, "x/CGCBV/a.pptx");
    expect(r.exchange).toBeUndefined();
    expect(r.flags.map((f) => f.field)).toContain("exchange");
  });
  it("flags a ticker that disagrees with the folder", () => {
    const r = extract({ slides: [["Hershey (NYSE: HSY)"], ...body] }, "Fall 2022 - Winter 2023/GTX/x.pptx");
    expect(r.flags.find((f) => f.field === "ticker")?.reason).toContain("GTX");
  });
});

it("parses horizons and dates", () => {
  expect(findHorizon("Investment Horizon: 1.25 years")).toEqual({ min: 15, max: 15 });
  expect(findHorizon("3-year hold period")).toEqual({ min: 36, max: 36 });
  expect(findHorizon("a great company")).toBeUndefined();
  expect(findDate("15 March 2022")).toBe("2022-03-15");
  expect(findDate("November 4th, 2021")).toBe("2021-11-04");
  expect(findDate("2/31/2022")).toBeUndefined();
});

describe("readPptx", () => {
  it("rejects files that are not decks", async () => {
    await expect(readPptx(Buffer.from("nope"))).rejects.toThrow("not a readable");
    await expect(readPptx(await new JSZip().file("a.txt", "x").generateAsync({ type: "uint8array" }))).rejects.toThrow("no slides");
  });
  it("stops a decompression bomb", async () => {
    const z = new JSZip().file("ppt/slides/slide1.xml", Buffer.alloc(60 * 1024 * 1024, 32));
    const data = await z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    expect(data.length).toBeLessThan(1024 * 1024);
    await expect(readPptx(data)).rejects.toThrow("more text than allowed");
  });
  it("does not expand XML entities", () => {
    expect(slideLines('<!DOCTYPE x [<!ENTITY e "boom">]><a:p><a:t>A &amp; &e;</a:t></a:p>')).toEqual(["A & &e;"]);
  });
});
