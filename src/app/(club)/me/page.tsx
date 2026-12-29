import Link from "next/link";
import { Head } from "@/components/head";
import { DetailsForm } from "@/components/details";
import { Facts, headline, loadRecord, RecordTables } from "@/components/record";
import { requireMember } from "@/lib/auth";
import { unlinkName } from "./actions";
import { NameForm } from "./form";

export default async function MyPitches() {
  const { db, member } = await requireMember();
  const data = member ? await loadRecord(db, member) : null;
  if (!data) {
    const { data: names, error } = await db.from("members").select("id, full_name, pitch_presenters!inner(pitch_id)").order("full_name");
    if (error) throw new Error("Names could not be loaded");
    return <>
      <Head title="My pitches"><p className="mt-5 max-w-2xl text-lead">Pick your name once. After that, every pitch you presented shows up here, measured against the club and the market.</p></Head>
      <section className="band"><div className="inner"><NameForm names={names.map(({ id, full_name }) => ({ id, full_name }))} />
        <p className="mt-8 max-w-xl">Not on the list? A name appears once a pitch it presented is in the record. <Link href="/upload">Upload a deck</Link></p></div></section>
    </>;
  }
  return <>
    <Head title="My pitches"><p className="mt-5 max-w-3xl text-lead">{headline(data, "You")}</p><Facts details={data.details} /></Head>
    <section className="band"><div className="inner">
      <RecordTables data={data} yours="Your pitches" />
      <form action={unlinkName} className="mt-10"><input type="hidden" name="member" value={member!} />Showing pitches by {data.name}. <button className="cursor-pointer py-2 underline underline-offset-4">Not you?</button></form>
    </div></section>
    <section className="band bg-stone"><div className="inner"><h2>Your details</h2><p className="mt-3 max-w-2xl">Members see this in the directory. Leave anything empty to keep it out. Until graduation, a workplace shows as “Incoming at”, so list only what comes next.</p><DetailsForm member={member!} now={data.details} /></div></section>
  </>;
}
