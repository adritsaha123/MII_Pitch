"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { loadSectors } from "@/lib/club";
import { byIndustry } from "@/lib/fund";
import { log } from "@/lib/log";
import { startingMix, withStocks } from "@/lib/official";
import { judge, readMix, whole, type Judged } from "@/lib/portfolio";
import { serviceClient } from "@/lib/supabase/server";

export type Weighed = [string, number][];
export type TryState = { problem?: string; sent?: boolean; result?: Judged & { name: string; before: Weighed; after: Weighed } };
const Entry = z.object({ mix: z.string().max(20_000), reason: z.string().trim().max(2000), send: z.string().optional() });

/** Checks a changed portfolio, and records it when the person sends it in. */
export async function tryPortfolio(old: TryState, form: FormData): Promise<TryState> {
  const me = await requireMember();
  const fail = (problem: string): TryState => ({ result: old.result, problem });
  const f = Entry.safeParse(Object.fromEntries(form));
  if (!f.success) return fail("Your explanation is too long. Keep it under 2,000 characters.");
  let raw: unknown;
  try { raw = JSON.parse(f.data.mix); } catch { return fail("The portfolio could not be read. Reload the page and try again."); }
  const read = readMix(raw);
  if ("problem" in read) return fail(read.problem);
  const { mix } = read, start = await startingMix(), book = await withStocks(start.book, mix.map((m) => m.ticker));
  const dead = mix.find((m) => !Object.hasOwn(book.series, m.ticker) || book.series[m.ticker].at(-1) == null);
  if (dead) return fail(`${dead.ticker} has no current price, so it can’t be used. Remove it and try again.`);
  const sectors = await loadSectors(), name = start.official ? "Official portfolio" : "Club fund", sector = (t: string) => sectors.get(t) ?? "No industry on file";
  const result = { ...judge(book, start.mix, mix, name), name, before: byIndustry(whole(start.mix), sector), after: byIndustry(whole(mix), sector) };
  if (!f.data.send) return { result };
  if (!f.data.reason) return { result, problem: "Explain your changes before you send it in." };
  // Only the server can write entries, so the time and the starting point can't be faked.
  const { error } = await serviceClient().from("challenge_entries").upsert({ user_id: me.id, mix, base: start.mix, reason: f.data.reason, submitted_at: new Date().toISOString() });
  if (error) return { result, problem: "Your portfolio was not sent. Try again." };
  await log("challenge", { user: me.id, detail: `${mix.length} stocks` });
  revalidatePath("/fund/challenge");
  return { result, sent: true };
}
