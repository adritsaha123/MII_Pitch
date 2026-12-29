// Deletes only made-up upload tests: pitches with a ZZT… ticker, "… Uploadson" members, and files sent by the test accounts.
// tsx --env-file=.env.local scripts/clean-test-uploads.ts [deck ids to delete as well]
import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const must = async <T,>(q: PromiseLike<{ data: T; error: unknown }>) => { const r = await q; if (r.error) throw r.error; return r.data; };
const testers = (await must(db.from("profiles").select("id").like("email", "mii-app-test-member-_@umich.edu")))!.map((p) => p.id);
const pitches = (await must(db.from("pitches").select("id, ticker").like("ticker", "ZZT%")))!;
const ids = pitches.map((p) => p.id);
const all = (await must(db.from("decks").select("id, original_name, storage_path, uploaded_by, pitch_id").like("storage_path", "uploads/%")))!;
const decks = all.filter((d) => testers.includes(d.uploaded_by) || ids.includes(d.pitch_id) || process.argv.slice(2).includes(d.id));
const people = (await must(db.from("members").select("id, full_name").like("full_name", "% Uploadson")))!;
console.log("deleting", { pitches: pitches.map((p) => p.ticker), decks: decks.map((d) => d.original_name), people: people.map((p) => p.full_name) });
// A pitch made from a tester's deck under another ticker goes too.
const gone = [...new Set([...ids, ...decks.map((d) => d.pitch_id).filter(Boolean)])];
if (decks.length) { await must(db.from("decks").delete().in("id", decks.map((d) => d.id))); await must(db.storage.from("decks").remove(decks.map((d) => d.storage_path))); }
if (gone.length) await must(db.from("pitches").delete().in("id", gone));
if (people.length) await must(db.from("members").delete().in("id", people.map((p) => p.id)));
// Files the testers sent that never became a deck.
const tickets = (await must(db.from("upload_tickets").select("id, name").in("user_id", testers)))!;
if (tickets.length) await must(db.storage.from("decks").remove(tickets.map((t) => `uploads/${t.id}.${t.name.split(".").pop()!.toLowerCase()}`)));
await must(db.from("upload_tickets").delete().in("user_id", testers));
for (const t of ["pitches", "members", "decks"]) console.log(t, (await db.from(t).select("*", { count: "exact", head: true })).count);
console.log("files in uploads/", (await db.storage.from("decks").list("uploads")).data?.map((f) => `${f.name} ${f.metadata?.size}`));
