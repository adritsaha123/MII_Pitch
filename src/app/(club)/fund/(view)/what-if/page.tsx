import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";

/** The form now sits beside the fund's chart. Old links keep working. */
export default async function WhatIf({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireMember();
  const q = Object.entries(await searchParams).flatMap(([k, v]) => { const one = [v ?? ""].flat()[0]; return /^(when|ticker|call|weight|date)$/.test(k) ? [[k, one.slice(0, 40)]] : []; });
  redirect(`/fund?${new URLSearchParams(q)}#try`);
}
