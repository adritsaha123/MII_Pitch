"use client";
import { useActionState } from "react";
import { Submit } from "@/components/submit";
import { POSITIONS } from "@/lib/positions";
import { addSeat, type SeatState } from "./actions";

export function SeatForm() {
  const [state, action] = useActionState<SeatState, FormData>(addSeat, {});
  return (
    <form action={action} className="mt-6 grid max-w-3xl gap-5 sm:grid-cols-2">
      <label className="label">Position<select className="field" name="position">{Object.entries(POSITIONS).map(([k, p]) => <option key={k} value={k}>{p.title}</option>)}</select></label>
      <label className="label">Address<input className="field" name="email" type="email" required maxLength={80} autoCapitalize="none" placeholder="uniqname@umich.edu" /></label>
      <div className="sm:col-span-2"><p role={state.ok ? "status" : "alert"} className="mb-4 empty:hidden">{state.message}</p><Submit busy="Saving">Give position</Submit></div>
    </form>
  );
}
