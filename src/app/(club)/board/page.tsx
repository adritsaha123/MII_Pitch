import Link from "next/link";
import { redirect } from "next/navigation";
import { Head } from "@/components/head";
import { requireMember } from "@/lib/auth";
import { date } from "@/lib/format";
import { POSITIONS, type PositionName } from "@/lib/positions";
import { removeSeat } from "./actions";
import { SeatForm } from "./form";

const LINKS: Partial<Record<PositionName, [string, string][]>> = {
  investments: [["/fund/official", "Official portfolio"]],
  education: [["/resources", "Resources"], ["/fund/challenge", "Challenge entries"]],
};
export default async function Board() {
  const { db, admin, seats, holds } = await requireMember();
  if (!admin && !seats.length) redirect("/");
  const names = Object.keys(POSITIONS) as PositionName[];
  const { data, error } = admin ? await db.from("board_seats").select("position, email, added_at").order("email") : { data: [], error: null };
  if (error) throw new Error("Board positions could not be loaded");
  return <>
    <Head title="Board"><p className="mt-5 max-w-2xl text-lead">{admin ? "Give each position to the person who holds it. They see only the pages for their own job." : `You’re signed in as ${seats.map((s) => POSITIONS[s].title).join(" and ")}.`}</p></Head>
    <section className="band"><div className="inner">
      <ul className="max-w-4xl">{names.filter(holds).map((p) => (
        <li key={p} className="grid gap-x-8 gap-y-2 border-b border-stone py-6 sm:grid-cols-[14rem_1fr]">
          <h2 className="text-h3">{POSITIONS[p].title}</h2>
          <div><p>{POSITIONS[p].does}{!POSITIONS[p].ready && ". This page isn’t built yet."}</p>
            {LINKS[p] && <p className="mt-1 flex flex-wrap gap-x-6">{LINKS[p].map(([href, text]) => <Link key={href} href={href} className="py-2">{text}</Link>)}</p>}
            {data.filter((s) => s.position === p).map((s) => (
              <form key={s.email} action={removeSeat} className="mt-1 font-sans text-small wrap-anywhere"><input type="hidden" name="position" value={p} /><input type="hidden" name="email" value={s.email} />
                {s.email}, since {date(s.added_at)} <button className="ml-2 cursor-pointer py-2 underline underline-offset-4" aria-label={`Remove ${s.email} as ${POSITIONS[p].title}`}>Remove</button></form>))}
          </div>
        </li>))}</ul>
    </div></section>
    {admin && <section className="band bg-stone"><div className="inner"><h2>Give someone a position</h2>
      <p className="mt-3 max-w-2xl">Use the address they sign in with. It works even if they haven’t signed in yet. One person can hold several positions.</p><SeatForm /></div></section>}
  </>;
}
