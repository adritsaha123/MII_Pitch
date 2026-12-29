import type { Extraction } from "./extract";

export type Candidate = { path: string; slides: number; modified?: string; extraction: Extraction };
export type Group<T extends Candidate> = { key: string; final?: T; ambiguous: boolean; drafts: T[]; updates: T[] };

const words = (path: string) => path.split("/").pop()!.replace(/\.[^.]+$/, "").replace(/[_\-]/g, " ");
/** Named finals beat numbered versions; "copy" and "recovered" files lose ties. */
function score(path: string): number {
  const w = words(path);
  if (/\bfinal\b|(?:\b|\d)v\s?f{1,3}\d?\b|[a-z]vF{1,3}\b/i.test(w)) return 1000 - (/\bcopy\b|\(\d+\)/i.test(w) ? 1 : 0);
  const v = w.match(/\bv\.?\s?(\d{1,2})|(?:[A-Za-z])v(\d{1,2})\b/i);
  return (v ? Number(v[1] ?? v[2]) : 0) - (/\bcopy\b|recovered/i.test(w) ? 0.5 : 0);
}
const key = (c: Candidate) => {
  const parts = c.path.split("/").map((p) => p.trim());
  const owner = parts.find((p) => /^\$?[A-Z0-9.]{1,10}(?:\s*\(.*?\))?\s*-\s*\S+ \S+/.test(p) && c.extraction.freshman);
  return [parts[0], owner ?? c.extraction.ticker?.split(".")[0] ?? parts.slice(1, -1).join("/") ?? ""].join(" | ");
};

export function group<T extends Candidate>(all: T[]): Group<T>[] {
  const map = new Map<string, T[]>();
  for (const c of all) map.set(key(c), [...(map.get(key(c)) ?? []), c]);
  return [...map].map(([k, items]) => {
    const updates = items.filter((c) => c.extraction.kind === "update");
    const sure = (c: T) => (c.extraction.flags.some((f) => f.field === "ticker") ? 0 : 1);
    const pitches = items
      .filter((c) => c.extraction.kind === "pitch")
      .sort((a, b) => sure(b) - sure(a) || score(b.path) - score(a.path) || (b.modified ?? "").localeCompare(a.modified ?? "") || b.slides - a.slides);
    const [final, next] = pitches;
    const sameCall = (a: T, b: T) =>
      a.extraction.direction === b.extraction.direction && a.extraction.presenters.join() === b.extraction.presenters.join();
    return {
      key: k, final, updates,
      ambiguous: !!next && score(final.path) < 1000 && score(final.path) === score(next.path) && !sameCall(final, next),
      drafts: items.filter((c) => c !== final && c.extraction.kind !== "update"),
    };
  });
}
