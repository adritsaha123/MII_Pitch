"use client";
import { useActionState } from "react";
import { saveDetails, type DetailState } from "@/app/(club)/me/actions";
import { Submit } from "./submit";
export type Details = { class_year: number | null; major: string | null; workplace: string | null; work_when: string | null; linkedin: string | null };

/** What the directory shows about one person. The database allows only that person or an admin to save it. */
export function DetailsForm({ member, now }: { member: string; now: Details }) {
  const [state, action] = useActionState<DetailState, FormData>(saveDetails, {});
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="mt-6 grid max-w-3xl gap-5 sm:grid-cols-2">
      <input type="hidden" name="member" value={member} />
      <label className="label">Class year<input className="field" name="class_year" type="number" inputMode="numeric" min={1998} max={2040} defaultValue={now.class_year ?? ""} placeholder="2027" /></label>
      <label className="label">Major<input className="field" name="major" maxLength={80} defaultValue={now.major ?? ""} placeholder="Business" /></label>
      <label className="label">Workplace<input className="field" name="workplace" maxLength={80} autoComplete="organization" defaultValue={now.workplace ?? ""} placeholder="Company name" /></label>
      <label className="label">When you work there<input className="field" name="work_when" maxLength={40} defaultValue={now.work_when ?? ""} placeholder="Summer 2026, or Since 2024" /></label>
      <label className="label sm:col-span-2">LinkedIn profile<input className="field" name="linkedin" inputMode="url" maxLength={300} defaultValue={now.linkedin ?? ""} placeholder="linkedin.com/in/your-name" /></label>
      <div className="sm:col-span-2"><p role={state.saved ? "status" : "alert"} className="mb-4">{state.message}</p><Submit busy="Saving">Save details</Submit></div>
    </form>
  );
}
