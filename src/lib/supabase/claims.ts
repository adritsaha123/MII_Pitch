import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The id of the signed-in person, or null. The token's signature is checked here, without asking the sign-in server every time;
 * an expired one is still renewed there. The library throws on some forged tokens, and those count as signed out.
 */
export async function signedInId(db: Pick<SupabaseClient, "auth">): Promise<string | null> {
  try { return (await db.auth.getClaims()).data?.claims.sub ?? null; } catch { return null; }
}
