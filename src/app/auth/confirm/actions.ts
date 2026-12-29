"use server";
import { z } from "zod";
import { log } from "@/lib/log";
import { userClient } from "@/lib/supabase/server";

const Tokens = z.union([
  z.object({ access_token: z.string().min(20).max(5000), refresh_token: z.string().min(5).max(500) }),
  z.object({ token_hash: z.string().min(10).max(200) }),
]);
/** Turns the one-time details from a sign-in link into a session. Supabase checks them, and the pages check the profile. */
export async function finish(input: unknown): Promise<{ failed: boolean }> {
  const t = Tokens.safeParse(input);
  if (!t.success) return { failed: true };
  const db = await userClient();
  const { data, error } = "token_hash" in t.data ? await db.auth.verifyOtp({ type: "email", token_hash: t.data.token_hash }) : await db.auth.setSession(t.data);
  if (error || !data.user) {
    await log("sign_in", { ok: false, detail: error?.code ?? "refused" });
    return { failed: true };
  }
  await log("sign_in", { user: data.user.id });
  return { failed: false };
}
