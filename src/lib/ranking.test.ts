import { expect, it } from "vitest";
import { monthEnds, place, score, track, type Leg } from "./ranking";

it("weighs every pitch the same and measures the lead over each pitch's own dates", () => {
  const s = score([{ gain: 0.5, market: 0.1 }, { gain: -0.1, market: 0.1 }]);
  expect(s.count).toBe(2); expect(s.beat).toBe(1);
  expect(s.gain).toBeCloseTo(0.2); expect(s.market).toBeCloseTo(0.1); expect(s.lead).toBeCloseTo(0.1);
});
it("shares a place between people who are level, then skips ahead", () => {
  const r = place([{ name: "D", v: -0.2 }, { name: "C", v: 0.10001 }, { name: "A", v: 0.3 }, { name: "B", v: 0.1 }], (p) => p.v);
  expect(r.map((p) => [p.name, p.place])).toEqual([["A", 1], ["B", 2], ["C", 2], ["D", 4]]);
});
it("finds the last trading day of each month", () => {
  expect(monthEnds(["2026-01-29", "2026-01-30", "2026-02-02", "2026-02-27", "2026-03-02"])).toEqual([1, 3, 4]);
});
it("averages the pitches made so far and freezes each one when it ends", () => {
  const legs: Leg[] = [
    { stock: [null, 10, 20, 40, 80], market: [1, 1, 1.1, 1.1, 1.1], sign: 1, from: 1, to: 2 },
    { stock: [100, 100, 100, 100, 50], market: [1, 1, 1, 1, 1.5], sign: -1, from: 3, to: 4 },
  ];
  const marks = [0, 1, 2, 3, 4], gain = track(legs, marks, "gain"), lead = track(legs, marks, "lead");
  expect(gain.start).toBe(1);
  [0, 1, 0.5, 0.75].forEach((v, i) => expect(gain.values[i]).toBeCloseTo(v));
  expect(lead.values.at(-1)).toBeCloseTo((0.9 + 0) / 2);
  expect(track([], marks, "gain").values).toEqual([]);
});
