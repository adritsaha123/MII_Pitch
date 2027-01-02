"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { date } from "@/lib/format";
import { percent } from "@/lib/performance";
import { LEAST_PITCHES, place, type By } from "@/lib/ranking";

export type Person = { id: string; name: string; count: number; beat: number; gain: number; market: number; lead: number; start: number; lines: Record<By, number[]> };
const H = 420, TOP = 16, BOTTOM = 30, LEFT = 52, MOST = 5;
/** Up to five people stay apart without color, and each line also carries its name. */
const STYLES = [{ width: 3 }, { width: 2, dash: "8 4" }, { width: 2, soft: true }, { width: 2, dash: "2 4" }, { width: 2, dash: "10 3 2 3", soft: true }];
const BY: Record<By, string> = { lead: "Ahead of the S&P 500", gain: "Average return" };
const points = (n: number) => percent(n).replace("%", "");
const tab = (on: boolean) => `cursor-pointer py-2 underline-offset-4 ${on ? "font-medium underline decoration-2" : "hover:underline"}`;

export function Ranking({ people, days, me }: { people: Person[]; days: string[]; me: string | null }) {
  const [by, setBy] = useState<By>("lead"), [least, setLeast] = useState(LEAST_PITCHES), [find, setFind] = useState("");
  const ranked = place(people.filter((p) => p.count >= least), (p) => p[by]), mine = ranked.find((p) => p.id === me);
  // Until someone is picked, the chart follows the top of the list, plus the person looking.
  const [picked, setPicked] = useState<string[] | null>(null), [swaps, setSwaps] = useState(0);
  const start = [...ranked.slice(0, mine && mine.place > MOST ? MOST - 1 : MOST), ...(mine && mine.place > MOST ? [mine] : [])].map((p) => p.id);
  const ids = (picked ?? start).filter((id) => ranked.some((p) => p.id === id)).slice(0, MOST), on = ids.map((id) => ranked.find((p) => p.id === id)!);
  const toggle = (id: string) => {
    if (ids.includes(id)) return setPicked(ids.filter((x) => x !== id));
    if (ids.length < MOST) return setPicked([...ids, id]);
    // A sixth person takes the last line, the next one the line before it, so the others keep their look.
    setPicked(ids.with(MOST - 1 - (swaps % MOST), id)); setSwaps(swaps + 1);
  };
  const list = ranked.filter((p) => p.name.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <section className="band bg-black text-white md:!py-12"><div className="inner">
      <div className="flex flex-wrap items-end gap-x-12 gap-y-5">
        <div role="group" aria-label="Rank by"><p className="label">Rank by</p><p className="mt-1 flex flex-wrap gap-x-5 font-sans">{(Object.keys(BY) as By[]).map((k) => <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)} className={tab(by === k)}>{BY[k]}</button>)}</p></div>
        <div role="group" aria-label="Fewest pitches"><p className="label">Fewest pitches</p><p className="mt-1 flex gap-x-5 font-sans">{[3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={least === n} onClick={() => setLeast(n)} className={`min-w-6 ${tab(least === n)}`}>{n}</button>)}</p></div>
      </div>
      <div className="mt-10 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <div className="min-w-0 lg:sticky lg:top-8 lg:self-start">
          <h2 className="text-h3">{by === "lead" ? "Points ahead of the S&P 500 over time" : "Average return over time"}</h2>
          <Lines people={on.filter((p) => p.lines[by].length)} all={ranked} days={days} by={by} />
          <p className="mt-3 max-w-2xl font-sans text-[0.8125rem] text-white/75">Each line averages the pitches a person had made by that month, so it can jump when a new one joins. It ends at their score. The faint lines are everyone else.</p>
          {picked && <button type="button" onClick={() => setPicked(null)} className="mt-2 cursor-pointer py-2 font-sans text-small underline underline-offset-4">Back to the top of the ranking</button>}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <div><h2 className="text-h3">The ranking</h2><p role="status" className="font-sans text-[0.8125rem] text-white/75">{find.trim() ? `${list.length} found.` : `${ranked.length} people${mine ? `. You are number ${mine.place}.` : "."}`} Tick anyone to compare, {MOST} at a time.</p></div>
            <label className="label w-44 max-sm:w-full">Find a name<input className="field py-2" type="search" value={find} onChange={(e) => setFind(e.target.value)} maxLength={60} /></label>
          </div>
          <div className="mt-4 max-h-[44rem] overflow-auto pr-3 [color-scheme:dark]" tabIndex={0} role="region" aria-label="Member ranking"><table className="tight [&_td]:py-2.5">
            <thead className="sticky top-0 z-10 bg-black"><tr><th scope="col"><span className="sr-only">Show on the chart</span></th><th scope="col">#</th><th scope="col">Member</th><th scope="col" className="text-right">Pitches</th><th scope="col" className="text-right">Return</th><th scope="col" className="text-right whitespace-nowrap max-sm:hidden">S&amp;P 500</th><th scope="col" className="pr-1 text-right">Ahead</th></tr></thead>
            <tbody>{list.map((p) => { const shown = ids.includes(p.id); return <tr key={p.id}>
              <td><input type="checkbox" aria-label={`Show ${p.name} on the chart`} checked={shown} onChange={() => toggle(p.id)} className="block size-5 cursor-pointer accent-white" /></td>
              <td>{p.place}</td><td className={p.id === me ? "font-medium" : ""}><Link prefetch={false} href={`/members/${p.id}`} className={p.id === me ? "" : "no-underline hover:underline"}>{p.name}</Link>{p.id === me && " (you)"}</td>
              <td className="text-right">{p.count}</td><td className={`text-right ${by === "gain" ? "font-medium" : ""}`}>{percent(p.gain)}</td><td className="text-right max-sm:hidden">{percent(p.market)}</td><td className={`pr-1 text-right ${by === "lead" ? "font-medium" : ""}`}>{points(p.lead)}</td></tr>; })}</tbody>
          </table>{!list.length && <p className="py-4 font-sans text-small">Nobody by that name has {least} measured pitches.</p>}</div>
        </div>
      </div>
    </div></section>
  );
}

function Lines({ people, all, days, by }: { people: (Person & { place: number })[]; all: Person[]; days: string[]; by: By }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700), [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  const narrow = width < 520, right = narrow ? 12 : 138, values = people.flatMap((p) => p.lines[by]);
  const top = Math.max(0.1, ...values), low = Math.min(-0.1, ...values), step = [0.1, 0.2, 0.25, 0.5, 1, 2, 5].find((s) => (top - low) / s <= 6) ?? 10;
  const hi = Math.ceil(top / step) * step, lo = Math.floor(low / step) * step, grid = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const last = days.length - 1, x = (i: number) => LEFT + (i / Math.max(1, last)) * (width - LEFT - right), y = (v: number) => TOP + ((hi - v) / (hi - lo)) * (H - TOP - BOTTOM);
  const path = (p: Person) => p.lines[by].map((v, i) => `${i ? "L" : "M"}${x(p.start + i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const years = days.flatMap((d, i) => (i && d.slice(0, 4) !== days[i - 1].slice(0, 4) ? [i] : [])), every = Math.ceil(years.length / Math.max(1, (width - LEFT - right) / 56));
  const unit = by === "lead" ? points : percent, labels = people.map((p, i) => ({ p, i, y: y(p.lines[by].at(-1)!) })).sort((a, b) => a.y - b.y);
  // Names that would overlap are pushed apart, then back up if they run off the bottom.
  labels.forEach((l, i) => { if (i) l.y = Math.max(l.y, labels[i - 1].y + 34); });
  for (let i = labels.length - 1, floor = H - BOTTOM - 14; i >= 0; i--, floor -= 34) labels[i].y = Math.min(labels[i].y, floor);
  const look = (i: number) => ({ fill: "none", stroke: "white", strokeWidth: STYLES[i].width, strokeDasharray: STYLES[i].dash, strokeOpacity: STYLES[i].soft ? 0.6 : 1, strokeLinejoin: "round" as const });
  const pick = (clientX: number) => { const r = box.current!.getBoundingClientRect(); setAt(Math.min(last, Math.max(0, Math.round(((clientX - r.left - LEFT) / (width - LEFT - right)) * last)))); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setAt(null);
    const to = { ArrowLeft: (at ?? last) - 1, ArrowRight: (at ?? last - 1) + 1, PageUp: (at ?? last) + 12, PageDown: (at ?? last) - 12, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault(); setAt(Math.min(last, Math.max(0, to)));
  };
  const shown = at === null ? [] : people.flatMap((p, i) => { const v = p.lines[by][at - p.start]; return v === undefined ? [] : [{ p, i, v }]; }).sort((a, b) => b.v - a.v);
  return <figure className="mt-4">
    <div ref={box} className="relative touch-pan-y" onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={() => setAt(null)}>
      <svg width="100%" height={H} viewBox={`0 0 ${width} ${H}`} role="img" tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)} className="block font-sans text-[0.8125rem]"
        aria-label={`${BY[by]} over time for ${people.map((p) => p.name).join(", ") || "nobody yet"}. Use the arrow keys to read values. The scores are in the ranking table.`}>
        {grid.map((v) => { const zero = Math.abs(v) < 1e-9; return <g key={v}><path d={`M${LEFT} ${y(v)}H${width - right}`} stroke="white" strokeOpacity={zero ? 1 : 0.25} /><text x={LEFT - 8} y={y(v) + 4} textAnchor="end" fill="white" fillOpacity="0.75">{zero ? "0" : `${v < 0 ? "−" : "+"}${Math.abs(Math.round(v * 100))}`}{by === "gain" && "%"}</text></g>; })}
        {years.filter((_, k) => k % every === 0).map((i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fill="white" fillOpacity="0.75">{days[i].slice(0, 4)}</text>)}
        <clipPath id="plot"><rect x={LEFT} y={TOP - 4} width={Math.max(0, width - LEFT - right)} height={H - TOP - BOTTOM + 8} /></clipPath>
        <g clipPath="url(#plot)">{all.filter((p) => !people.some((o) => o.id === p.id)).map((p) => <path key={p.id} d={path(p)} fill="none" stroke="white" strokeOpacity="0.13" />)}</g>
        <g key={`${by}${people.map((p) => p.id)}`} className="draw">{people.map((p, i) => <path key={p.id} d={path(p)} {...look(i)} />)}</g>
        {!narrow && labels.map(({ p, y: ly }) => <g key={p.id}><path d={`M${x(last) + 3} ${y(p.lines[by].at(-1)!)}L${x(last) + 12} ${ly}`} stroke="white" strokeOpacity="0.5" fill="none" /><text x={x(last) + 16} y={ly} fill="white" fontWeight="500">{p.name.length > 17 ? `${p.name.split(" ")[0]} ${p.name.split(" ").at(-1)![0]}.` : p.name}</text><text x={x(last) + 16} y={ly + 15} fill="white" fillOpacity="0.75">{unit(p.lines[by].at(-1)!)}</text></g>)}
        {at !== null && <g><path d={`M${x(at)} ${TOP}V${H - BOTTOM}`} stroke="white" strokeOpacity="0.5" />{shown.map(({ p, v }) => <circle key={p.id} cx={x(at)} cy={y(v)} r="4.5" fill="white" stroke="black" strokeWidth="2" />)}</g>}
      </svg>
      <div role="status">{at !== null && <div className="pointer-events-none absolute top-2 w-60 border border-white bg-black px-3 py-2 font-sans text-small" style={{ left: Math.max(0, x(at) > width / 2 ? x(at) - 252 : x(at) + 12) }}><p className="font-medium">{date(days[at])}</p>{shown.length ? shown.map(({ p, v }) => <p key={p.id} className="flex justify-between gap-3"><span className="truncate">{p.name}</span><span>{unit(v)}</span></p>) : <p>No pitches yet</p>}</div>}</div>
    </div>
    <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-sans text-small">{people.map((p, i) => <li key={p.id} className="flex items-center gap-2"><svg width="30" height="8" aria-hidden="true"><path d="M0 4H30" {...look(i)} /></svg>{p.name}</li>)}</ul>
  </figure>;
}
