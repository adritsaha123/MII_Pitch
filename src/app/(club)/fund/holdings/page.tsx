import { Head } from "@/components/head";
import { requireAdmin } from "@/lib/auth";
import { clearHoldings } from "../actions";
import { HoldingsForm } from "../form";

export default async function Holdings({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { db } = await requireAdmin();
  const { data: list, error } = await db.from("holdings_lists").select("created_at, holdings(ticker, held, weight)").order("created_at", { ascending: false }).order("id").limit(1).maybeSingle();
  if (error) throw new Error("The holdings list could not be loaded");
  const listed = [...(list?.holdings ?? [])].sort((a, b) => a.ticker.localeCompare(b.ticker));
  return <>
    <Head title="What the fund holds"><p className="mt-5 max-w-2xl text-lead">Every pitch counts until a list says otherwise.</p><p role="status">{(await searchParams).saved && "Holdings list saved."}</p></Head>
    <section className="band"><div className="inner">
      <p className="max-w-2xl">Tickers marked “not holding” leave the fund for its whole history. Tickers you don’t mention still count, bought at 5% each. A weight is what the stock is bought at, and it then moves with the price. A stock pitched twice splits its weight while both pitches are held.</p>
      <HoldingsForm key={list?.created_at ?? "none"} current={listed.map((l) => [l.ticker, l.held ? "holding" : "not holding", l.weight && `${+(l.weight * 100).toFixed(4)}%`].filter(Boolean).join(", ")).join("\n")} />
      {listed.length > 0 && <form action={clearHoldings} className="mt-6"><button className="cursor-pointer py-2 underline underline-offset-4">Count every pitch again</button></form>}
    </div></section>
  </>;
}
