"use server";
import { redirect } from "next/navigation";
import { log } from "@/lib/log";
import { userClient } from "@/lib/supabase/server";
export async function signOut() {
  const db = await userClient();
  const { data } = await db.auth.getUser();
  // Ends this device's session only, so signing out on a laptop leaves the phone signed in.
  await db.auth.signOut({ scope: "local" });
  if (data.user) await log("sign_out", { user: data.user.id });
  redirect("/login");
}
