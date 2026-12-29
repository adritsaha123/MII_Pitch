import { expect, it } from "vitest";
import { parseHoldings } from "./holdings";

it("reads pasted lines and spreadsheet exports", () => {
  expect(parseHoldings("\uFEFFTicker,Status,Weight\r\n$twlo, Holding, 5%\r\n\"TDOC\",not holding,\r\n\r\n2228.HK\tyes")).toEqual({
    rows: [{ ticker: "TWLO", held: true, weight: 0.05 }, { ticker: "TDOC", held: false, weight: null }, { ticker: "2228.HK", held: true, weight: null }],
  });
});
it("skips a header after blank lines", () => {
  expect(parseHoldings("\n\nName,Position,Size\nTWLO;yes;5.5 %")).toEqual({ rows: [{ ticker: "TWLO", held: true, weight: 0.055 }] });
});
it("stays fast on a very long weight", () => {
  const start = performance.now();
  expect(parseHoldings(`A,yes,${"1".repeat(99_000)}x`)).toHaveProperty("error");
  expect(performance.now() - start).toBeLessThan(500);
});
it("names the line that is wrong", () => {
  for (const [text, part] of [["TWLO", "Line 1"], ["TWLO,yes\n=CMD(),yes", "Line 2"], ["A,yes\na,no", "twice"], ["A,yes,500%", "weight"], ["A,yes,abc", "weight"], ["A,yes,0.05", "as a percentage"], ["A;yes;5,5%", "as a percentage"], ['A,yes,"5,5%"', "as a percentage"], ["A,yes,0.0000001%", "weight"], ["\u0131bm,yes", "ticker"], ["\ufb00,yes", "ticker"], ["\n", "empty"]])
    expect((parseHoldings(text) as { error: string }).error).toContain(part);
});
