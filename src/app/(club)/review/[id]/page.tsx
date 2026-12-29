import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Head } from "@/components/head";
import { requireAdmin } from "@/lib/auth";
import { date } from "@/lib/format";
import { serviceClient } from "@/lib/supabase/server";
import { attach, dismiss } from "./actions";
import { ReviewForm } from "./form";

export default async function ReviewDeck({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { db } = await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: d } = await db.from("decks").select("id, original_name, pitch_id, grade, profiles(email), review_flags(field, reason, resolved_at), pitches(*, pitch_presenters(members(full_name)))").eq("id", id).maybeSingle();
  if (!d) notFound();
  const p = d.pitches as any;
  // Members can't read this column at all, so it is fetched only after the admin check above.
  const { data: notesRow } = await serviceClient().from("decks").select("extraction").eq("id", id).maybeSingle();
  const x = notesRow?.extraction ?? {};
  const people: string[] = p?.pitch_presenters?.length ? p.pitch_presenters.map((m: any) => m.members.full_name) : (x.presenters ?? []);
  const notes = Object.fromEntries(d.review_flags.filter((f) => !f.resolved_at).map((f) => [f.field, f.reason]));
  const root = /^[A-Z0-9\-]+/.exec(x.ticker ?? "")?.[0];
  const { data: twins } = !d.pitch_id && root
    ? await db.from("pitches").select("id, ticker, company, exchange, pitched_on, pitch_presenters(members(full_name))").or(`ticker.eq.${root},ticker.like.${root}.*`).order("pitched_on", { ascending: false, nullsFirst: false }).limit(20)
    : { data: [] };
  const assumed = p?.horizon_assumed ?? x.horizonAssumed ?? true;
  return (
    <><Head title={d.original_name.split("/").pop()}>
      <p role="status" className="mt-3">{(await searchParams).saved && "Done. Here is the next deck."}</p>
      <p className="mt-2 break-words">{d.grade ? `Grade ${d.grade}. Uploaded by ${(d.profiles as unknown as { email: string } | null)?.email ?? "a former member"}.` : d.original_name}</p>
      {(notes.pitch || notes.version) && <p className="mt-3 text-lead">{notes.pitch ?? notes.version}</p>}</Head>
    <section className="band"><div className="inner">
      <p><a href={`/decks/${d.id}`}>Download the deck</a></p>
      {!!twins?.length && <div className="mt-6 max-w-3xl">
        <h2>Is this another version of a pitch already here?</h2>
        <ul className="mt-2">{twins.map((t) => <li key={t.id} className="py-2"><form action={attach} className="flex flex-wrap items-baseline gap-x-5">
          <input type="hidden" name="id" value={d.id} /><input type="hidden" name="pitch" value={t.id} />
          <Link href={`/pitches/${t.id}`}>{[t.company, t.exchange ? `${t.exchange}: ${t.ticker}` : t.ticker, t.pitched_on ? date(t.pitched_on) : "date not confirmed"].filter(Boolean).join(", ")}</Link>
          <span>{(t.pitch_presenters as unknown as { members: { full_name: string } }[]).map((m) => m.members.full_name).join(", ") || "Presenters not confirmed"}</span>
          <button className="cursor-pointer py-1 underline underline-offset-4">Add this file to that pitch</button></form></li>)}</ul>
        <p className="mt-2">If not, saving the form below adds a new pitch.</p></div>}
      <ReviewForm key={d.id} id={d.id} notes={notes} values={{
        company: p?.company ?? "", ticker: p?.ticker ?? x.ticker ?? "", exchange: p?.exchange ?? x.exchange ?? "", direction: p?.direction ?? x.direction ?? "",
        pitched_on: p?.pitched_on ?? x.pitchedOn ?? "", horizon: assumed ? "" : String(p?.horizon_months ?? x.horizonMonths ?? ""), presenters: people.join("\n"),
      }} />
      {!d.pitch_id && <form action={dismiss} className="mt-10"><input type="hidden" name="id" value={d.id} /><button className="cursor-pointer underline underline-offset-4">Leave this file out of the record</button></form>}
    </div></section></>
  );
}
