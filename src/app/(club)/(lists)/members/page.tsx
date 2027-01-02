import Link from "next/link";
import { Choice } from "@/components/choice";
import { Head } from "@/components/head";
import { LinkedIn } from "@/components/linkedin";
import { MembersNav } from "@/components/members-nav";
import { requireMember } from "@/lib/auth";
import { workplace } from "@/lib/format";

type Person = { id: string; full_name: string; class_year: number | null; major: string | null; workplace: string | null; work_when: string | null; linkedin: string | null; pitch_presenters: { pitches: { ticker: string | null; company: string | null } }[] };
const surname = (n: string) => n.split(" ").slice(1).join(" ") || n;
const SORTS = { name: "Last name", year: "Class year", pitches: "Most pitches" };

export default async function Members({ searchParams }: { searchParams: Promise<{ q?: string | string[]; sort?: string }> }) {
  const { db } = await requireMember();
  const query = await searchParams, typed = [query.q ?? ""].flat()[0].trim().slice(0, 60), q = typed.toLowerCase();
  const sort = query.sort === "year" || query.sort === "pitches" ? query.sort : "name";
  const { data, error } = await db.from("members").select("id, full_name, class_year, major, workplace, work_when, linkedin, pitch_presenters!inner(pitches(ticker, company))");
  if (error) throw new Error("Members could not be loaded");
  const people = (data as unknown as Person[])
    .filter((m) => !q || [m.full_name, m.major, m.workplace, m.class_year].join(" ").toLowerCase().includes(q))
    .sort((a, b) => (sort === "year" ? (b.class_year ?? 0) - (a.class_year ?? 0) : sort === "pitches" ? b.pitch_presenters.length - a.pitch_presenters.length : 0)
      || surname(a.full_name).localeCompare(surname(b.full_name)) || a.full_name.localeCompare(b.full_name));
  const groups = new Map<string, Person[]>();
  for (const p of people) { const k = sort !== "year" ? "" : p.class_year ? `Class of ${p.class_year}` : "Class year not added"; groups.set(k, [...(groups.get(k) ?? []), p]); }
  return (
    <><Head title="Members"><MembersNav at="/members" />
      <p className="mt-3 max-w-2xl text-lead">Everyone who has presented a pitch, what they studied and where it took them.</p>
      <form className="mt-8 flex max-w-xl items-end gap-4">
        {sort !== "name" && <input type="hidden" name="sort" value={sort} />}
        <label className="label min-w-0 grow">Name, firm or major<input className="field" type="search" name="q" defaultValue={typed} maxLength={60} /></label>
        <button className="button px-5 py-3">Search</button>
      </form></Head>
    <section className="band"><div className="inner">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <p role="status">{people.length} {people.length === 1 ? "person" : "people"}{q && ` matching “${typed}”`}. <Link href="/me">Add or change your details</Link><span className="mt-2 block">A solid LinkedIn logo opens the person’s profile. A faded one searches LinkedIn for their name.</span></p>
        <Choice label="Sort by" options={Object.entries(SORTS).map(([k, text]) => ({ text, href: `/members?${new URLSearchParams({ ...(q && { q: typed }), sort: k })}`, on: sort === k }))} />
      </div>
      {people.length === 0 && <p className="mt-6">Try part of a name, or a company such as Evercore. <Link href="/members">See everyone</Link></p>}
      {[...groups].map(([name, list]) => <section key={name} className="mt-10">
        {name && <h2 className="mb-6">{name}</h2>}
        <ul className="grid grid-cols-2 gap-x-5 sm:grid-cols-3 md:gap-x-8 lg:grid-cols-5">{list.map((m) => (
          <li key={m.id} className="group relative border-t border-black pt-3 pb-9 font-sans text-small">
            <Link prefetch={false} href={`/members/${m.id}`} className="block pr-8 font-serif text-[1.5rem] leading-[1.15] no-underline group-hover:underline after:!inset-0 !static">{m.full_name}</Link>
            <LinkedIn name={m.full_name} url={m.linkedin} className="!absolute top-0.5 -right-2.5 z-10" />
            {m.workplace && <p className="mt-3 font-medium">{workplace(m)}{m.work_when && <span className="block font-normal">{m.work_when}</span>}</p>}
            {m.major && <p className="mt-2">{m.major}</p>}
            {m.class_year && sort !== "year" && <p className="mt-2">Class of {m.class_year}</p>}
            <p className="mt-3 text-charcoal/75">Pitched {tickers(m)}</p>
          </li>))}</ul>
      </section>)}
    </div></section></>
  );
}
function tickers(m: Person) {
  const all = [...new Set(m.pitch_presenters.map((x) => x.pitches.ticker ?? x.pitches.company ?? "an unidentified stock"))];
  return all.length > 4 ? `${all.slice(0, 3).join(", ")} and ${all.length - 3} more` : all.join(", ");
}
