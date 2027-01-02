import { expect, test } from "vitest";
import { changed, gentle } from "./gentle";

test("saves run one at a time, rest in between, and one failure doesn't stop the next", async () => {
  const log: string[] = [], save = gentle(async () => { log.push("rest"); });
  const a = save(async () => { log.push("a"); return 1; }), b = save(async () => { log.push("b"); throw new Error("no"); }), c = save(async () => { log.push("c"); return 3; });
  expect(await a).toBe(1);
  await expect(b).rejects.toThrow("no");
  expect(await c).toBe(3);
  expect(log).toEqual(["a", "rest", "b", "rest", "c", "rest"]);
});
test("only new and different closes are saved", () => {
  const row = (ticker: string, day: string, adj_close: number) => ({ ticker, day, adj_close });
  const saved = { days: ["2026-01-02", "2026-01-05"], series: { ABC: [10, 11] } };
  const rows = [row("ABC", "2026-01-02", 10), row("ABC", "2026-01-05", 11.5), row("ABC", "2026-01-06", 12), row("NEW", "2026-01-02", 5)];
  expect(changed(rows, saved)).toEqual(rows.slice(1));
  expect(changed(rows, { days: null, series: null })).toEqual(rows);
});
