import { z } from "zod";
import { Choice } from "@/components/choice";
import { MetricsTable } from "@/components/metrics";
import { StockSearch } from "@/components/stock-search";
import { Weights } from "@/components/weights";
import { fundBetween, type Club } from "@/lib/club";
import { date } from "@/lib/format";
import { addTo, between, byIndustry, metrics, mixReturns, mixWith, moves, redraw, running, YEAR, type Metrics } from "@/lib/fund";
import { percent, share } from "@/lib/performance";

const LEAST = 60; // Trading days needed before yearly figures mean anything.
const PICK = "Search for a stock and choose it from the list.";
const Form = z.object({
  ticker: z.string().regex(/^[A-Z0-9.\-]{1,12}$/), call: z.enum(["long", "short"]).catch("long"),
  weight: z.coerce.number().min(1).max(50), date: z.iso.date().optional().catch(undefined),
});
export type Result = { problem: string } | { lead: string; note: string; from: string; to: string; columns: [string, Metrics][] | null; ticker: string; size: number; line: { from: number; values: number[] } };

export function work(club: Club, past: boolean, raw: Record<string, string>): Result {
  const f = Form.safeParse(raw);
  if (!f.success) return { problem: f.error.issues[0].path[0] === "weight" ? "Enter a weight from 1% to 50%." : PICK };
  const { ticker, call, weight, date: day } = f.data, { book, run } = club, series = book.series[ticker];
  if (!series?.some((v) => v !== null)) return { problem: PICK };
  const last = book.days.length - 1, first = series.findIndex((v) => v !== null), end = series.findLastIndex((v) => v !== null);
  const sign = call === "short" ? -1 : 1, size = weight / 100, name = call === "short" ? `Shorting ${ticker}` : ticker, title = `With ${ticker} at ${share(size)}`;
  const daily = (t: string, a: number, b: number) => moves(book.series[t]).slice(a + 1, b + 1);
  const pair = (before: number[], after: number[], a: number, b: number): [string, Metrics][] | null =>
    before.length < LEAST ? null : [["Club fund", metrics(before, daily("BIL", a, b), daily("SPY", a, b))], [title, metrics(after, daily("BIL", a, b), daily("SPY", a, b))]];

  const line = (at: number, before: number[], after: number[]) => ({ from: at - run.start, values: redraw(running(run.returns).slice(at - run.start), before, after).map((v) => +v.toFixed(5)) });

  if (past) {
    if (!day) return { problem: "Choose the date you would have bought it." };
    const wanted = book.days.findIndex((d) => d >= day), start = Math.max(first, run.start);
    if (wanted < 0 || wanted >= last) return { problem: `Choose a date before ${date(book.days[last])}, the newest day with prices.` };
    if (day < book.days[start] && wanted < start) return { problem: `Choose ${date(book.days[start])} or later. ${first > run.start ? `That is when prices for ${ticker} begin.` : "That is when the fund begins."}` };
    if (wanted >= end) return { problem: `${ticker} stopped trading on ${date(book.days[end])}. Choose an earlier date.` };
    const gain = between(series, wanted, end)! * sign, before = run.returns.slice(wanted - run.start + 1);
    const after = addTo(before, series, wanted, end, sign, size);
    return {
      lead: `${name} would have returned ${percent(gain)} from ${date(book.days[wanted])} to ${date(book.days[end])}. The club fund returned ${percent(fundBetween(club, wanted, end))} and the S&P 500 ${percent(between(book.series.SPY, wanted, end))}.`,
      note: `${share(size)} of the fund moves into ${ticker} on that day and is then left alone.${end < last ? ` ${ticker} stopped trading on ${date(book.days[end])}, so its money goes back to the fund.` : ""}`,
      from: book.days[wanted], to: book.days[last], columns: pair(before, after, wanted, last), ticker, size, line: line(wanted, before, after),
    };
  }
  if (end < last) return { problem: `${ticker} stopped trading on ${date(book.days[end])}, so it can’t be added today. Try a past date instead.` };
  const next = mixWith(club.mix, { ticker, sign, weight: size });
  // Everything in the mix needs a price, so a recent listing shortens the look back.
  const from = Math.max(last - YEAR, ...next.map((m) => book.series[m.ticker].findIndex((v) => v !== null)));
  const old = club.mix.find((m) => m.ticker === ticker);
  const before = mixReturns(book, club.mix, from, last), after = mixReturns(book, next, from, last);
  return {
    lead: `Adding ${share(size)} of ${ticker} today would trim every other holding by ${share(size)} of its size.${old ? ` The fund already ${old.sign < 0 ? "shorts" : "holds"} ${ticker}.` : ""}`,
    note: "Nobody can know the next year. These figures show how today’s mix would have done if it had been bought a year ago and left alone, with and without the stock. The red line on the chart moves the fund by that difference.",
    from: book.days[from], to: book.days[last], columns: pair(before, after, from, last), ticker, size, line: line(from, before, after),
  };
}

export type Asked = Partial<Record<"when" | "ticker" | "call" | "weight" | "date", string>>;

/** Sits beside the chart. `keep` holds the chart's own choices, so trying a stock doesn't reset them. */
export function TryForm({ club, stock, q, keep, result }: { club: Club; stock: { ticker: string; name: string } | null; q: Asked; keep: Record<string, string>; result: Result | null }) {
  const past = q.when !== "now";
  const swap = (when: string) => `/fund?${new URLSearchParams({ ...keep, ...(q.ticker !== undefined && { ticker: q.ticker, call: q.call ?? "", weight: q.weight ?? "", date: q.date ?? "" }), when })}`;
  return (
    <section id="try" aria-labelledby="try-title" className="border-t border-black pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
      <h2 id="try-title" className="text-h3">Try adding a stock</h2>
      <p className="mt-2 mb-6">See what it would have done to the club fund, or what it would change if you added it now.</p>
      <Choice label="When to add it" options={[{ text: "On a past date", href: swap("past"), on: past }, { text: "Now", href: swap("now"), on: !past }]} />
      <form key={past ? "past" : "now"} action="/fund#chart" className="mt-5 grid gap-5 sm:max-lg:grid-cols-2">
        {Object.entries({ ...keep, when: past ? "past" : "now" }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <StockSearch start={stock} typed={q.ticker ?? ""} />
        <div className="grid grid-cols-2 gap-5">
          <label className="label">Call<select className="field" name="call" defaultValue={q.call === "short" ? "short" : "long"}><option value="long">Long</option><option value="short">Short</option></select></label>
          <label className="label">Weight, %<input className="field" name="weight" type="number" inputMode="decimal" min={1} max={50} step="any" defaultValue={q.weight || 5} required /></label>
        </div>
        {past && <label className="label">Date<input className="field" type="date" name="date" min={club.book.days[club.run.start]} max={club.book.days.at(-1)} defaultValue={q.date ?? ""} required /></label>}
        <div className="self-end"><button className="button">See the result</button></div>
      </form>
      {!result ? <p className="mt-6">Search most US stocks and funds, whether or not the club has pitched them. Prices begin in 2016.</p>
        : "problem" in result ? <p role="alert" className="mt-6 text-lead">{result.problem}</p>
        : <><p role="status" className="mt-6">{result.lead}</p><p className="mt-3 flex flex-wrap gap-x-6"><a href="#result">See the figures</a></p></>}
    </section>
  );
}

/** The before and after figures, in their own band under the chart. */
export function TryResult({ club, q, result }: { club: Club; q: Asked; result: Extract<Result, { lead: string }> }) {
  const sector = (t: string) => club.sectors.get(t) ?? (t === result.ticker ? "No industry on file" : "Not sorted yet");
  return (
    <section id="result" className="band bg-stone" aria-labelledby="result-title"><div className="inner">
      <h2 id="result-title">With {result.ticker}, from {date(result.from)} to {date(result.to)}</h2>
      {result.columns ? <><p className="mt-2 max-w-3xl">{result.note}</p><MetricsTable columns={result.columns} /></>
        : <p className="mt-4 max-w-3xl">Yearly figures such as the Sharpe ratio need at least {LEAST} trading days, so choose an earlier date to see them.</p>}
      {q.when === "now" && <><h3 className="mt-12 text-h3">Industries, before and after</h3>
        <Weights now={byIndustry(club.mix, sector)} after={byIndustry(mixWith(club.mix, { ticker: result.ticker, sign: q.call === "short" ? -1 : 1, weight: result.size }), sector)} labels={["Fund today", `With ${result.ticker}`]} /></>}
    </div></section>
  );
}
