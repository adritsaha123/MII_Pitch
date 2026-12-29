"use server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { DeckError } from "@/lib/ingest/pptx";
import { cleanName, MAX_BYTES, MIME, readUpload, typeOf } from "@/lib/ingest/upload";
import { log } from "@/lib/log";
import { serviceClient } from "@/lib/supabase/server";

type Service = ReturnType<typeof serviceClient>;
export type Started = { error: string } | { id: string; url: string; mime: string };
export type Finished = { error: string } | { grade: string; pitch: string | null; reasons: string[] };

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const pathOf = (id: string, name: string) => `uploads/${id}.${typeOf(name)}`;

/** Upload links live two hours, so after three any file without a deck is abandoned. */
async function sweep(service: Service) {
  const { data } = await service.from("upload_tickets").select("id, name")
    .is("swept_at", null).lt("created_at", new Date(Date.now() - 3 * 3600_000).toISOString()).limit(50);
  if (!data?.length) return;
  const paths = data.map((t) => pathOf(t.id, t.name));
  const kept = await service.from("decks").select("storage_path").in("storage_path", paths);
  if (kept.error) return;
  const keep = new Set(kept.data.map((d) => d.storage_path));
  const stale = paths.filter((p) => !keep.has(p));
  if (stale.length && (await service.storage.from("decks").remove(stale)).error) return;
  await service.from("upload_tickets").update({ swept_at: new Date().toISOString() }).in("id", data.map((t) => t.id));
}

/** Gives the browser a one-time link to send the file straight to storage. */
export async function startUpload(input: { name: string; size: number }): Promise<Started> {
  const me = await requireMember();
  const parsed = z.object({ name: z.string().min(1).max(400), size: z.number().int().positive() }).safeParse(input);
  if (!parsed.success) return { error: "That file can’t be read." };
  const name = cleanName(parsed.data.name), type = typeOf(name);
  if (!type) return { error: "Only PowerPoint (.pptx) and PDF files can be uploaded." };
  if (parsed.data.size > MAX_BYTES) return { error: "The file is larger than 50 MB." };
  const service = serviceClient();
  await sweep(service);
  const ticket = await service.rpc("start_upload", { p_user: me.id, p_name: name, p_bytes: parsed.data.size });
  if (ticket.error) return { error: /daily limit/.test(ticket.error.message) ? "You can upload 20 files a day. Try again tomorrow."
    : /unfinished/.test(ticket.error.message) ? "You have several unfinished uploads. Try again in two hours."
    : /storage full/.test(ticket.error.message) ? "The club’s storage is full. Ask an admin to make room." : "The upload could not start. Try again." };
  const link = await service.storage.from("decks").createSignedUploadUrl(pathOf(ticket.data, name));
  if (link.error) return { error: "The upload could not start. Try again." };
  return { id: ticket.data, url: link.data.signedUrl, mime: MIME[type] };
}

/** Reads, grades and records a file this person has just sent. Each upload can be finished once. */
export async function finishUpload(input: { id: string; date: string; freshman: boolean }): Promise<Finished> {
  const me = await requireMember();
  const parsed = z.object({
    id: z.uuid(), freshman: z.boolean(),
    date: z.union([z.literal(""), z.iso.date().refine((d) => d >= "1998-01-01" && d <= today())]),
  }).safeParse(input);
  if (!parsed.success) return { error: "Enter a pitch date that isn’t in the future, then upload the deck again." };
  const { id, date, freshman } = parsed.data;
  const service = serviceClient();
  const claim = await service.from("upload_tickets").update({ claimed_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", me.id).is("claimed_at", null).is("swept_at", null).select("name, bytes").maybeSingle();
  if (!claim.data) return { error: "This upload has expired. Add the file again." };
  const name = claim.data.name as string, path = pathOf(id, name);
  const files = service.storage.from("decks");
  const file = await files.download(path);
  if (file.error) return { error: "The file didn’t arrive. Add it again." };
  try {
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    if (bytes.length !== claim.data.bytes) throw new DeckError("The file changed while it was uploading. Add it again");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const { extraction, grade, passed } = await readUpload(bytes, name, typeOf(name)!, { date: date || undefined, freshman, today: today() });
    const saved = await service.rpc("finish_upload", { p_ticket: id, p_sha256: sha256, p_path: path, p_extraction: extraction, p_grade: grade, p_passed: passed });
    if (saved.error) throw new Error("not saved");
    if (saved.data.duplicate) throw new DeckError("This exact file has already been uploaded");
    await log("upload", { user: me.id, detail: `Grade ${grade}, ${saved.data.pitch ? "in the record" : "waiting for review"}` });
    return { grade, pitch: saved.data.pitch, reasons: saved.data.reasons };
  } catch (e) {
    // An empty stand-in keeps the used link from storing another file. The sweep deletes it once the link has expired.
    await files.upload(path, new Uint8Array(1), { contentType: MIME[typeOf(name)!], upsert: true });
    await log("upload", { user: me.id, ok: false, detail: e instanceof Error ? e.message : "unknown" });
    return { error: e instanceof DeckError ? `${e.message}.` : "The deck could not be processed. Try again." };
  }
}
