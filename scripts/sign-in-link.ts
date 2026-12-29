// Makes the same one-time link a sign-in email would carry, for test member 1 or 2. Members only, never admin.
// tsx --env-file=.env.local scripts/sign-in-link.ts 1
import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email: `mii-app-test-member-${process.argv[2] === "2" ? 2 : 1}@umich.edu`, options: { redirectTo: `${process.argv[3] ?? "https://mii-pitch-tracker-preview.vercel.app"}/auth/confirm` } });
if (error) throw error;
console.log(data.properties.action_link);
