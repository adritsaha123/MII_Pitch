import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { userClient } from "./supabase/server";

export const requireMember = cache(async () => {
  const db = await userClient();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: profile } = await db.from("profiles").select("id, email, role, member_id").eq("id", data.user.id).maybeSingle();
  if (!profile) redirect("/login");
  return { db, id: profile.id as string, email: profile.email as string, admin: profile.role === "admin", member: profile.member_id as string | null };
});

export async function requireAdmin() {
  const me = await requireMember();
  if (!me.admin) redirect("/");
  return me;
}
