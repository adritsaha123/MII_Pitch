"use client";
import { useFormStatus } from "react-dom";
export function Submit({ children, busy }: { children: React.ReactNode; busy: string }) {
  const { pending } = useFormStatus();
  return <button className="button" disabled={pending}>{pending ? busy : children}</button>;
}
