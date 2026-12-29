import { FundNav } from "@/components/fund-nav";
import { Head } from "@/components/head";
import { requireMember } from "@/lib/auth";
import { date } from "@/lib/format";
import type { Mix } from "@/lib/fund";
import { startingMix, withStocks } from "@/lib/official";
import { percent } from "@/lib/performance";
import { changes, judge, since } from "@/lib/portfolio";
import { serviceClient } from "@/lib/supabase/server";
import { Builder, type Row } from "./builder";

const day = (at: string) => new Date(at).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
export default async function Challenge() {
  const { db, id, holds } = await requireMember();
  const lead = holds("education");
  // The database returns only a person's own entry unless they hold VP Education.
  const [start, { data, error }] = await Promise.all([startingMix(), db.from("challenge_entries").select("user_id, mix, base, reason, submitted_at").order("submitted_at", { ascending: false })]);
  if (error) throw new Error("Entries could not be loaded");
  const entries = data as { user_id: string; mix: Mix; base: Mix; reason: string; submitted_at: string }[];
  const book = await withStocks(start.book, entries.flatMap((e) => [...e.mix, ...e.base].map((m) => m.ticker)));
  const own = entries.find((e) => e.user_id === id), score = (e: (typeof entries)[number]) => since(book, day(e.submitted_at), e.base, e.mix);
  const names = new Map<string, string>();
  if (lead && entries.length) {
    const who = await serviceClient().from("profiles").select("id, email, members(full_name)").in("id", entries.map((e) => e.user_id));
    if (who.error) throw new Error("Names could not be loaded");
    for (const p of who.data) names.set(p.id, (p.members as unknown as { full_name: string } | null)?.full_name ?? p.email.split("@")[0]);
  }
  const past = judge(start.book, start.mix, start.mix, "Now"), [fund, market] = [past.days.at(-1)![1], past.days.at(-1)![2]];
  const floor = (w: number) => String(Math.floor(w * 10_000 + 1e-6) / 100), at = new Map(start.mix.map((m) => [`${m.ticker} ${m.sign}`, m.weight * 100]));
  const first: Row[] = start.mix.filter((m) => m.weight >= 0.001).map((m) => ({ ticker: m.ticker, sign: m.sign, weight: floor(m.weight), was: m.weight * 100 }));
  const saved: Row[] = own ? own.mix.map((m) => ({ ticker: m.ticker, sign: m.sign, weight: String(+(m.weight * 100).toFixed(2)), was: at.get(`${m.ticker} ${m.sign}`) ?? null })) : first;
  const mine = own && score(own);
  return <>
    <Head title="Portfolio challenge"><FundNav at="/fund/challenge" />
      <p className="mt-5 max-w-3xl text-lead">{start.official ? "The official portfolio" : "The fund of every pitch"} {fund < market ? "is behind" : "is ahead of"} the market: today’s holdings returned {percent(fund)} over the past year, against {percent(market)} for the S&amp;P 500. Can you build a better one?</p>
      {own && <p className="mt-6 max-w-3xl">{mine ? `Since ${date(mine.from)}, your entry has returned ${percent(mine.yours)}, against ${percent(mine.base)} for the portfolio you started from and ${percent(mine.market)} for the S&P 500.` : `You sent your entry in on ${date(day(own.submitted_at))}. Its results appear once two trading days have passed and prices are loaded.`}</p>}
    </Head>
    <Builder start={first} saved={saved} reason={own?.reason ?? ""} entered={!!own} />
    {lead && <section className="band"><div className="inner"><h2>Entries</h2>
      <p className="mt-3 max-w-2xl">Only VP Education and admins see this list. Results count from the trading day after each entry was sent in.</p>
      {entries.length ? <ul className="mt-6 max-w-5xl">{entries.map((e) => { const s = score(e), c = changes(e.base, e.mix); return (
        <li key={e.user_id} className="border-b border-stone py-6"><h3 className="text-h3">{names.get(e.user_id) ?? "Unknown"}</h3>
          <p className="mt-1 font-sans text-small">Sent {date(day(e.submitted_at))}. {s ? `${percent(s.yours)} since then, against ${percent(s.base)} for the starting portfolio.` : "No results yet."}</p>
          <p className="mt-3 max-w-3xl whitespace-pre-line wrap-anywhere">{e.reason}</p>
          <p className="mt-3 max-w-3xl font-sans text-small">{[c.added.length && `Added ${c.added.join(", ")}`, c.dropped.length && `Dropped ${c.dropped.join(", ")}`, c.resized.length && `Resized ${c.resized.join(", ")}`].filter(Boolean).join(". ") || "No changes"}.</p></li>); })}</ul>
        : <p className="mt-6">Nobody has sent one in yet.</p>}
    </div></section>}
  </>;
}
