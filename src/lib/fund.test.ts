import { expect, it } from "vitest";
import { addTo, byIndustry, fill, growth, metrics, mixReturns, mixWith, moves, running, simulate, slices, stake, type Book, type Position, redraw } from "./fund";

const at = (ticker: string, more: Partial<Position> = {}): Position => ({ id: ticker, ticker, sign: 1, from: 0, to: 3, open: true, ...more });
const book: Book = { days: ["a", "b", "c", "d"], series: { SPY: [100, 110, 110, 110], A: [10, 20, 20, 20], B: [10, 10, 5, 5] } };

it("buys at 5%, keeps the rest in the S&P 500 and lets weights follow prices", () => {
  const r = simulate(book, [at("A")]);
  expect(r.returns[1]).toBeCloseTo(0.05 * 1 + 0.95 * 0.1);
  expect(r.held[0].weight).toBeCloseTo(0.1 / (0.1 + 0.95 * 1.1));
  expect(r.held[0].weight + r.spare).toBeCloseTo(1);
  const short = simulate(book, [at("B", { sign: -1 })]);
  expect(growth(short.returns)).toBeCloseTo(0.05 * 1.5 + 0.95 * 1.1 - 1);
});
it("sells into the S&P 500, and starts the day after buying", () => {
  const r = simulate(book, [at("SPY"), at("B", { from: 1, to: 2, open: false })]);
  expect(r.count).toEqual([0, 1, 2, 1]);
  expect(r.returns[1]).toBeCloseTo(0.1);
  expect(r.returns[2]).toBeCloseTo(-0.025);
  expect(r.held.length).toBe(1);
});
it("trims everything evenly when the spare money runs out, and closes a wiped-out short", () => {
  const many = simulate(book, Array.from({ length: 40 }, (_, i) => at("SPY", { id: String(i) })));
  expect(many.spare).toBeCloseTo(0);
  expect(many.held.reduce((n, h) => n + h.weight, 0)).toBeCloseTo(1);
  expect(growth(many.returns)).toBeCloseTo(0.1);
  expect(simulate({ ...book, series: { ...book.series, A: [10, 25, 5, 5] } }, [at("A", { sign: -1 })]).held).toEqual([]);
});
it("splits a listed weight between pitches of the same stock", () => {
  const two = [at("A", { weight: 0.3 }), at("A", { id: "2", weight: 0.3 }), at("B")];
  expect(two.map((p) => stake(p, two))).toEqual([0.15, 0.15, 0.05]);
});
it("adds a stock to the fund and hands its money back when it stops trading", () => {
  const r = addTo([0, 0.1], [10, 20, null], 0, 1, 1, 0.5);
  expect(r[0]).toBeCloseTo(0.5); expect(r[1]).toBeCloseTo(0.1);
});
it("fills gaps but not the time after a stock's last day", () => {
  expect(fill([null, 1, null, 2, null])).toEqual([null, 1, 1, 2, null]);
  const gone = Array(30).fill(null);
  expect(fill([5, ...gone, 9, 9])).toEqual([null, ...gone, 9, 9]);
});
it("gives an index a beta of 1, no alpha, and the right drawdown", () => {
  const m = [0.01, -0.02, 0.03, 0.005], m1 = metrics(m, [0, 0, 0, 0], m);
  expect(m1.beta).toBeCloseTo(1); expect(m1.alpha).toBeCloseTo(0); expect(m1.drawdown).toBeCloseTo(-0.02);
  expect(m1.total).toBeCloseTo(growth(m));
  const twice = metrics(m.map((x) => 2 * x), [0, 0, 0, 0], m);
  expect(twice.beta).toBeCloseTo(2); expect(twice.sharpe).toBeCloseTo(m1.sharpe);
});
it("makes room for an added stock and names industries", () => {
  const mix = mixWith([{ ticker: "SPY", sign: 1, weight: 0.9 }, { ticker: "A", sign: 1, weight: 0.1 }], { ticker: "B", sign: -1, weight: 0.2 });
  expect(mix.reduce((n, m) => n + m.weight, 0)).toBeCloseTo(1);
  expect(byIndustry(mix, () => "Energy").map(([k, w]) => [k, +w.toFixed(3)])).toEqual([["S&P 500 fund", 0.72], ["Energy, short", 0.2], ["Energy", 0.08]]);
  expect(mixReturns(book, mix, 1, 2)[0]).toBeCloseTo(0.1);
  expect(growth(mixReturns(book, mix, 0, 3))).toBeCloseTo(0.72 * 0.1 + 0.08 * 1 + 0.2 * 0.5);
});
it("starts every line at zero, so the chart ends where the table does", () => {
  const spy = [100, 102, 101, 105], r = [0, ...moves(spy).slice(2)];
  expect(running(r).at(-1)).toBeCloseTo(105 / 102 - 1);
  expect(running(r).at(-1)).toBeCloseTo(growth(r.slice(1)));
});
it("draws the added stock from the fund's own line and ends at the new total", () => {
  const all = [0, 0.1, 0.2, -0.05], stock = [10, 10, 20, 15], before = all.slice(2), after = addTo(before, stock, 1, 3, 1, 0.1);
  const line = redraw(running(all).slice(1), before, after);
  expect(line[0]).toBeCloseTo(0.1);
  expect(line.at(-1)).toBeCloseTo(1.1 * (1 + growth(after)) - 1);
  expect(redraw(running(all).slice(1), before, before)).toEqual(running(all).slice(1).map((v) => expect.closeTo(v)));
});
it("keeps the largest industries and folds the rest into one slice that lists its parts", () => {
  const mix = [["A", 1, 0.3], ["B", -1, 0.1], ["C", 1, 0.25], ["D", 1, 0.2], ["E", -1, 0.1], ["SPY", 1, 0.05]].map(([ticker, sign, weight]) => ({ ticker, sign, weight }) as { ticker: string; sign: 1 | -1; weight: number });
  const r = slices(mix, (t) => ({ A: "Tech", B: "Tech" })[t] ?? t, 2);
  expect(r.map((s) => s.name)).toEqual(["Tech", "C", "Everything else"]);
  expect(r[0].long).toBeCloseTo(0.3); expect(r[0].short).toBeCloseTo(0.1);
  expect(r[2].long).toBeCloseTo(0.25); expect(r[2].short).toBeCloseTo(0.1);
  expect(r[2].parts!.map(([k]) => k)).toEqual(["D", "E", "S&P 500 fund"]);
  expect(slices(mix, (t) => t, 5).some((s) => s.parts)).toBe(false);
});
