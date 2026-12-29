import { expect, it } from "vitest";
import { missing, percent, record, sentence, type Performance } from "./performance";

const p = (pitch_return: number | null, sp500_return: number | null, status: Performance["status"] = "complete"): Performance =>
  ({ pitch_id: "x", target_day: "2027-04-15", entry_day: "2026-04-15", exit_day: "2026-12-24", pitch_return, sp500_return, status });

it("counts only finished, measured pitches in a record", () => {
  const r = record([p(0.2, 0.1), p(-0.1, 0.1), p(0.9, 0, "open"), p(null, 0.1), p(0.3, 0.1, "stopped")])!;
  expect([r.count, r.beat]).toEqual([3, 2]);
  expect(r.average).toBeCloseTo(0.4 / 3);
  expect(record([p(0.9, 0, "open")])).toBeNull();
});
it("writes signs, zero and open horizons plainly", () => {
  expect([percent(0.1234), percent(-0.05), percent(-0.0004), percent(null)]).toEqual(["+12.3%", "−5.0%", "+0.0%", ""]);
  expect(sentence(p(0.1, 0.05, "open"), "short")).toBe("The short returned +10.0% so far, against +5.0% for the S&P 500. The horizon ends Apr 15, 2027.");
});
it("says what is missing", () => {
  expect(missing({ ticker: "A", exchange: null, pitched_on: null, direction: "long" })).toBe("Not measured. Missing: exchange, pitch date.");
});
