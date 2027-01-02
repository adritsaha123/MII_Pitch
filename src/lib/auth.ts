import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { PositionName } from "./positions";
import { signedInId } from "./supabase/claims";
import { userClient } from "./supabase/server";

export const requireMember = cache(async () => {
  const db = await userClient();
  const id = await signedInId(db);
  if (!id) redirect("/login");
  const [{ data: profile }, { data: seats }] = await Promise.all([
    db.from("profiles").select("id, email, role, member_id").eq("id", id).maybeSingle(),
    db.from("board_seats").select("position, email"),
  ]);
  if (!profile) redirect("/login");
  const admin = profile.role === "admin", held = (seats ?? []).filter((s) => s.email === profile.email).map((s) => s.position as PositionName);
  // Admins hold every position. The database applies the same rule to every write.
  return { db, id: profile.id as string, email: profile.email as string, admin, member: profile.member_id as string | null, seats: held, holds: (p: PositionName) => admin || held.includes(p) };
});

export async function requireAdmin() {
  const me = await requireMember();
  if (!me.admin) redirect("/");
  return me;
}

export async function requirePosition(position: PositionName) {
  const me = await requireMember();
  if (!me.holds(position)) redirect("/");
  return me;
}
