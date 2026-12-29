import Link from "next/link";
import { Choice } from "@/components/choice";
import { Head } from "@/components/head";
import { requireAdmin } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/server";

const NAMES: Record<string, string> = { link_requested: "Sign-in link requested", sign_in: "Sign-in", sign_out: "Sign-out", upload: "Upload", holdings: "Holdings list", name_linked: "Name linked", name_unlinked: "Name unlinked", review: "Deck reviewed", details: "Details changed", board: "Board position", portfolio: "Official portfolio", resource: "Resource", challenge: "Challenge entry", error: "Server error" };
const KEEP_DAYS = 90;
export default async function Activity({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const problems = (await searchParams).show === "problems";
  const service = serviceClient();
  await service.from("events").delete().lt("at", new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString());
  let query = service.from("events").select("id, at, kind, ok, detail, profiles(email)").order("at", { ascending: false }).limit(200);
  if (problems) query = query.eq("ok", false);
  const { data, error } = await query;
  if (error) throw new Error("Activity could not be loaded");
  const time = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Detroit" });
  return <>
    <Head title="Activity"><p className="mt-5 max-w-2xl text-lead">The latest 200 sign-ins, uploads, changes and errors, kept for {KEEP_DAYS} days.</p></Head>
    <section className="band"><div className="inner">
      <Choice label="Show" options={[{ text: "Everything", href: "/review/activity", on: !problems }, { text: "Problems", href: "/review/activity?show=problems", on: problems }]} />
      {data.length ? <div className="mt-6 overflow-x-auto"><table>
        <thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col" className="max-md:hidden">Who</th></tr></thead>
        <tbody>{data.map((e) => { const who = (e.profiles as unknown as { email: string } | null)?.email ?? "Signed out"; return <tr key={e.id}><td className="whitespace-nowrap max-md:whitespace-normal">{time.format(new Date(e.at))}</td><td className="wrap-anywhere">{NAMES[e.kind] ?? e.kind}{!e.ok && ", failed"}{e.detail && <span className="mt-1 block">{e.detail}</span>}<span className="mt-1 block md:hidden">{who}</span></td><td className="wrap-anywhere max-md:hidden">{who}</td></tr>; })}</tbody>
      </table></div> : <p className="mt-6">Nothing has happened yet.</p>}
      <p className="mt-10"><Link href="/review">Back to review</Link></p>
    </div></section>
  </>;
}
