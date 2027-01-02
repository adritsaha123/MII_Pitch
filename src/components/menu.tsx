"use client";
import { useState } from "react";

/** The main menu. In a narrow window it folds into a three-bar button. */
export function Menu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-expanded={open} aria-controls="menu" aria-label="Menu" onClick={() => setOpen(!open)} className="-mr-2.5 flex size-11 cursor-pointer flex-col items-center justify-center gap-[0.4rem] wide:hidden">
      {[0, 1, 2].map((i) => <span key={i} className={`h-[2px] w-6 bg-white transition-transform ${open ? ["translate-y-[calc(0.4rem+2px)] rotate-45", "invisible", "-translate-y-[calc(0.4rem+2px)] -rotate-45"][i] : ""}`} />)}
    </button>
    <div id="menu" onClick={(e) => { if ((e.target as Element).closest("a")) setOpen(false); }} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
      className={`${open ? "block" : "hidden"} w-full pt-3 wide:flex wide:w-auto wide:items-center wide:gap-8 wide:pt-0 max-wide:text-lead max-wide:[&_:is(a,button)]:block max-wide:[&_:is(a,button)]:w-full max-wide:[&_:is(a,button)]:border-t max-wide:[&_:is(a,button)]:border-white/25 max-wide:[&_:is(a,button)]:py-3 max-wide:[&_button]:text-left`}>{children}</div>
  </>;
}
