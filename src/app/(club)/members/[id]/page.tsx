import { notFound } from "next/navigation";
import { z } from "zod";
import { Head } from "@/components/head";
import { DetailsForm } from "@/components/details";
import { LinkedIn } from "@/components/linkedin";
import { Facts, headline, loadRecord, RecordTables } from "@/components/record";
import { requireMember } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/server";
import { unlinkName } from "../../me/actions";

export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const { db, admin } = await requireMember();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const data = await loadRecord(db, id);
  if (!data) notFound();
  // Only an admin may see which account uses a name.
  const { data: account } = admin ? await serviceClient().from("profiles").select("email").eq("member_id", id).maybeSingle() : { data: null };
  return <>
    <Head title={data.name}><p className="mt-5 max-w-3xl text-lead">{headline(data, data.name.split(" ")[0])}</p><Facts details={data.details} /><LinkedIn name={data.name} url={data.details.linkedin} className="mt-4 -ml-2.5" /></Head>
    <section className="band"><div className="inner">
      <RecordTables data={data} yours="These pitches" />
      {account && <form action={unlinkName} className="mt-10"><input type="hidden" name="member" value={id} /><input type="hidden" name="back" value="member" />Linked to {account.email}. <button className="cursor-pointer py-2 underline underline-offset-4">Unlink</button></form>}
    </div></section>
    {admin && <section className="band bg-stone"><div className="inner"><h2>Edit details</h2><p className="mt-3 max-w-2xl">Members see this in the directory. Leave anything empty to keep it out. Until graduation, a workplace shows as “Incoming at”, so list only what comes next.</p><DetailsForm member={id} now={data.details} /></div></section>}
  </>;
}
