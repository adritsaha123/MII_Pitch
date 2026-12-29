import { share } from "@/lib/performance";

/** Industry weights as bars on one scale. With `after`, each industry gets a second bar for the changed fund. */
export function Weights({ now, after, labels }: { now: [string, number][]; after?: [string, number][]; labels?: [string, string] }) {
  const next = new Map(after), before = new Map(now);
  const names = [...new Set([...now.map(([k]) => k), ...next.keys()])];
  const top = Math.max(...now.map(([, w]) => w), ...next.values());
  const bar = (w: number, fill: string) => <span className="flex items-center gap-3 py-0.5"><span className="block h-5 grow"><span className={`grow-in block h-5 ${fill}`} style={{ width: `${(w / top) * 100}%`, minWidth: w > 0 ? 2 : 0 }} /></span><span className="w-14 text-right">{share(w)}</span></span>;
  return (
    <div className="mt-8 max-w-5xl font-sans text-small">
      {labels && <p className="mb-4 flex flex-wrap gap-x-8 gap-y-2">{labels.map((l, i) => <span key={l} className="flex items-center gap-2"><span className={`block size-3 ${i ? "bg-black" : "border border-black bg-stone"}`} />{l}</span>)}</p>}
      <ul className="space-y-3">{names.map((k) => <li key={k} className="grid items-center gap-x-6 sm:grid-cols-[13rem_1fr]"><span>{k}</span>
        <span>{after ? <><span className="sr-only">{labels?.[0]}</span>{bar(before.get(k) ?? 0, "border border-black bg-stone")}<span className="sr-only">{labels?.[1]}</span>{bar(next.get(k) ?? 0, "bg-black")}</> : bar(before.get(k) ?? 0, "bg-black")}</span></li>)}</ul>
    </div>
  );
}
