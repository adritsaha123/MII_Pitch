import Link from "next/link";
import { FundChart, type Day } from "@/components/fund-chart";
import { FundNav } from "@/components/fund-nav";
import { Head } from "@/components/head";
import { MetricsTable } from "@/components/metrics";
import { Weights } from "@/components/weights";
import { requireMember } from "@/lib/auth";
import { loadSectors } from "@/lib/club";
import { call, date } from "@/lib/format";
import { between, byIndustry, INDEXES, metrics, moves, running } from "@/lib/fund";
import { loadOfficial } from "@/lib/official";
import { percent, share } from "@/lib/performance";
import { LEAST } from "@/lib/portfolio";
import { BuyForm, SellForm } from "./form";

export default async function OfficialPage() {
  const { holds } = await requireMember();
  const mine = holds("investments"), [{ rows, book, positions, waiting, run, mix }, sectors] = await Promise.all([loadOfficial(), loadSectors()]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }), last = book.days.length - 1;
  const daily = (t: string) => [0, ...moves(book.series[t]).slice(run.start + 1)], cut = (r: number[]) => r.slice(1);
  const days = book.days.slice(run.start), line = running(run.returns), market = running(daily("SPY"));
  const chart: Day[] = days.map((d, i) => [d, +line[i].toFixed(5), +market[i].toFixed(5), run.count[i]]);
  const place = new Map(positions.map((p) => [p.id, p])), weight = new Map(run.held.map((h) => [h.position.id, h.weight]));
  const open = rows.filter((r) => weight.has(r.id) || waiting.includes(r.id)), closed = rows.filter((r) => !open.includes(r));
  const spare = mix.find((m) => m.ticker === "SPY")?.weight ?? 1;
  const gain = (id: string) => { const p = place.get(id); return p ? percent((between(book.series[p.ticker], p.from, p.to) ?? 0) * p.sign) : "Waiting for a price"; };
  return <>
    <Head title="Official portfolio"><FundNav at="/fund/official" />
      <p className="mt-5 max-w-2xl text-lead">{rows.length ? "What the club actually holds. Only VP Investments can change it." : "VP Investments hasn’t added anything yet."}</p>
      {days.length > 1 && <dl className="mt-10 grid max-w-3xl grid-cols-2 gap-x-8 gap-y-8">{[["Official portfolio", line], ["S&P 500", market]].map(([k, v]) => <div key={k as string} className="border-t border-white pt-3"><dt className="label">{k as string}, since {date(days[0])}</dt><dd className="mt-2 text-figure">{percent((v as number[]).at(-1)!)}</dd></div>)}</dl>}
    </Head>
    {!rows.length && !mine && <section className="band"><div className="inner"><p className="max-w-2xl">Until then, <Link href="/fund">the fund of every pitch</Link> shows how the club’s ideas have done together.</p></div></section>}
    {rows.length > 0 && <section className="band"><div className="inner">
      {days.length > 4 && <><FundChart days={chart} bench={INDEXES.SPY} name="Official portfolio" />
        <p className="mt-4 mb-14 max-w-3xl">Each stock is bought at its listed weight and then moves with its price. Whatever isn’t in a stock counts as the S&amp;P 500. Dividends count and trading costs don’t.</p></>}
      <h2>Holdings</h2>
      <div className="mt-4 overflow-x-auto"><table className="max-w-5xl">
        <thead><tr><th scope="col">Stock</th><th scope="col">Call</th><th scope="col">Weight</th><th scope="col">Return</th>{mine && <th scope="col"><span className="sr-only">Change</span></th>}</tr></thead>
        <tbody>{open.map((r) => <tr key={r.id}><td>{r.ticker}<span className="mt-1 block max-w-md font-normal">{date(r.bought_on)}{r.note && `. ${r.note}`}</span></td><td>{call(r.direction)}</td><td>{share(weight.get(r.id) ?? r.weight)}</td><td>{gain(r.id)}</td>{mine && <td><SellForm id={r.id} ticker={r.ticker} today={today} sold={!!r.sold_on} /></td>}</tr>)}
          {spare > 0.0005 && <tr><td>S&amp;P 500 fund (SPY)</td><td>Long</td><td>{share(spare)}</td><td />{mine && <td />}</tr>}</tbody>
      </table></div>
      {closed.length > 0 && <><h2 className="mt-14">Sold</h2>
        <div className="mt-4 overflow-x-auto"><table className="max-w-5xl">
          <thead><tr><th scope="col">Stock</th><th scope="col">Call</th><th scope="col">Held</th><th scope="col">Return</th>{mine && <th scope="col"><span className="sr-only">Change</span></th>}</tr></thead>
          <tbody>{closed.map((r) => <tr key={r.id}><td>{r.ticker}</td><td>{call(r.direction)}</td><td>{date(r.bought_on)} to {date(r.sold_on ?? book.days[place.get(r.id)?.to ?? last])}</td><td>{gain(r.id)}</td>{mine && <td><SellForm id={r.id} ticker={r.ticker} today={today} sold={!!r.sold_on} /></td>}</tr>)}</tbody>
        </table></div></>}
      {days.length > LEAST && <><h2 className="mt-14">Risk and return</h2><MetricsTable columns={[["Official portfolio", metrics(cut(run.returns), cut(daily("BIL")), cut(daily("SPY")))], [INDEXES.SPY, metrics(cut(daily("SPY")), cut(daily("BIL")), cut(daily("SPY")))]]} /></>}
      {run.held.length > 0 && <><h2 className="mt-14">Industries</h2><Weights now={byIndustry(mix, (t) => sectors.get(t) ?? "No industry on file")} /></>}
    </div></section>}
    {mine && <section className="band bg-stone"><div className="inner"><h2>Add a stock</h2><p className="mt-3 max-w-2xl">Members see it right away. The money comes out of the S&amp;P 500 part of the portfolio.</p><BuyForm today={today} /></div></section>}
  </>;
}
