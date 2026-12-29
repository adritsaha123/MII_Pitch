"use client";
import { useActionState } from "react";
import { Submit } from "@/components/submit";
import { linkName, type LinkState } from "./actions";
export function NameForm({ names }: { names: { id: string; full_name: string }[] }) {
  const [state, action] = useActionState<LinkState, FormData>(linkName, {});
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="max-w-md space-y-5">
      <label className="label">Your name<select className="field" name="member" defaultValue="" required><option value="" disabled>Choose</option>{names.map((n) => <option key={n.id} value={n.id}>{n.full_name}</option>)}</select></label>
      <p role="alert">{state.message}</p>
      <Submit busy="Saving">Show my pitches</Submit>
    </form>
  );
}
