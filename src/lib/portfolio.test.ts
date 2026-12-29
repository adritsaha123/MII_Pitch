import { expect, it } from "vitest";
import { simulate, type Book, type Mix } from "./fund";
import { changes, judge, merge, readMix, since, toPositions, whole, type Bought } from "./portfolio";

const days = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
const up = (r: number) => days.map((_, i) => 100 * (1 + r) ** i);
const book: Book = { days, series: { SPY: up(0.001), BIL: up(0.0001), A: up(0.01), B: up(-0.005), NEW: up(0.002).map((v, i) => (i < 10 ? null : v)), GONE: up(0.01).map((v, i) => (i > 70 ? null : v)) } };
const buy = (o: Partial<Bought>): Bought => ({ id: "1", ticker: "A", direction: "long", weight: 0.1, bought_on: days[5], sold_on: null, ...o });

it("places purchases on trading days and sets aside those without a price", () => {
  const r = toPositions(book, [buy({}), buy({ id: "2", ticker: "B", direction: "short", sold_on: days[20] }), buy({ id: "3", ticker: "NEW" }), buy({ id: "4", bought_on: "2027-01-01" }), buy({ id: "5", ticker: "GONE" })]);
  expect(r.positions.map((p) => [p.id, p.sign, p.from, p.to, p.open])).toEqual([["1", 1, 5, 79, true], ["2", -1, 5, 20, false], ["5", 1, 5, 70, false]]);
  expect(r.waiting).toEqual(["3", "4"]);
  const run = simulate(book, r.positions);
  expect(run.held.map((h) => h.position.id)).toEqual(["1"]);
  expect(run.held[0].weight + run.spare).toBeCloseTo(1);
});
it("treats a sale dated after the newest price as still held", () => {
  expect(toPositions(book, [buy({ sold_on: "2027-01-01" })]).positions[0].open).toBe(true);
});
it("adds up lines for one stock and leaves the rest to the S&P 500", () => {
  const m = merge([{ ticker: "A", sign: 1, weight: 0.1 }, { ticker: "SPY", sign: 1, weight: 0.6 }, { ticker: "A", sign: 1, weight: 0.3 }]);
  expect(m).toEqual([{ ticker: "A", sign: 1, weight: 0.4 }]);
  expect(whole(m).at(-1)!.weight).toBeCloseTo(0.6);
});
it("refuses portfolios that don't add up", () => {
  const row = (ticker: string, weight: number, sign = 1) => ({ ticker, sign, weight });
  expect(readMix([row("A", 0.5), row("B", 0.5)])).toHaveProperty("mix");
  for (const bad of [[row("A", 0.6), row("B", 0.5)], [row("A", 0.1), row("A", 0.2)], [row("SPY", 0.1)], [row("A", 0)], [row("A", NaN)], [row("a'--", 0.1)], [row("A", 0.1, 5)], "x", null]) expect(readMix(bad)).toHaveProperty("problem");
});
it("compares two portfolios over the same days", () => {
  const now: Mix = [{ ticker: "B", sign: 1, weight: 1 }], yours: Mix = [{ ticker: "A", sign: 1, weight: 1 }];
  const r = judge(book, now, yours, "Now");
  expect(r.yours.at(-1)).toBeCloseTo(1.01 ** 79 - 1, 4);
  expect(r.days.at(-1)![1]).toBeCloseTo(0.995 ** 79 - 1, 4);
  expect(r.columns!.map(([k]) => k)).toEqual(["Now", "Yours", "S&P 500"]);
  expect(judge(book, now, [{ ticker: "NEW", sign: 1, weight: 1 }], "Now").from).toBe(days[10]);
});
it("measures an entry only from the day after it was sent in", () => {
  const now: Mix = [], yours: Mix = [{ ticker: "GONE", sign: 1, weight: 1 }];
  const r = since(book, days[60], now, yours)!;
  expect(r.from).toBe(days[61]);
  expect(r.yours).toBeCloseTo(1.01 ** 9 - 1); // Its last price is kept after it stops trading.
  expect(r.base).toBeCloseTo(r.market);
  expect(since(book, days[78], now, now)).toBeNull();
  expect(since(book, days[79], now, now)).toBeNull();
});
it("lists what changed", () => {
  expect(changes([{ ticker: "A", sign: 1, weight: 0.1 }, { ticker: "B", sign: 1, weight: 0.1 }], [{ ticker: "A", sign: 1, weight: 0.2 }, { ticker: "B", sign: -1, weight: 0.1 }])).toEqual({ added: ["B (short)"], dropped: ["B"], resized: ["A"] });
});
