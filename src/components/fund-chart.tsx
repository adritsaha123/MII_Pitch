"use client";
import { useEffect, useRef, useState } from "react";
import { date } from "@/lib/format";
import { percent } from "@/lib/performance";

export type Day = [day: string, fund: number, bench: number, holdings: number];
/** The fund with a stock added. `from` is the day it joins, counted in chart days, and `values` runs from there. */
export type Extra = { name: string; from: number; values: number[] };
const H = 340, TOP = 14, BOTTOM = 30, LEFT = 58, RIGHT = 12;

/** Round steps that give about five gridlines. */
function ticks(lo: number, hi: number) {
  const raw = (hi - lo) / 5, unit = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let i = Math.floor(lo / step); i * step < hi + step; i++) out.push(i * step);
  return out;
}

export function FundChart({ days, bench, extra, name = "Club fund" }: { days: Day[]; bench: string; extra?: Extra | null; name?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);

  const values = [...days.flatMap((d) => [d[1], d[2]]), ...(extra?.values ?? [])];
  const top = Math.max(0.01, ...values), low = Math.min(0, ...values);
  // A brief dip just under zero fits in the margin, so it doesn't earn a whole gridline.
  const grid = ticks(low > -0.05 * top ? 0 : low, top);
  const [lo, hi] = [grid[0], grid.at(-1)!];
  // Enough decimals that neighbouring gridlines never share a label.
  const step = (grid[1] - grid[0]) * 100, digits = step >= 1 && Number.isInteger(+step.toFixed(6)) ? 0 : step >= 0.1 ? 1 : 2;
  const x = (i: number) => LEFT + (i / Math.max(1, days.length - 1)) * (width - LEFT - RIGHT);
  const y = (v: number) => TOP + ((hi - v) / (hi - lo)) * (H - TOP - BOTTOM);
  const line = (v: number[], from = 0) => v.map((n, i) => `${i ? "L" : "M"}${x(from + i).toFixed(1)},${y(n).toFixed(1)}`).join("");
  const years = days.flatMap((d, i) => (i && d[0].slice(0, 4) !== days[i - 1][0].slice(0, 4) ? [i] : []));
  // Under three years, the months are marked instead.
  const months = days.flatMap((d, i) => (i && d[0].slice(0, 7) !== days[i - 1][0].slice(0, 7) ? [i] : []));
  const marks = years.length > 2 ? years : months, wide = years.length > 2 ? 56 : 92;
  const every = Math.ceil(marks.length / Math.max(1, (width - LEFT) / wide));
  const shown = at === null ? null : days[at], added = at === null ? undefined : extra?.values[at - extra.from];
  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    setAt(Math.min(days.length - 1, Math.max(0, Math.round(((clientX - r.left - LEFT) / (width - LEFT - RIGHT)) * (days.length - 1)))));
  };
  const key = (e: React.KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, PageUp: 21, PageDown: -21 }[e.key];
    if (e.key === "Escape") return setAt(null);
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      return setAt(e.key === "Home" ? 0 : days.length - 1);
    }
    if (!move) return;
    e.preventDefault();
    setAt((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length - 1) + move)));
  };

  return (
    <figure className="mt-8">
      <figcaption className="flex flex-wrap gap-x-8 gap-y-2 font-sans text-small">
        <span className="flex items-center gap-2"><svg width="28" height="8" aria-hidden="true"><path d="M0 4H28" stroke="var(--color-black)" strokeWidth="2.5" /></svg>{name}</span>
        <span className="flex items-center gap-2"><svg width="28" height="8" aria-hidden="true"><path d="M0 4H28" stroke="var(--color-charcoal)" strokeOpacity="0.65" strokeWidth="2" strokeDasharray="5 3" /></svg>{bench}</span>
        {extra && <span className="flex items-center gap-2"><svg width="28" height="8" aria-hidden="true"><path d="M0 4H28" stroke="var(--color-red)" strokeWidth="2.5" /></svg>{extra.name}</span>}
      </figcaption>
      <div className="relative mt-3">
      <div ref={box} className="touch-pan-y" tabIndex={0} role="img" onKeyDown={key} onBlur={() => setAt(null)}
        aria-label={`Total return of ${name === "Club fund" ? "the club fund" : name} and the ${bench} from ${date(days[0][0])} to ${date(days.at(-1)![0])}.${extra ? ` ${extra.name}, it ends at ${percent(extra.values.at(-1)!)} instead of ${percent(days.at(-1)![1])}.` : ""} Use the arrow keys to read values. The figures are in the table below.`}
        onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={() => setAt(null)}>
        <svg width={width} height={H} className="block max-w-full font-sans text-small" aria-hidden="true">
          {grid.map((v) => <g key={v}>
            <path d={`M${LEFT} ${y(v)}H${width - RIGHT}`} className="rule" stroke={Math.abs(v) < 1e-9 ? "var(--color-charcoal)" : "var(--color-stone)"} />
            <text x={LEFT - 10} y={y(v) + 5} textAnchor="end" fill="var(--color-charcoal)">{(v * 100 || 0).toFixed(digits)}%</text>
          </g>)}
          {marks.filter((_, k) => k % every === 0).map((i) => x(i) < width - wide * 0.7 && <text key={i} x={x(i)} y={H - 8} fill="var(--color-charcoal)">{marks === years ? days[i][0].slice(0, 4) : date(days[i][0]).replace(/ \d+,/, "")}</text>)}
          <g className="draw">
          <path d={line(days.map((d) => d[2]))} fill="none" stroke="var(--color-charcoal)" strokeOpacity="0.65" strokeWidth="2" strokeDasharray="5 3" strokeLinejoin="round" />
          <path d={line(days.map((d) => d[1]))} fill="none" stroke="var(--color-black)" strokeWidth="2.5" strokeLinejoin="round" />
          {extra && <path d={line(extra.values, extra.from)} fill="none" stroke="var(--color-red)" strokeWidth="2.5" strokeLinejoin="round" />}
          </g>
          {shown && <g>
            <path d={`M${x(at!)} ${TOP}V${H - BOTTOM}`} stroke="var(--color-charcoal)" />
            {([2, 1] as const).map((k) => <circle key={k} cx={x(at!)} cy={y(shown[k])} r="5" fill={k === 1 ? "var(--color-black)" : "var(--color-white)"} stroke={k === 1 ? "var(--color-white)" : "var(--color-charcoal)"} strokeWidth="2" />)}
            {added !== undefined && <circle cx={x(at!)} cy={y(added)} r="5" fill="var(--color-red)" stroke="var(--color-white)" strokeWidth="2" />}
          </g>}
        </svg>
      </div>
        {/* Outside the image, so screen readers announce it. */}
        <div role="status">{shown && <div className="pointer-events-none absolute top-2 w-56 border border-black bg-white px-3 py-2 font-sans text-small" style={{ left: Math.max(0, Math.min(width - 224, x(at!) > width / 2 ? x(at!) - 236 : x(at!) + 12)) }}>
          <p className="font-medium">{date(shown[0])}</p>
          <p className="flex justify-between"><span>{name}</span><span>{percent(shown[1])}</span></p>
          {added !== undefined && <p className="flex justify-between"><span>{extra!.name}</span><span>{percent(added)}</span></p>}
          <p className="flex justify-between"><span>{bench}</span><span>{percent(shown[2])}</span></p>
          {days.some((d) => d[3] > 0) && <p className="flex justify-between"><span>Holdings</span><span>{shown[3]}</span></p>}
        </div>}</div>
      </div>
    </figure>
  );
}
