import Link from "next/link";
import { Head } from "@/components/head";
import { MembersNav } from "@/components/members-nav";
import { requireMember } from "@/lib/auth";
import { priceBook } from "@/lib/club";
import { date } from "@/lib/format";
import { FIELDS, measured, type Performance } from "@/lib/performance";
import { LEAST_PITCHES, monthEnds, score, track, type Leg } from "@/lib/ranking";
import { Ranking, type Person } from "./ranking";

type Row = { id: string; full_name: string; pitch_presenters: { pitches: { id: string; ticker: string | null; direction: string | null } }[] };

export default async function RankingPage() {
  const { db, member } = await requireMember();
  const [book, members, perf] = await Promise.all([
    priceBook(), db.from("members").select("id, full_name, pitch_presenters!inner(pitches(id, ticker, direction))"), db.from("pitch_performance").select(FIELDS),
  ]);
  if (members.error || perf.error) throw new Error("The ranking could not be loaded");
  const results = new Map((perf.data as Performance[]).filter(measured).map((p) => [p.pitch_id, p]));
  const where = new Map(book.days.map((d, i) => [d, i])), marks = monthEnds(book.days), round = (n: number) => +n.toFixed(4);
  const counted = (members.data as unknown as Row[]).map((m) => ({ id: m.id, name: m.full_name, pitches: m.pitch_presenters.map((x) => x.pitches).filter((p) => results.has(p.id)) })).filter((m) => m.pitches.length);
  const people = counted.filter((m) => m.pitches.length >= LEAST_PITCHES).map((m): Person => {
    const legs = m.pitches.flatMap((p): Leg[] => {
      const r = results.get(p.id)!, from = where.get(r.entry_day!), to = where.get(r.exit_day!), stock = book.series[p.ticker ?? ""];
      return stock && from !== undefined && to !== undefined ? [{ stock, market: book.series.SPY, sign: p.direction === "short" ? -1 : 1, from, to }] : [];
    });
    const lead = track(legs, marks, "lead"), gain = track(legs, marks, "gain");
    return { id: m.id, name: m.name, ...score(m.pitches.map((p) => ({ gain: results.get(p.id)!.pitch_return!, market: results.get(p.id)!.sp500_return! }))), start: lead.start, lines: { lead: lead.values.map(round), gain: gain.values.map(round) } };
  });
  // Everyone's first month has nothing in it before the earliest pitch, so the chart begins there.
  const first = Math.min(marks.length - 1, ...people.map((p) => p.start)), few = counted.length - people.length;
  return <>
    <Head title="Member ranking"><MembersNav at="/members/ranking" />
      <p className="mt-3 max-w-2xl text-lead">Whose pitches have done best, and how they got there.</p>
    </Head>
    {people.length ? <Ranking people={people.map((p) => ({ ...p, start: p.start - first }))} days={marks.slice(first).map((i) => book.days[i])} me={member} />
      : <section className="band"><div className="inner"><p>Nobody has {LEAST_PITCHES} measured pitches yet. <Link href="/members">See the directory</Link></p></div></section>}
    <section className="band bg-stone"><div className="inner max-w-7xl"><h2>How the ranking works</h2>
      <div className="mt-4 grid max-w-5xl gap-x-12 gap-y-4 md:grid-cols-2">
        <p>Each pitch is measured from the day it was pitched to the end of its horizon, or to {date(book.days.at(-1)!)} if it is still open. The S&amp;P 500 is measured over the same days, so pitching in a good year for the market doesn’t help. Every pitch counts the same, and a short gains when its stock falls.</p>
        <p>Ranking needs at least {LEAST_PITCHES} measured pitches, so one lucky stock can’t win it.{few > 0 && ` ${few} ${few === 1 ? "person has" : "people have"} fewer and ${few === 1 ? "isn’t" : "aren’t"} listed.`} Everyone on a team gets the team’s result. Only credited presenters count, and some older decks don’t name theirs.</p>
      </div>
    </div></section>
  </>;
}
