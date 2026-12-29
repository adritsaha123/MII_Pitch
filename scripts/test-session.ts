// Makes a signed-in session for a made-up test member without sending email. Members only, never admin.
// tsx --env-file=.env.local scripts/test-session.ts 1|2   -> data/session-N.json   |   ... clean  -> deletes the test members
import { writeFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const db = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
// Longer than any real uniqname (8 characters), so these can't belong to a person.
const emails = ["mii-app-test-member-1@umich.edu", "mii-app-test-member-2@umich.edu"];
const arg = process.argv[2];

if (arg === "clean") {
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  for (const u of data.users.filter((x) => emails.includes(x.email ?? ""))) {
    const r = await db.auth.admin.deleteUser(u.id);
    console.log("deleted", u.email, r.error?.message ?? "ok");
  }
} else {
  const email = emails[Number(arg) - 1];
  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw link.error;
  const jar = new Map<string, string>();
  const user = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach((c) => jar.set(c.name, c.value)) },
  });
  const { data, error } = await user.auth.verifyOtp({ type: "email", token_hash: link.data.properties.hashed_token });
  if (error) throw error;
  await new Promise((r) => setTimeout(r, 200));
  const { data: profile } = await user.from("profiles").select("role").single();
  await writeFile(`data/session-${arg}.json`, JSON.stringify({
    email, user_id: data.user!.id, access_token: data.session!.access_token,
    cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), supabase_url: url, publishable_key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  }, null, 1));
  console.log(`session ${arg} ready, role=${profile?.role}, cookies=${jar.size}`);
}
