import { expect, it, vi } from "vitest";
import { dailyCloses, market } from "./alpaca";

const keys = { id: "test-id", secret: "test-secret" };
const q = { symbols: ["FB"], start: "2017-11-16", end: "2017-11-17", asOf: "2017-11-16" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

it("follows pages and asks for adjusted prices as of the pitch date", async () => {
  const get = vi.fn()
    .mockResolvedValueOnce(reply({ bars: { FB: [{ t: "2017-11-16T05:00:00Z", c: 179.6 }] }, next_page_token: "p2" }))
    .mockResolvedValueOnce(reply({ bars: { FB: [{ t: "2017-11-17T05:00:00Z", c: 179 }] }, next_page_token: null }));
  expect(await dailyCloses(q, keys, get)).toEqual([
    { ticker: "FB", day: "2017-11-16", adj_close: 179.6 },
    { ticker: "FB", day: "2017-11-17", adj_close: 179 },
  ]);
  const url = new URL(get.mock.calls[1][0]);
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ adjustment: "all", asof: "2017-11-16", page_token: "p2" });
  expect(url.href).not.toContain("test-secret");
});

it("fails loudly instead of returning partial data", async () => {
  await expect(dailyCloses(q, keys, async () => reply({}, 429))).rejects.toThrow("429");
  await expect(dailyCloses(q, keys, async () => reply({ bars: null }))).rejects.toThrow();
  await expect(dailyCloses({ ...q, symbols: ["2228.HK"] }, keys)).rejects.toThrow("Not a US ticker");
});

it("never treats an unknown or foreign exchange as US", () => {
  expect([market("NYSE"), market("BIT"), market(undefined)]).toEqual(["us", "foreign", "unknown"]);
});
