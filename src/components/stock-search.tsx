"use client";
import { useEffect, useId, useRef, useState } from "react";

type Stock = { ticker: string; name: string };
const show = (s: Stock) => (s.name ? `${s.ticker}, ${s.name}` : s.ticker);

/** A search box that suggests stocks by ticker or name. The form sends the chosen ticker, or the typed text if nothing was chosen. */
export function StockSearch({ start = null, typed = "", label = "Stock", onPick }: { start?: Stock | null; typed?: string; label?: string; onPick?: (s: Stock) => void }) {
  const id = useId(), box = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(start ? show(start) : typed);
  const [picked, setPicked] = useState(start);
  const [found, setFound] = useState<Stock[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const q = text.trim();

  // The page arrives in pieces, so the browser can miss the part the address points to.
  useEffect(() => {
    if (location.hash === "#chart" || location.hash === "#try") (document.querySelector("#try [role=alert]") ?? document.querySelector(location.hash))?.scrollIntoView();
  }, []);

  useEffect(() => {
    if (picked || !q || !open) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const res = await fetch(`/fund/stocks?${new URLSearchParams({ q })}`, { signal: stop.signal });
        if (!res.ok || res.redirected) throw new Error();
        const list = await res.json();
        // A slow answer to an earlier search must not replace a newer one.
        if (!stop.signal.aborted) { setFound(list); setFailed(false); setAt(0); }
      } catch { if (!stop.signal.aborted) { setFound(null); setFailed(true); } }
    }, 180);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [q, picked, open]);

  const list = open && !picked && q && found ? found : [];
  const pick = (s: Stock) => {
    // With `onPick`, the box hands the stock over and clears for the next one.
    if (onPick) { onPick(s); setText(""); setFound(null); box.current?.focus(); return; }
    setPicked(s); setText(show(s)); setOpen(false); setFound(null); box.current?.focus();
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); }
    // Enter must not send the whole form while someone is only looking for a stock.
    else if (!list.length) { if (onPick && e.key === "Enter") e.preventDefault(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((at + 1) % list.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((at + list.length - 1) % list.length); }
    else if (e.key === "Enter") { e.preventDefault(); pick(list[at]); }
  };
  const message = !open || picked || !q ? "" : failed ? "Search isn’t working right now. Try again." : found && !found.length ? `No stock matches “${q}”.` : "";
  return (
    <div className="relative">
      <label className="label" htmlFor={`${id}-box`}>{label}</label>
      <input ref={box} id={`${id}-box`} className="field" type="text" required={!onPick} placeholder="Ticker or company" maxLength={160}
        role="combobox" aria-expanded={list.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={list.length ? `${id}-${at}` : undefined}
        autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search"
        value={text} onChange={(e) => { setText(e.target.value); setPicked(null); setOpen(true); }}
        onFocus={(e) => { setOpen(true); if (picked) e.target.select(); }} onBlur={() => setOpen(false)} onKeyDown={keys} />
      {!onPick && <input type="hidden" name="ticker" value={picked?.ticker ?? q.slice(0, 40)} />}
      <ul id={`${id}-list`} role="listbox" aria-label="Matching stocks" hidden={!list.length} className="absolute inset-x-0 z-10 -mt-px border border-black bg-white font-sans text-small">
        {list.map((s, i) => (
          // Pressing must not take focus from the box, or the list would close before the click lands.
          <li key={s.ticker} id={`${id}-${i}`} role="option" aria-selected={i === at} className={`grid cursor-pointer grid-cols-[4.5rem_minmax(0,1fr)] px-3 py-3 ${i === at ? "bg-stone" : ""}`}
            onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAt(i)} onClick={() => pick(s)}>
            <span className="font-medium">{s.ticker}</span><span>{s.name}</span>
          </li>))}
      </ul>
      <p role="status" className="font-sans text-small [&:not(:empty)]:mt-2">{message}</p>
    </div>
  );
}
