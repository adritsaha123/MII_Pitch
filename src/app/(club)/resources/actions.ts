"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePosition } from "@/lib/auth";
import { log } from "@/lib/log";
import { serviceClient } from "@/lib/supabase/server";

const MAX = 50 * 1024 * 1024, ROOM = 950_000_000;
const Section = z.enum(["banking", "hedge_fund", "case_study"]), Title = z.string().trim().min(1).max(120).regex(/^[^\p{C}<>]*$/u);
export type Added = { error?: string };
const files = () => serviceClient().storage.from("resources");

/** Every step checks for VP Education, and the database checks again when the row is written. */
export async function addLink(input: { section: string; title: string; url: string }): Promise<Added> {
  const { db, id } = await requirePosition("education");
  const f = z.object({ section: Section, title: Title, url: z.string().trim().max(600).regex(/^https:\/\/[^\s<>"]+$/) }).safeParse(input);
  if (!f.success) return { error: f.error.issues[0].path[0] === "url" ? "Paste a full link that starts with https://." : "Enter a title in plain text, up to 120 characters." };
  const { error } = await db.from("resources").insert(f.data);
  if (error) return { error: "It was not saved. Try again." };
  await log("resource", { user: id, detail: `Added ${f.data.title}` });
  revalidatePath("/resources");
  return {};
}
/** Files that were sent but never listed are removed after three hours. */
async function sweep() {
  const { data } = await files().list("", { limit: 1000 });
  const old = (data ?? []).filter((f) => Date.now() - Date.parse(f.created_at ?? "") > 3 * 3600_000).map((f) => f.name);
  if (!old.length) return;
  const kept = await serviceClient().from("resources").select("path").not("path", "is", null);
  if (kept.error) return;
  const keep = new Set(kept.data.map((r) => r.path)), stale = old.filter((n) => !keep.has(n));
  if (stale.length) await files().remove(stale);
}
export async function startFile(size: number): Promise<{ error: string } | { path: string; url: string }> {
  await requirePosition("education");
  if (!Number.isInteger(size) || size < 1 || size > MAX) return { error: "The file is larger than 50 MB." };
  await sweep();
  const used = await serviceClient().rpc("storage_used");
  if (used.error) return { error: "The upload could not start. Try again." };
  if (Number(used.data) + size > ROOM) return { error: "The club’s storage is full. Paste a Google Drive link instead." };
  const path = `${crypto.randomUUID()}.pdf`, link = await files().createSignedUploadUrl(path);
  return link.error ? { error: "The upload could not start. Try again." } : { path, url: link.data.signedUrl };
}
export async function finishFile(input: { path: string; section: string; title: string }): Promise<Added> {
  const { db, id } = await requirePosition("education");
  const f = z.object({ path: z.string().regex(/^[0-9a-f-]{36}\.pdf$/), section: Section, title: Title }).safeParse(input);
  if (!f.success) return { error: "Enter a title in plain text, up to 120 characters." };
  const file = await files().download(f.data.path);
  if (file.error) return { error: "The file didn’t arrive. Add it again." };
  const start = new TextDecoder("latin1").decode(await file.data.slice(0, 1024).arrayBuffer());
  if (!start.includes("%PDF-")) { await files().remove([f.data.path]); return { error: "That file isn’t a PDF." }; }
  const { error } = await db.from("resources").insert(f.data);
  if (error) return { error: "It was not saved. Try again." };
  await log("resource", { user: id, detail: `Added ${f.data.title}` });
  revalidatePath("/resources");
  return {};
}
export async function removeResource(form: FormData) {
  const { db, id } = await requirePosition("education");
  const { data, error } = await db.from("resources").delete().eq("id", z.uuid().parse(form.get("id"))).select("title, path").maybeSingle();
  if (error) throw new Error("The resource could not be removed");
  if (data?.path) await files().remove([data.path]);
  if (data) await log("resource", { user: id, detail: `Removed ${data.title}` });
  revalidatePath("/resources");
}
