import { expect, test } from "vitest";
import { pack, shortName, unpack } from "./universe";
test("names lose the share description", () => {
  expect(shortName("Apple Inc. Common Stock")).toBe("Apple Inc.");
  expect(shortName("Alphabet Inc. Class C Common Stock")).toBe("Alphabet Inc. Class C");
  expect(shortName("Alibaba Group Holding Limited American Depositary Shares, each representing eight Ordinary share")).toBe("Alibaba Group Holding Limited");
  expect(shortName("Vanguard S&P 500 ETF")).toBe("Vanguard S&P 500 ETF");
  expect(shortName("Common Stock")).toBe("Common Stock");
});
test("closes line up with the trading days", () => {
  const days = ["2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07"];
  expect(pack([{ day: "2026-01-05", adj_close: 2 }, { day: "2026-01-07", adj_close: 3 }], days)).toEqual({ first_day: "2026-01-05", closes: [2, null, 3] });
  expect(pack([{ day: "2025-01-05", adj_close: 2 }], days)).toBeNull();
});
test("unpacking restores the days, carries a quiet stock's price, and spots old histories", () => {
  const days = ["2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07"];
  expect(unpack({ first_day: "2026-01-05", closes: [2, 3, null] }, days)).toEqual([null, 2, 3, 3]);
  expect(unpack({ first_day: "2026-01-05", closes: [2, 3] }, days)).toEqual([null, 2, 3, 3]);
  expect(unpack({ first_day: "2026-01-02", closes: [2] }, [...days, "2026-01-08", "2026-01-09", "2026-01-12"])).toBeNull();
  expect(unpack({ first_day: "2025-01-05", closes: [2] }, days)).toBeNull();
});
