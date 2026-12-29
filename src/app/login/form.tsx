"use client";
import { useActionState, useState } from "react";
import { Submit } from "@/components/submit";
import { sendLink, type LoginState } from "./actions";

export function LoginForm({ expired }: { expired: boolean }) {
  const [state, action] = useActionState<LoginState, FormData>(sendLink, expired ? { message: "That link has expired or was already used. Request a new one." } : {});
  const [again, setAgain] = useState<LoginState | null>(null);
  if (state.sent && again !== state) return (
    <div role="status" className="mt-8 max-w-md space-y-4">
      <h2>Check your email</h2>
      <p>If {state.sent} can sign in, a link is on its way. It works once, on any device. Look in spam if it doesn’t arrive within a few minutes.</p>
      <button className="cursor-pointer py-2 underline underline-offset-4" onClick={() => setAgain(state)}>Use a different address</button>
    </div>
  );
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="mt-8 max-w-md space-y-5">
      <label className="label">University of Michigan email
        <input className="field" type="email" name="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="uniqname@umich.edu" />
      </label>
      <p role="alert">{state.message}</p>
      <Submit busy="Sending link">Email me a sign-in link</Submit>
    </form>
  );
}
