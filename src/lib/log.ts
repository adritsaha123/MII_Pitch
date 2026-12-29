import "server-only";
import { serviceClient } from "./supabase/server";

export type Kind = "link_requested" | "sign_in" | "sign_out" | "upload" | "holdings" | "name_linked" | "name_unlinked" | "details" | "review" | "board" | "portfolio" | "resource" | "challenge" | "error";
/** Signed-out visitors can cause these, so they are capped to keep the log from being flooded. */
const HOURLY = 200;

/** Records what happened, for admins. Never holds addresses, links or tokens, and never breaks the page if it fails. */
export async function log(kind: Kind, entry: { ok?: boolean; detail?: string; user?: string } = {}) {
  try {
    const db = serviceClient();
    if (!entry.user) {
      const { count } = await db.from("events").select("id", { count: "exact", head: true }).eq("kind", kind).is("user_id", null).gte("at", new Date(Date.now() - 3600_000).toISOString());
      if ((count ?? 0) >= HOURLY) return;
    }
    const { error } = await db.from("events").insert({ kind, ok: entry.ok ?? true, detail: entry.detail?.slice(0, 500) ?? null, user_id: entry.user ?? null });
    if (error) console.error("log failed", error.message);
  } catch (e) { console.error("log failed", e instanceof Error ? e.message : ""); }
}
