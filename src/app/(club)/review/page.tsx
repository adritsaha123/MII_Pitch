import Link from "next/link";
import { Head } from "@/components/head";
import { requireAdmin } from "@/lib/auth";

const LABELS: Record<string, string> = { ticker: "ticker", exchange: "exchange", direction: "long or short", presenters: "presenters", date: "date", pitch: "no matching pitch", version: "which draft is final" };

const source = (name: string) => (name.includes("/") ? name.split("/")[0].replace(" - Copy", "") : "Member upload");

export default async function Review({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { db } = await requireAdmin();
  const { data, error } = await db.from("decks").select("id, original_name, review_flags!inner(field)").is("review_flags.resolved_at", null).order("original_name");
  if (error) throw new Error("The review list could not be loaded");
  return (
    <><Head title="Review">
      <p role="status" className="mt-3 text-lead">{(await searchParams).saved ? "Done. " : ""}{data.length ? `${data.length} decks have details to check.` : "Every deck has been checked."}</p></Head>
    <section className="band"><div className="inner">
      <p><Link href="/review/activity">See sign-ins, uploads and errors</Link></p>
      {data.length > 0 && <div className="mt-6 overflow-x-auto"><table>
        <thead><tr><th scope="col">Deck</th><th scope="col" className="max-md:hidden">Source</th><th scope="col">To check</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.id}><td className="wrap-anywhere"><Link href={`/review/${d.id}`}>{d.original_name.split("/").pop()}</Link><span className="mt-1 block md:hidden">{source(d.original_name)}</span></td><td className="max-md:hidden">{source(d.original_name)}</td><td>{d.review_flags.map((f) => LABELS[f.field] ?? f.field).join(", ")}</td></tr>)}</tbody>
      </table></div>}
    </div></section></>
  );
}
