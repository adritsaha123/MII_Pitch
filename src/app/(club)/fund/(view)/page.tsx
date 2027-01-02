import Link from "next/link";
import { Choice } from "@/components/choice";
import { Head } from "@/components/head";
import { MetricsTable } from "@/components/metrics";
import { FundBoard } from "@/components/fund-board";
import { requireMember } from "@/lib/auth";
import { findStock, indexes, loadClub } from "@/lib/club";
import { call, date } from "@/lib/format";
import { between, INDEXES, metrics, moves, running, slices, type Index, type Position } from "@/lib/fund";
import { percent, share } from "@/lib/performance";
import { FundChart, type Day } from "@/components/fund-chart";
import { FundNav } from "@/components/fund-nav";
import { TryForm, TryResult, work, type Asked } from "./try";

type Query = { end?: string; who?: string; vs?: string };
const ASKED = ["when", "ticker", "call", "weight", "date"] as const;

/** Calendar-year returns for the fund and each index. The first and last years are partial and say so. */
function byYear(days: string[], lines: number[][]) {
  const last = new Map(days.map((d, i) => [d.slice(0, 4), i]));
  let before = 0;
  return [...last].map(([year, i], k) => {
    const short = (d: string) => date(d).replace(/, \d+$/, "");
    const row = { year: k === 0 ? `${year}, from ${short(days[0])}` : i === days.length - 1 ? `${year}, to ${short(days[i])}` : year, returns: lines.map((l) => (1 + l[i]) / (1 + l[before]) - 1) };
    before = i;
    return row;
  }).reverse();
}

export default async function FundPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { admin } = await requireMember();
  const q: Record<string, string> = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, [v ?? ""].flat()[0].slice(0, 40)]));
  const asked: Asked = Object.fromEntries(ASKED.flatMap((k) => (q[k] === undefined ? [] : [[k, q[k]]])));
  const now = { end: q.end === "hold" ? "hold" : "sell", who: q.who === "team" ? "team" : "all", vs: q.vs === "QQQ" || q.vs === "IWM" ? q.vs : "SPY" } as { end: string; who: string; vs: Index };
  const link = (change: Partial<Query>) => `/fund?${new URLSearchParams({ ...asked, ...now, ...change })}`;
  const club = await loadClub({ hold: now.end === "hold", team: now.who === "team" });
  const { book, run, positions } = club, last = book.days.length - 1;
  const bar = admin && <p className="mt-10"><Link href="/fund/holdings">Change what the fund holds</Link></p>;
  if (run.returns.length < 60) return <><Head title="Club fund"><FundNav at="/fund" /><p className="mt-3 text-lead">Too few pitches count toward the fund to measure it.</p></Head><section className="band"><div className="inner"><p><Link href="/fund">Show every pitch</Link></p>{bar}</div></section></>;

  // The first day is the starting line, so it earns nothing for the indexes either.
  const days = book.days.slice(run.start), daily = (t: string) => [0, ...moves(book.series[t]).slice(run.start + 1)];
  const safe = daily("BIL"), market = daily("SPY"), fund = running(run.returns), lines = indexes.map((i) => running(daily(i)));
  const cut = (r: number[]) => r.slice(1);
  const columns = [["Club fund", metrics(cut(run.returns), cut(safe), cut(market))] as const, ...indexes.map((i) => [INDEXES[i], metrics(cut(daily(i)), cut(safe), cut(market))] as const)];
  const picked = lines[indexes.indexOf(now.vs)];
  const chart: Day[] = days.map((d, i) => [d, +fund[i].toFixed(5), +picked[i].toFixed(5), run.count[i]]);
  const spare = club.mix.find((m) => m.ticker === "SPY")?.weight ?? 0;
  const held = [...club.now].sort((a, b) => b.weight - a.weight || a.position.ticker.localeCompare(b.position.ticker));

  const years = byYear(days, [fund, ...lines]), gain = (p: Position) => (between(book.series[p.ticker], p.from, last) ?? 0) * p.sign;

  const stock = asked.ticker ? await findStock(book, asked.ticker) : null;
  if (stock) asked.ticker = stock.ticker;
  const trial = stock?.series ? { ...club, book: { ...book, series: { ...book.series, [stock.ticker]: stock.series } } } : club;
  const result = asked.ticker === undefined ? null
    : stock && !stock.series ? { problem: `Prices for ${stock.ticker} are being updated. Try again in a few minutes.` }
    : work(trial, asked.when !== "now", { ...q, ticker: stock?.ticker ?? "" });
  if (result && !("problem" in result) && stock?.through) result.note += ` The newest price for ${stock.ticker} is from ${date(stock.through)}.`;

  return <>
    <Head title="Club fund"><FundNav at="/fund" />
      <p className="mt-5 max-w-2xl text-lead">Every measured pitch, run as one portfolio since {date(days[0])}.</p>
      <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-8 md:grid-cols-4">{columns.map(([name, m]) => <div key={name} className="border-t border-white pt-3"><dt className="label">{name}</dt><dd className="mt-2 text-figure">{percent(m.total)}</dd></div>)}</dl>
    </Head>
    <section className="band"><div className="inner grid gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1fr)_21rem]"><div className="min-w-0">
      <div className="flex flex-wrap gap-x-12 gap-y-4">
        <Choice label="Compare with" options={indexes.map((i) => ({ text: INDEXES[i], href: link({ vs: i }), on: now.vs === i }))} />
        <Choice label="When a pitch’s horizon ends" options={[{ text: "Sell", href: link({ end: "sell" }), on: now.end === "sell" }, { text: "Hold all", href: link({ end: "hold" }), on: now.end === "hold" }]} />
        <Choice label="Pitches" options={[{ text: "All", href: link({ who: "all" }), on: now.who === "all" }, { text: "Team only", href: link({ who: "team" }), on: now.who === "team" }]} />
      </div>
      <div id="chart"><FundChart days={chart} bench={INDEXES[now.vs]} extra={result && !("problem" in result) ? { name: `With ${result.ticker}`, ...result.line } : null} /></div>
      <p className="mt-4 max-w-3xl">A model, not the club’s brokerage account. Each of the {positions.length} measured pitches is bought at 5% of the fund on the day it was pitched, then left alone{now.end === "sell" && " until its horizon ends"}, so its weight grows or shrinks with its price. The rest sits in the S&amp;P 500. A short earns the opposite of its stock. Dividends count and trading costs don’t.</p>
    </div>
      <TryForm club={club} stock={stock && { ticker: stock.ticker, name: stock.name }} q={asked} keep={now} result={result} />
    </div></section>
    {result && !("problem" in result) && <TryResult club={trial} q={asked} result={result} />}
    <FundBoard years={years.map((r) => ({ year: r.year, fund: r.returns[0], bench: r.returns[1 + indexes.indexOf(now.vs)] })).reverse()} bench={INDEXES[now.vs]}
      fund={columns[0][1]} rival={columns[1 + indexes.indexOf(now.vs)][1]} stocks={new Set(held.map((h) => h.position.ticker)).size}
      slices={slices(club.mix, (t) => club.sectors.get(t) ?? "Not sorted yet")} pitches={held.map(({ position: p }) => ({ id: p.id, ticker: p.ticker, name: club.names.get(p.id)!, gain: gain(p) }))}
      rows={[
        ["All seven risk measures", <MetricsTable key="risk" columns={columns.map(([k, m]) => [k, m])} />],
        [`All ${held.length} holdings`, <div key="held" className="overflow-x-auto" tabIndex={0} role="region" aria-label="Holdings"><table className="tight max-w-5xl">
          <thead><tr><th scope="col">Stock</th><th scope="col">Call</th><th scope="col" className="max-md:hidden">Industry</th><th scope="col" className="max-md:hidden">Added</th><th scope="col">Weight</th><th scope="col">Return</th></tr></thead>
          <tbody>{held.map(({ position: p, weight }) => { const added = date(book.days[p.from]); return (
            <tr key={p.id}><td><Link prefetch={false} href={`/pitches/${p.id}`}>{p.ticker}</Link><span className="mt-1 block md:hidden">{added}</span></td><td>{call(p.sign < 0 ? "short" : "long")}</td><td className="max-md:hidden">{club.sectors.get(p.ticker) ?? "Not sorted yet"}</td><td className="max-md:hidden">{added}</td><td>{share(weight)}</td><td>{percent(gain(p))}</td></tr>); })}
            {spare > 0.0005 && <tr><td>S&amp;P 500 fund (SPY)</td><td>Long</td><td className="max-md:hidden" /><td className="max-md:hidden" /><td>{share(spare)}</td><td /></tr>}</tbody>
        </table></div>],
        ["Every year, every index", <div key="years" className="overflow-x-auto" tabIndex={0} role="region" aria-label="Return by year"><table className="tight max-w-5xl">
          <thead><tr><th scope="col">Year</th>{columns.map(([k]) => <th key={k} scope="col" className="text-right">{k}</th>)}</tr></thead>
          <tbody>{years.map((r) => <tr key={r.year}><td>{r.year}</td>{r.returns.map((x, i) => <td key={i} className={`text-right ${i ? "" : "font-medium"}`}>{percent(x)}</td>)}</tr>)}</tbody>
        </table></div>],
      ]}>
      <p className="mt-4 max-w-3xl font-sans text-[0.8125rem] text-white/75">After the close on {date(book.days[last])}. Returns count from the day of each pitch, and a short gains when its stock falls.</p>
      {bar}
    </FundBoard>
  </>;
}
