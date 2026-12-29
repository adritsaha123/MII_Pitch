import { Head } from "@/components/head";
import { requireMember } from "@/lib/auth";
import { QUESTIONS } from "@/lib/questions";
import { removeResource } from "./actions";
import { AddResource } from "./form";
import { SECTIONS } from "./sections";

const TOOLS = [
  ["AlphaSense", "https://research.alpha-sense.com", "Search filings, earnings calls and broker research."],
  ["FactSet", "https://my.factset.com", "Company financials, estimates and comparable companies."],
] as const;
export default async function Resources() {
  const { db, holds } = await requireMember();
  const mine = holds("education");
  const { data, error } = await db.from("resources").select("id, section, title, url").order("title");
  if (error) throw new Error("Resources could not be loaded");
  return <>
    <Head title="Resources"><p className="mt-5 max-w-2xl text-lead">Guides, case studies and practice questions for recruiting and pitching.</p>
      <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-7 font-sans font-medium">{[...Object.entries(SECTIONS), ["questions", "Practice questions"], ["tools", "Research tools"]].map(([k, t]) => <a key={k} href={`#${k}`} className="py-2">{t}</a>)}</nav></Head>
    <section className="band"><div className="inner grid gap-x-12 gap-y-14 md:grid-cols-3">{Object.entries(SECTIONS).map(([k, title]) => { const items = data.filter((r) => r.section === k); return (
      <div key={k} id={k}><h2>{title}</h2>
        {items.length ? <ul className="mt-4 border-t border-black">{items.map((r) => (
          <li key={r.id} className="border-b border-stone py-3 wrap-anywhere"><a href={r.url ?? `/resources/${r.id}`} target="_blank" rel="noopener noreferrer">{r.title}</a><span className="ml-2 font-sans text-small">{r.url ? "Link" : "PDF"}</span>
            {mine && <form action={removeResource}><input type="hidden" name="id" value={r.id} /><button className="cursor-pointer py-2 font-sans text-small underline underline-offset-4" aria-label={`Remove ${r.title}`}>Remove</button></form>}</li>))}</ul>
          : <p className="mt-4">Nothing here yet.</p>}
      </div>); })}</div></section>
    <section id="questions" className="band bg-stone"><div className="inner"><h2>Practice questions for banking</h2>
      <p className="mt-3 max-w-2xl">Say your answer out loud first, then open the question to compare.</p>
      <div className="mt-8 grid gap-x-16 gap-y-12 lg:grid-cols-2">{QUESTIONS.map(([topic, list]) => (
        <div key={topic}><h3 className="text-h3">{topic}</h3>
          <div className="mt-3 border-t border-black">{list.map(([ask, answer]) => (
            <details key={ask} className="ask border-b border-charcoal/25"><summary className="flex cursor-pointer justify-between gap-6 py-4 font-sans font-medium">{ask}<span aria-hidden="true" className="sign" /></summary><p className="max-w-prose pb-5">{answer}</p></details>))}</div></div>))}</div>
    </div></section>
    <section id="tools" className="band"><div className="inner"><h2>Research tools</h2>
      <ul className="mt-4 max-w-3xl">{TOOLS.map(([name, href, what]) => <li key={name} className="border-b border-stone py-5"><a href={href} target="_blank" rel="noopener noreferrer" className="text-h3">{name}</a><p className="mt-1">{what} You need your own account to sign in.</p></li>)}</ul>
    </div></section>
    {mine && <section className="band bg-stone"><div className="inner"><h2>Add a resource</h2><p className="mt-3 max-w-2xl">Upload a PDF, or paste a link to one in Google Drive. A Drive link opens only for people the file is shared with.</p><AddResource /></div></section>}
  </>;
}
