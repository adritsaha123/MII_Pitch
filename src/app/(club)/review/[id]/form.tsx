"use client";
import { useActionState } from "react";
import { Submit } from "@/components/submit";
import { save, type ReviewState } from "./actions";

export type Values = { company: string; ticker: string; exchange: string; direction: string; pitched_on: string; horizon: string; presenters: string };
export function ReviewForm({ id, values: v, notes }: { id: string; values: Values; notes: Record<string, string> }) {
  const [state, action] = useActionState<ReviewState, FormData>(save, {});
  const note = (k: string) => notes[k] && <span className="mt-1 block font-serif text-body font-normal">{notes[k]}</span>;
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="mt-8 grid max-w-3xl gap-6 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <label className="label">Ticker<input className="field" name="ticker" defaultValue={v.ticker} maxLength={12} required />{note("ticker")}</label>
      <label className="label">Exchange<input className="field" name="exchange" defaultValue={v.exchange} maxLength={30} required />{note("exchange")}</label>
      <label className="label">Company (optional)<input className="field" name="company" defaultValue={v.company} maxLength={120} /></label>
      <label className="label">Call<select className="field" name="direction" defaultValue={v.direction} required><option value="">Choose</option><option value="long">Long</option><option value="short">Short</option></select>{note("direction")}</label>
      <label className="label">Pitch date<input className="field" type="date" name="pitched_on" defaultValue={v.pitched_on} required />{note("date")}</label>
      <label className="label">Horizon in months<input className="field" name="horizon" inputMode="decimal" defaultValue={v.horizon} />
        <span className="mt-1 block font-serif text-body font-normal">Leave empty if the deck doesn’t say. One year is then assumed.</span></label>
      <label className="label sm:col-span-2">Presenters, one per line<textarea className="field" name="presenters" rows={8} defaultValue={v.presenters} required />{note("presenters")}</label>
      <div className="sm:col-span-2"><p role="alert" className="mb-3 min-h-6">{state.message}</p><Submit busy="Saving">Save and open next</Submit></div>
    </form>
  );
}
