// Moves every pitch from one member to another, then removes the emptied entry. Saves both first to data/merge-backup.json.
// tsx --env-file=.env.local scripts/merge-members.ts "<from>" "<into>" --write
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
async function main() {
  const [from, into] = await Promise.all(process.argv.slice(2, 4).map(async (n) => {
    const { data, error } = await db.from("members").select("*, pitch_presenters(*)").eq("full_name", n);
    if (error) throw error;
    if (data.length !== 1) throw new Error(`${n}: ${data.length} entries`);
    return data[0];
  }));
  const linked = await db.from("profiles").select("id").eq("member_id", from.id);
  if (linked.error) throw linked.error;
  if (linked.data.length) throw new Error("someone's account is linked to the entry being removed");
  const both = from.pitch_presenters.some((a: any) => into.pitch_presenters.some((b: any) => a.pitch_id === b.pitch_id));
  if (both) throw new Error("both presented the same pitch, so they may be two people");
  console.log(`${from.full_name}: ${from.pitch_presenters.length} pitches to move to ${into.full_name}, who has ${into.pitch_presenters.length}`);
  if (!process.argv.includes("--write")) return;
  const f = "data/merge-backup.json";
  writeFileSync(f, JSON.stringify([...JSON.parse(readFileSync(f, "utf8")), from, into], null, 1));
  const moved = await db.from("pitch_presenters").update({ member_id: into.id }).eq("member_id", from.id);
  if (moved.error) throw moved.error;
  const gone = await db.from("members").delete().eq("id", from.id); // the database refuses this while any pitch still points here
  if (gone.error) throw gone.error;
  console.log("merged");
}
main().catch((e) => { console.error(e); process.exit(1); });
