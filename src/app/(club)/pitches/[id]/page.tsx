import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Head } from "@/components/head";
import { rivals } from "@/components/record";
import { requireMember } from "@/lib/auth";
import { loadClub } from "@/lib/club";
import { call, date, horizon } from "@/lib/format";
import { FIELDS, measured, missing, percent, sentence, type Performance } from "@/lib/performance";

export default async function Pitch({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireMember();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [{ data: p }, { data: perf }] = await Promise.all([
    db.from("pitches").select("*, pitch_presenters(members(id, full_name)), decks(id, kind, original_name)").eq("id", id).maybeSingle(),
    db.from("pitch_performance").select(FIELDS).eq("pitch_id", id).maybeSingle<Performance>(),
  ]);
  if (!p) notFound();
  const against = perf && measured(perf) ? rivals(await loadClub(), perf) : null;
  const people = p.pitch_presenters.map((x: { members: { id: string; full_name: string } }) => x.members)
    .sort((a: { full_name: string }, b: { full_name: string }) => a.full_name.localeCompare(b.full_name));
  const facts = [
    ["Call", call(p.direction)], ["Exchange", p.exchange ?? "Not confirmed"],
    ["Pitched", date(p.pitched_on) + (p.date_source === "file" ? " (estimated from the file’s date)" : p.date_source === "estimated" ? " (estimated)" : p.date_source === "uploader" ? " (given by the uploader)" : "")],
    ["Horizon", horizon(p)], ["Type", p.kind === "freshman" ? "Freshman project" : "Team pitch"],
  ];
  return (
    <><Head title={p.ticker ?? p.company ?? "Unidentified stock"}>
        {p.company && p.ticker && <p className="mt-1 text-lead">{p.company}</p>}
        <p className="mt-6 max-w-3xl text-lead">{perf && measured(perf) ? sentence(perf, p.direction) : missing(p)}</p></Head>
    <section className="band">
      <div className="inner">
        {perf && measured(perf) && against && <div className="mb-16">
              <dl className="grid grid-cols-2 gap-x-8 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">{[["This pitch", perf.pitch_return] as const, ...against].map(([name, value]) => <div key={name} className="border-t border-black pt-3"><dt className="label">{name}</dt><dd className="mt-2 text-h2">{percent(value)}</dd></div>)}</dl>
              <p className="mt-8 max-w-3xl">Measured from the close on {date(perf.entry_day)} to {date(perf.exit_day)}, dividends included. The club fund and the indexes cover the same days.{p.direction === "short" && " A short gains when the stock falls."}</p></div>}
        <dl className="grid max-w-3xl gap-x-10 gap-y-5 sm:grid-cols-2">
          {facts.map(([k, v]) => <div key={k}><dt className="label">{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <h2 className="mt-14">Presenters</h2>
        {people.length ? <ul className="mt-2">{people.map((m: { id: string; full_name: string }) => <li key={m.id}><Link href={`/members/${m.id}`}>{m.full_name}</Link></li>)}</ul> : <p className="mt-2">Not confirmed</p>}
        <h2 className="mt-14">{p.decks.length ? "Files" : "Source"}</h2>
        {p.source && <p className="mt-2 max-w-3xl">{p.source}{!p.decks.length && " The pitch deck itself isn’t in the archive."}</p>}
        <ul className="mt-2">{p.decks.map((d: { id: string; kind: string; original_name: string }) => (
          <li key={d.id}><a className="break-words" href={`/decks/${d.id}`}>{d.original_name.split("/").pop()}</a>{d.kind === "update" ? ", later review" : d.kind === "draft" && ", another version"}</li>
        ))}</ul>
      </div>
    </section></>
  );
}
