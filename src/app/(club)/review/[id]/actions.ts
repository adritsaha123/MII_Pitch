"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { log } from "@/lib/log";

const text = (max: number) => z.string().trim().max(max);
const Form = z.object({
  id: z.uuid(),
  company: text(120),
  ticker: text(12).transform((s) => s.toUpperCase()).pipe(z.string().regex(/^[A-Z0-9.\-]{1,12}$/, "Enter a ticker using letters, numbers, dots or dashes.")),
  exchange: text(30).transform((s) => s.toUpperCase()).pipe(z.string().min(1, "Enter the exchange, such as NYSE.")),
  direction: z.enum(["long", "short"], "Choose long or short."),
  pitched_on: z.iso.date("Enter the pitch date.").refine((d) => d >= "1998-01-01" && d <= new Date().toISOString().slice(0, 10), "The pitch date can't be in the future."),
  horizon: text(6).refine((s) => s === "" || (/^\d+(\.\d+)?$/.test(s) && +s > 0 && +s <= 240), "Enter the horizon in months, up to 240."),
  presenters: text(3000).transform((s) => s.split("\n").map((n) => n.trim()).filter(Boolean)).pipe(z.array(z.string().max(80).refine((n) => (n.match(/\p{L}/gu)?.length ?? 0) >= 2, "Enter each presenter’s full name.")).min(1, "Enter at least one presenter.").max(30)),
});
export type ReviewState = { message?: string };

/** Opens the next unchecked deck after this one, so a long list can be worked through in order. */
async function openNext({ db, id: me }: Awaited<ReturnType<typeof requireAdmin>>, id: string): Promise<never> {
  await log("review", { user: me, detail: `Deck ${id}` });
  const { data: here } = await db.from("decks").select("original_name").eq("id", id).maybeSingle();
  const open = () => db.from("decks").select("id, review_flags!inner(field)").is("review_flags.resolved_at", null).neq("id", id).order("original_name").limit(1);
  const { data: after } = await open().gt("original_name", here?.original_name ?? "").maybeSingle();
  // Past the end of the list, go back to any deck skipped earlier.
  const next = after ?? (await open().maybeSingle()).data;
  redirect(next ? `/review/${next.id}?saved=1` : "/review?saved=1");
}

export async function save(_: ReviewState, form: FormData): Promise<ReviewState> {
  const admin = await requireAdmin(), { db } = admin;
  const f = Form.safeParse(Object.fromEntries(form));
  if (!f.success) return { message: f.error.issues[0].message };
  const v = f.data;
  const { error } = await db.rpc("save_review", {
    p_deck: v.id, p_company: v.company, p_ticker: v.ticker, p_exchange: v.exchange, p_direction: v.direction,
    p_date: v.pitched_on, p_horizon: v.horizon ? Number(v.horizon) : null, p_presenters: v.presenters,
  });
  if (error) return { message: "The changes were not saved. Try again." };
  return openNext(admin, v.id);
}

/** Adds a held deck to a pitch that is already in the record, leaving the pitch's details as they are. */
export async function attach(form: FormData) {
  const admin = await requireAdmin(), { db } = admin;
  const id = z.uuid().parse(form.get("id"));
  const { error } = await db.rpc("attach_version", { p_deck: id, p_pitch: z.uuid().parse(form.get("pitch")) });
  if (error) throw new Error("The file could not be added to the pitch");
  return openNext(admin, id);
}

export async function dismiss(form: FormData) {
  const admin = await requireAdmin(), { db, id: me } = admin;
  const id = z.uuid().parse(form.get("id"));
  const { error } = await db.from("review_flags").update({ resolved_at: new Date().toISOString(), resolved_by: me }).eq("deck_id", id).is("resolved_at", null);
  if (error) throw new Error("The deck could not be dismissed");
  // Tells the person who uploaded it that it is no longer waiting.
  const { error: failed } = await db.from("decks").update({ status: "parsed" }).eq("id", id);
  if (failed) throw new Error("The deck could not be dismissed");
  return openNext(admin, id);
}
