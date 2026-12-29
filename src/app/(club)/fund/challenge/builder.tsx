"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { FundChart } from "@/components/fund-chart";
import { MetricsTable } from "@/components/metrics";
import { StockSearch } from "@/components/stock-search";
import { Weights } from "@/components/weights";
import { date } from "@/lib/format";
import { tryPortfolio, type TryState } from "./actions";

export type Row = { ticker: string; sign: 1 | -1; weight: string; was: number | null };
const text = (n: number) => String(+n.toFixed(2));

export function Builder({ start, saved, reason, entered }: { start: Row[]; saved: Row[]; reason: string; entered: boolean }) {
  const [rows, setRows] = useState(saved);
  const [state, action, busy] = useActionState<TryState, FormData>(tryPortfolio, {});
  const [note, setNote] = useState("");
  const shown = useRef<HTMLElement>(null);
  // The result sits under a long list, so bring it into view. A problem or a sent entry is explained beside the button instead.
  useEffect(() => { if (state.result && !state.problem && !state.sent) shown.current?.scrollIntoView(); }, [state]);
  const sum = rows.reduce((n, r) => n + (Number(r.weight) || 0), 0), rest = 100 - sum, over = rest < -0.0001, r = state.result;
  const change = (i: number, next: Partial<Row>) => setRows((old) => old.map((x, k) => (k === i ? { ...x, ...next } : x)));
  const add = (s: { ticker: string }) => {
    if (s.ticker === "SPY") return setNote("Whatever you don’t assign already goes into the S&P 500 fund, so there’s no need to add SPY.");
    if (rows.some((x) => x.ticker === s.ticker)) return setNote(`${s.ticker} is already in the list.`);
    setNote(`${s.ticker} added at the top.`);
    setRows((old) => [{ ticker: s.ticker, sign: 1, weight: "5", was: null }, ...old]);
  };
  return <>
    <section className="band"><div className="inner">
      <h2>Your version</h2>
      <p className="mt-3 max-w-2xl">Change weights, drop stocks or add new ones. Anything you don’t assign goes into the S&amp;P 500 fund.</p>
      <form action={action} onReset={(e) => e.preventDefault()} className="mt-8 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <input type="hidden" name="mix" value={JSON.stringify(rows.map((x) => ({ ticker: x.ticker, sign: x.sign, weight: +((Number(x.weight) || 0) / 100).toFixed(6) })))} />
        <div className="min-w-0">
          <table><thead><tr><th scope="col">Stock</th><th scope="col">Call</th><th scope="col" className="w-28">Weight, %</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{rows.map((x, i) => <tr key={`${x.ticker} ${x.sign} ${x.was === null ? "new" : ""}`} className="[&_td]:align-middle">
              <td>{x.ticker}<span className="block">{x.was === null ? "New" : `Now ${x.was.toFixed(1)}%`}</span></td>
              <td>{x.was === null ? <select aria-label={`Call on ${x.ticker}`} className="field !mt-0 !w-28 !py-2" value={x.sign} onChange={(e) => change(i, { sign: e.target.value === "-1" ? -1 : 1 })}><option value={1}>Long</option><option value={-1}>Short</option></select> : x.sign < 0 ? "Short" : "Long"}</td>
              <td><input aria-label={`Weight of ${x.ticker}, percent`} className="field !mt-0 !py-2" type="number" inputMode="decimal" min={0.1} max={100} step="any" required value={x.weight} onChange={(e) => change(i, { weight: e.target.value })} /></td>
              <td className="text-right"><button type="button" className="cursor-pointer py-2 underline underline-offset-4" aria-label={`Remove ${x.ticker}`} onClick={() => setRows((old) => old.filter((_, k) => k !== i))}>Remove</button></td>
            </tr>)}
              <tr><td colSpan={2}>S&amp;P 500 fund (SPY)</td><td className="font-medium">{over ? "0" : text(rest)}</td><td /></tr></tbody></table>
        </div>
        <div className="space-y-6">
          <div><StockSearch label="Add a stock" onPick={add} /><p role="status" className="mt-2 font-sans text-small empty:hidden">{note}</p></div>
          <label className="label">Why this is better<textarea className="field" name="reason" rows={6} maxLength={2000} defaultValue={reason} placeholder="What was wrong with the portfolio, and how your changes fix it" /></label>
          <p role="alert" className="empty:hidden">{over ? `Your weights add up to ${text(sum)}%. Take off ${text(-rest)}%.` : state.problem}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <button className="button" disabled={busy || over}>{busy ? "Working" : "See the result"}</button>
            <button name="send" value="1" className="cursor-pointer py-2 font-sans font-medium underline underline-offset-4" disabled={busy || over}>{entered || state.sent ? "Replace my entry" : "Send it in"}</button>
            <button type="button" className="cursor-pointer py-2 font-sans underline underline-offset-4" onClick={() => { setRows(start); setNote(""); }}>Start over</button>
          </div>
          {state.sent && !state.problem && <p role="status">Sent. It’s measured with real prices from the next trading day. Replacing it starts that over.</p>}
        </div>
      </form>
    </div></section>
    {r && <section ref={shown} className="band bg-stone" aria-labelledby="result-title"><div className="inner">
      <h2 id="result-title">The past year, from {date(r.from)}</h2>
      <p className="mt-3 max-w-3xl">Both portfolios, bought at today’s weights a year ago and left alone. Picking last year’s winners makes this look good, so the real test is what happens after you send it in.{r.short && ` ${r.short} only has prices from ${date(r.from)}, which shortens the comparison.`}</p>
      {r.days.length > 4 && <FundChart days={r.days} bench="S&P 500" name={r.name} extra={{ name: "Yours", from: 0, values: r.yours }} />}
      {r.columns && <MetricsTable columns={r.columns} />}
      <h3 className="mt-12 text-h3">Industries, before and after</h3>
      <Weights now={r.before} after={r.after} labels={[r.name, "Yours"]} />
    </div></section>}
  </>;
}
