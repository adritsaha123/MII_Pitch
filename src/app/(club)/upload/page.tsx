import Link from "next/link";
import { Head } from "@/components/head";
import { requireMember } from "@/lib/auth";
import { Uploader } from "./uploader";

// Reading a large deck can take a while.
export const maxDuration = 60;

export default async function UploadPage() {
  const { db, id } = await requireMember();
  const { data, error } = await db.from("decks").select("id, original_name, grade, kind, status, pitch_id, review_flags(reason, resolved_at)")
    .eq("uploaded_by", id).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("Your uploads could not be loaded");
  return (
    <><Head title="Upload decks">
      <p className="mt-5 max-w-2xl text-lead">Each deck is graded on how clearly it states its details, not on the pitch itself. An A or B goes into the record right away. Anything lower waits for an admin to check.</p></Head>
    <section className="band"><div className="inner">
      <p className="max-w-2xl">C or D means some details are missing or unclear, and F means it may not be a full pitch deck. Waiting isn’t a rejection.</p>
      <Uploader today={new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })} />
      <h2 className="mt-12">To get an A or B, show this on the cover</h2>
      <ul className="mt-2 list-disc pl-5">
        <li>The exchange and ticker, such as “NYSE: TWLO”</li>
        <li>“Recommendation: Long” or “Recommendation: Short”</li>
        <li>“Presented by” and everyone’s full name</li>
        <li>The pitch date, or enter it when you upload</li>
      </ul>
      {data.length > 0 && <>
        <h2 className="mt-12">Your uploads</h2>
        <table className="mt-4 max-w-3xl">
          <thead><tr><th scope="col">Deck</th><th scope="col">Grade</th><th scope="col">Status</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.id}>
            <td className="wrap-anywhere"><a href={`/decks/${d.id}`}>{d.original_name}</a></td><td>{d.grade}</td>
            <td>{d.pitch_id ? <Link href={`/pitches/${d.pitch_id}`}>{d.kind === "draft" ? "Added to an existing pitch" : "In the record"}</Link> : d.status === "needs_review" ? <>Waiting for an admin<ul className="mt-1 list-disc pl-5">{d.review_flags.filter((f) => !f.resolved_at).map((f) => <li key={f.reason}>{f.reason}</li>)}</ul></> : "Not added"}</td>
          </tr>)}</tbody>
        </table>
      </>}
    </div></section></>
  );
}
