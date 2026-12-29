"use server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { log } from "@/lib/log";

export type LoginState = { message?: string; sent?: string };

export async function sendLink(_: LoginState, form: FormData): Promise<LoginState> {
  const email = z.email().max(200).safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { message: "Enter a complete email address." };
  const site = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`);
  if (!site) return { message: "Sign-in isn’t set up on this address yet." };
  // The usual flow ties a link to the browser that asked for it, which fails when an iPhone's mail app opens it.
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false } });
  const { error } = await db.auth.signInWithOtp({ email: email.data, options: { emailRedirectTo: `${site}/auth/confirm` } });
  await log("link_requested", { ok: !error, detail: `${email.data.endsWith("@umich.edu") ? "umich.edu" : "Another domain"}${error ? `: ${error.code ?? error.status ?? "failed"}` : ""}` });
  if (error?.status === 429) return { message: "Too many sign-in emails were requested. Wait a while, then try again." };
  // Same answer whether or not the address is allowed, so the form can't be used to find the admin.
  return { sent: email.data };
}
