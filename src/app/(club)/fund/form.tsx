"use client";
import { useActionState } from "react";
import { Submit } from "@/components/submit";
import { saveHoldings, type HoldingsState } from "./actions";

export function HoldingsForm({ current }: { current: string }) {
  const [state, action] = useActionState<HoldingsState, FormData>(saveHoldings, {});
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="mt-5 max-w-xl space-y-5">
      <label className="label">Tickers, one per line
        <textarea className="field" name="list" rows={6} defaultValue={current} placeholder={"TWLO, holding, 5%\nTDOC, not holding"} />
      </label>
      <label className="label">Or a CSV file with the same columns, used instead of the text above
        <input className="field" type="file" name="file" accept=".csv,.txt,text/csv,text/plain" />
      </label>
      <p role="alert" className="min-h-6">{state.message}</p>
      <Submit busy="Saving">Save holdings list</Submit>
    </form>
  );
}
