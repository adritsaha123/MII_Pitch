"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { log } from "@/lib/log";
import { parseHoldings } from "@/lib/holdings";

export type HoldingsState = { message?: string };

export async function saveHoldings(_: HoldingsState, form: FormData): Promise<HoldingsState> {
  const { db, id } = await requireAdmin();
  const file = form.get("file");
  const typed = String(form.get("list") ?? "");
  if (typed.length > 100_000 || (file instanceof File && file.size > 100_000)) return { message: "That is too large for a holdings list." };
  const parsed = parseHoldings(file instanceof File && file.size ? await file.text() : typed);
  if ("error" in parsed) return { message: parsed.error };
  const { data, error } = await db.from("pitches").select("ticker").in("ticker", parsed.rows.map((r) => r.ticker));
  if (error) return { message: "The list was not saved. Try again." };
  const known = new Set(data.map((p) => p.ticker));
  const unknown = parsed.rows.filter((r) => !known.has(r.ticker)).map((r) => r.ticker);
  if (unknown.length) return { message: `No pitch uses ${unknown.slice(0, 8).join(", ")}. Fix or remove ${unknown.length === 1 ? "it" : "them"}, then save again.` };
  const saved = await db.rpc("save_holdings", { p_rows: parsed.rows });
  if (saved.error) return { message: "The list was not saved. Try again." };
  await log("holdings", { user: id, detail: `${parsed.rows.length} tickers` });
  redirect("/fund/holdings?saved=1");
}

/** An empty list means every pitch counts again. Earlier lists are kept. */
export async function clearHoldings() {
  const { db, id } = await requireAdmin();
  const { error } = await db.rpc("save_holdings", { p_rows: [] });
  if (error) throw new Error("The list could not be cleared");
  await log("holdings", { user: id, detail: "Cleared" });
  redirect("/fund/holdings?saved=1");
}
