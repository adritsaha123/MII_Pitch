import Link from "next/link";
import { Head } from "@/components/head";
import { requireMember } from "@/lib/auth";
import { call, date, horizon } from "@/lib/format";
import { FIELDS, shortResult, type Performance } from "@/lib/performance";

export default async function Pitches({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { db } = await requireMember();
  const typed = [(await searchParams).q ?? ""].flat()[0].trim().slice(0, 60);
  const q = typed.toLowerCase();
  const { data, error } = await db.from("pitches")
    .select("id, company, ticker, direction, pitched_on, horizon_months, horizon_min_months, horizon_assumed, pitch_presenters(members(full_name))")
    .order("pitched_on", { ascending: false, nullsFirst: false });
  if (error) throw new Error("Pitches could not be loaded");
  const { data: all, error: failed } = await db.from("pitch_performance").select(FIELDS);
  if (failed) throw new Error("Returns could not be loaded");
  const perf = new Map((all as Performance[]).map((x) => [x.pitch_id, x]));
  const rows = data
    .map((p) => ({ ...p, people: p.pitch_presenters.map((x) => (x.members as unknown as { full_name: string }).full_name).sort() }))
    .filter((p) => !q || [p.ticker, p.company, ...p.people].join(" ").toLowerCase().includes(q));
  const years = [...Map.groupBy(rows, (p) => p.pitched_on?.slice(0, 4) ?? "Undated")];
  return (
    <><Head title="Pitches">
        <p className="mt-5 max-w-2xl text-lead">Every stock the club has pitched, who pitched it, and what happened next.</p>
        <form className="mt-8 flex max-w-xl items-end gap-4">
          <label className="label min-w-0 grow">Ticker, company or member
            <input className="field" type="search" name="q" defaultValue={typed} maxLength={60} />
          </label>
          <button className="button px-5 py-3">Search</button>
        </form></Head>
    <section className="band">
      <div className="inner">
        <p role="status">{rows.length} {rows.length === 1 ? "pitch" : "pitches"}{q && ` matching “${typed}”`}</p>
        {rows.length === 0 && q && <p className="mt-3">Try a ticker, or part of a member’s name. <Link href="/">See all pitches</Link></p>}
        {rows.length > 0 && <p className="mt-2 max-w-2xl">Returns are for the position, so a short gains when the stock falls.</p>}
        {years.map(([year, list]) => (
          <section key={year} className="mt-10 grid border-t border-black pt-4 md:mt-14 md:grid-cols-[11rem_1fr] md:gap-x-8">
            <h2 className={`${year === "Undated" ? "text-h2" : "text-figure"} md:sticky md:top-6 md:self-start`}>{year}</h2>
            <table className="mt-4 table-fixed md:mt-0">
              <thead className="sr-only"><tr><th scope="col">Stock</th><th scope="col">Presenters</th><th scope="col">Call</th><th scope="col">Return</th></tr></thead>
              <tbody>{list.map((p) => (
                <tr key={p.id} className="group relative [&_td]:py-4 first:[&_td]:pt-1">
                  <td className="md:w-[34%]"><Link href={`/pitches/${p.id}`} className="!static block font-serif text-h3 no-underline group-hover:underline after:!inset-0">{p.ticker ?? p.company ?? "Unidentified stock"}</Link>
                    {p.ticker && p.company && p.company !== p.ticker && <span className="mt-0.5 block">{p.company}</span>}
                    <span className="mt-2 block text-charcoal/75 md:hidden">{call(p.direction)}, {date(p.pitched_on)}<br />{p.people.join(", ") || "Presenters not confirmed"}</span></td>
                  <td className="pt-2 max-md:hidden">{p.people.join(", ") || "Not confirmed"}</td>
                  <td className="w-40 pt-2 max-md:hidden">{call(p.direction)}<span className="mt-0.5 block text-charcoal/75">{date(p.pitched_on)}</span></td>
                  <td className="w-28 pr-0 text-right md:w-36"><Return text={shortResult(perf.get(p.id))} /></td>
                </tr>
              ))}</tbody>
            </table>
          </section>
        ))}
      </div>
    </section></>
  );
}
/** Figures are set large; "Not measured" and the like stay small. */
function Return({ text }: { text: string }) {
  const figure = text.match(/^[+−-]?[\d.,]+%/)?.[0];
  return figure ? <><span className="font-serif text-h3">{figure}</span><span className="block text-charcoal/75">{text.slice(figure.length)}</span></> : <span className="block pt-2">{text}</span>;
}
