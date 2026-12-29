// Confirms .env.local works without printing any value: tsx --env-file=.env.local scripts/check-keys.ts
import { createClient } from "@supabase/supabase-js";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) { console.log(`${k}: missing`); process.exit(1); }
  if (v !== v.trim() || /["']/.test(v)) console.log(`${k}: has stray spaces or quotes`);
  return v.trim();
};
const url = need("NEXT_PUBLIC_SUPABASE_URL");
const pub = need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const secret = need("SUPABASE_SECRET_KEY");
console.log("key kinds:", pub.startsWith("sb_publishable_") ? "publishable ok" : "publishable has an unexpected format", "|", secret.startsWith("sb_secret_") ? "secret ok" : "secret has an unexpected format");
const opts = { auth: { persistSession: false } };
const admin = createClient(url, secret, opts);
const anon = createClient(url, pub, opts);
const a = await admin.from("pitches").select("id", { count: "exact", head: true });
console.log("secret key reads pitches:", a.error ? `FAILED ${a.status} ${a.error.message}` : `ok, ${a.count} rows`);
const b = await admin.storage.getBucket("decks");
console.log("secret key sees bucket:", b.error ? `FAILED ${b.error.message}` : `ok, public=${b.data.public}`);
const c = await anon.from("pitches").select("id").limit(1);
console.log("public key without sign-in:", c.error ? `blocked (${c.status} ${c.error.code})` : `NOT BLOCKED, ${c.data.length} rows`);
