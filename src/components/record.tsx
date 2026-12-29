import Link from "next/link";
import type { requireMember } from "@/lib/auth";
import { fundBetween, indexes, loadClub, type Club } from "@/lib/club";
import type { Details } from "./details";
import { call, date, workplace } from "@/lib/format";
import { between, INDEXES } from "@/lib/fund";
import { FIELDS, measured, percent, record, shortResult, type Performance } from "@/lib/performance";

/** What the club fund and each index did between a pitch's own two dates. */
export function rivals(club: Club, p: Performance) {
  const [from, to] = [club.at(p.entry_day), club.at(p.exit_day)];
  if (from < 0 || to < 0) return null;
  return [["Club fund", fundBetween(club, from, to)] as const, ...indexes.map((i) => [INDEXES[i], between(club.book.series[i], from, to) ?? 0] as const)];
}
type Row = { id: string; ticker: string | null; company: string | null; direction: string | null; pitched_on: string | null };

/** One person's pitches against the club fund and the indexes. Used by My pitches and by every member page. */
export async function loadRecord(db: Awaited<ReturnType<typeof requireMember>>["db"], member: string) {
  const { data: m } = await db.from("members").select("full_name, class_year, major, workplace, work_when, linkedin, pitch_presenters(pitches(id, ticker, company, direction, pitched_on))").eq("id", member).maybeSingle();
  if (!m) return null;
  const rows = m.pitch_presenters.map((x) => x.pitches as unknown as Row).sort((a, b) => (b.pitched_on ?? "").localeCompare(a.pitched_on ?? ""));
  const [{ data, error }, club] = await Promise.all([db.from("pitch_performance").select(FIELDS).in("pitch_id", rows.map((r) => r.id)), loadClub()]);
  if (error) throw new Error("Returns could not be loaded");
  const details: Details = { class_year: m.class_year, major: m.major, workplace: m.workplace, work_when: m.work_when, linkedin: m.linkedin };
  return { name: m.full_name as string, details, rows, all: data as Performance[], club };
}
type Loaded = NonNullable<Awaited<ReturnType<typeof loadRecord>>>;

export function headline({ all }: Loaded, who: string) {
  const r = record(all);
  if (r) return `${who} beat the S&P 500 on ${r.beat} of ${r.count} closed ${r.count === 1 ? "pitch" : "pitches"}.`;
  return all.some(measured) ? "No pitch has reached the end of its horizon yet." : "No pitches have been measured yet.";
}
/** Workplace, major and class year on one line, leaving out what isn’t known. */
export function Facts({ details: d }: { details: Details }) {
  const facts = [d.workplace && [workplace(d), d.work_when].filter(Boolean).join(", "), d.major, d.class_year && `Class of ${d.class_year}`].filter(Boolean);
  return facts.length ? <ul className="mt-6 flex flex-wrap gap-x-10 gap-y-2 font-sans font-medium">{facts.map((f) => <li key={f}>{f}</li>)}</ul> : null;
}
export function RecordTables({ data: { rows, all, club }, yours }: { data: Loaded; yours: string }) {
  const perf = new Map(all.map((x) => [x.pitch_id, x]));
  const done = all.filter(measured).map((p) => ({ p, against: rivals(club, p) })).filter((x) => x.against), open = done.filter((x) => x.p.status === "open").length;
  const mean = (f: (x: (typeof done)[number]) => number) => done.reduce((n, x) => n + f(x), 0) / done.length;
  return <>
    {done.length > 0 && <>
      <h2>Average return</h2>
      <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {[[yours, mean((x) => x.p.pitch_return)] as const, ...done[0].against!.map(([name], i) => [name, mean((x) => x.against![i][1])] as const)].map(([name, value]) => <div key={name} className="border-t border-black pt-3"><dt className="label">{name}</dt><dd className="mt-2 text-h2">{percent(value)}</dd></div>)}
      </dl>
      <p className="mt-8 max-w-3xl">Across {done.length} measured {done.length === 1 ? "pitch" : "pitches"}{open > 0 && `, ${open} still open`}. The fund and the indexes are measured over each pitch’s own dates. A short gains when the stock falls.</p>
    </>}
    <h2 className={done.length ? "mt-16" : ""}>Pitches</h2>
    <div className="mt-4 overflow-x-auto"><table className="tight">
      <thead><tr><th scope="col">Stock</th><th scope="col" className="max-md:hidden">Pitched</th><th scope="col">Call</th><th scope="col">Return</th><th scope="col">Club fund</th><th scope="col">S&amp;P 500</th></tr></thead>
      <tbody>{rows.map((p) => { const x = perf.get(p.id), against = measured(x) ? rivals(club, x) : null; return (
        <tr key={p.id}><td><Link href={`/pitches/${p.id}`}>{p.ticker ?? p.company ?? "Unidentified stock"}</Link><span className="mt-1 block whitespace-nowrap md:hidden">{date(p.pitched_on)}</span></td><td className="whitespace-nowrap max-md:hidden">{date(p.pitched_on)}</td><td>{call(p.direction)}</td>
          <td>{shortResult(x)}</td><td>{against ? percent(against[0][1]) : ""}</td><td>{against ? percent(against[1][1]) : ""}</td></tr>); })}</tbody>
    </table></div>
  </>;
}
