"use client";
import { Head } from "@/components/head";
export default function Failed({ reset }: { reset: () => void }) {
  return <Head title="This page didn’t load"><p className="mt-3 text-lead">The problem has been recorded.</p><button className="button mt-6" onClick={reset}>Try again</button></Head>;
}
