import { date } from "../format";
import type { Extraction, Flag } from "./extract";

export type Grade = "A" | "B" | "C" | "D" | "F";
export type Graded = { grade: Grade; passed: boolean; flags: Flag[] };

const DETAILS = ["ticker", "exchange", "direction", "date", "presenters"];
const MAX_PRESENTERS = 12;

/**
 * Grades how clearly a deck states its details, not how good the pitch is.
 * A: everything is stated. B: only the horizon is missing. C: one or two details are doubtful. D: more. F: not a pitch deck.
 * A and B are approved automatically. `today` is an ISO date.
 */
export function gradeDeck(x: Extraction, today: string): Graded {
  const flags = [...x.flags];
  const add = (field: string, reason: string) => { if (!flags.some((f) => f.field === field)) flags.push({ field, reason }); };
  if (x.pitchedOn && (x.pitchedOn > today || x.pitchedOn < "1998-01-01")) add("date", `The deck’s date, ${date(x.pitchedOn)}, can’t be right`);
  if (x.ticker && !/^[A-Z0-9.\-]{1,12}$/.test(x.ticker)) add("ticker", "The ticker has unexpected characters");
  if (x.presenters.length > MAX_PRESENTERS) add("presenters", "More names than a pitch team would have");
  if (x.presenters.some((n) => n.length > 80 || (n.match(/[a-z0-9]/gi)?.length ?? 0) < 2)) add("presenters", "Names need checking");
  if (x.kind !== "pitch") {
    add("pitch", { update: "Looks like a review of an earlier pitch", meeting: "Looks like a meeting deck", fragment: "Looks too short, or too much like a template, to be a full pitch deck" }[x.kind]);
    return { grade: "F", passed: false, flags };
  }
  const doubtful = DETAILS.filter((d) => flags.some((f) => f.field === d)).length;
  const grade = doubtful > 2 ? "D" : doubtful ? "C" : x.horizonAssumed ? "B" : "A";
  return { grade, passed: !doubtful, flags };
}
