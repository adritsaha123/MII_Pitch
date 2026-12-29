import { expect, it } from "vitest";
import type { Extraction } from "./extract";
import { group } from "./group";

const deck = (path: string, over: Partial<Extraction> = {}) => ({
  path, slides: 20, modified: "2018-01-01",
  extraction: { kind: "pitch", ticker: "TRUP", presenters: [], horizonMonths: 12, horizonAssumed: true, freshman: false, flags: [], ...over } as Extraction,
});

it("folds drafts and reviews under the final deck", () => {
  const [g, ...rest] = group([deck("Y/TRUP/TRUP Deck v6.pptx"), deck("Y/TRUP/TRUPvF.pptx"), deck("Y/TRUP/TRUPv9.pptx"), deck("Y/TRUP/TRUP Review.pptx", { kind: "update" })]);
  expect(rest).toEqual([]);
  expect(g.final?.path).toBe("Y/TRUP/TRUPvF.pptx");
  expect([g.drafts.length, g.updates.length]).toEqual([2, 1]);
});

it("keeps the same company pitched in two years apart, and two freshmen apart", () => {
  expect(group([deck("A/CVET/x.pptx"), deck("B/CVET/x.pptx")])).toHaveLength(2);
  const f = { freshman: true };
  expect(group([deck("Freshman/MU - Jane Roe/a.pptx", f), deck("Freshman/MU - Sam Poe/a.pptx", f)])).toHaveLength(2);
});
