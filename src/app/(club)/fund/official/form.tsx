"use client";
import { useActionState } from "react";
import { StockSearch } from "@/components/stock-search";
import { Submit } from "@/components/submit";
import { buy, sell, undo, type TradeState } from "./actions";

export function BuyForm({ today }: { today: string }) {
  const [state, action] = useActionState<TradeState, FormData>(buy, {});
  return (
    <form action={action} onReset={(e) => state.ok || e.preventDefault()} className="mt-6 grid max-w-3xl gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><StockSearch key={state.ok ? state.message : "new"} /></div>
      <label className="label">Call<select className="field" name="call"><option value="long">Long</option><option value="short">Short</option></select></label>
      <label className="label">Weight when bought, %<input className="field" name="weight" type="number" inputMode="decimal" min={0.1} max={100} step="any" defaultValue={5} required /></label>
      <label className="label">Date bought<input className="field" name="date" type="date" min="2016-01-04" max={today} defaultValue={today} required /></label>
      <label className="label">Why (optional)<input className="field" name="note" maxLength={300} /></label>
      <div className="sm:col-span-2"><p role={state.ok ? "status" : "alert"} className="mb-4 empty:hidden">{state.message}</p><Submit busy="Adding">Add to the portfolio</Submit></div>
    </form>
  );
}
export function SellForm({ id, ticker, today, sold }: { id: string; ticker: string; today: string; sold?: boolean }) {
  const [state, action] = useActionState<TradeState, FormData>(sell, {});
  return (
    <details><summary className="cursor-pointer py-1 underline underline-offset-4">Change<span className="sr-only"> {ticker}</span></summary>
      {!sold && <form action={action} className="mt-2 w-44"><input type="hidden" name="id" value={id} />
        <label className="label">Date sold<input className="field" name="date" type="date" max={today} defaultValue={today} required /></label>
        <p role="alert" className="mt-2 empty:hidden">{state.message}</p>
        <button className="cursor-pointer py-2 underline underline-offset-4">Mark as sold</button></form>}
      <form action={undo}><input type="hidden" name="id" value={id} /><button className="cursor-pointer py-2 text-left underline underline-offset-4">Delete, it was a mistake</button></form>
    </details>
  );
}
