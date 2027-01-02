import Link from "next/link";
import type { Slice } from "@/lib/fund";
import { percent, share } from "@/lib/performance";

export type Year = { year: string; fund: number; bench: number };
export type Pitch = { id: string; name: string; ticker: string; gain: number };
/** White at these strengths tells industries apart on black. */
const SHADES = [1, 0.72, 0.55, 0.4, 0.24];
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const whole = (n: number) => `${Math.round(n * 100)}`.replace("-", "−");
const points = (n: number) => `${Math.round(n * 100) < 0 ? "−" : "+"}${Math.abs(Math.round(n * 100))}`;

const Key = ({ items }: { items: [string, string][] }) => <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1 font-sans text-small">{items.map(([text, fill]) => <span key={text} className="flex items-center gap-2"><span className={`block size-3 ${fill}`} />{text}</span>)}</p>;

/** The fund and an index, year by year. `years` runs from oldest to newest. */
function Years({ years, bench }: { years: Year[]; bench: string }) {
  const all = years.flatMap((y) => [y.fund, y.bench]), top = Math.max(0.1, ...all), low = Math.min(0, ...all), span = top - low;
  const hi = top + span * 0.09, lo = low - span * (low < 0 ? 0.09 : 0), at = (v: number) => `${((hi - v) / (hi - lo)) * 100}%`;
  const step = [0.05, 0.1, 0.2, 0.5, 1, 2].find((s) => span / s <= 5) ?? 5, grid: number[] = [];
  for (let k = Math.ceil(lo / step); k * step <= hi; k++) grid.push(k * step);
  const column = { gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))` };
  return <div>
    <h2 className="text-h3">Return by year</h2>
    <Key items={[["Club fund", "bg-white"], [bench, "bg-white/45"]]} />
    <div role="img" aria-label={`Return of the club fund and the ${bench} each year. The figures are in the table under Every year, every index.`} className="mt-4 font-sans">
      <div className="relative ml-10 h-64">
        {grid.map((v) => <div key={v} className={`absolute inset-x-0 border-t ${Math.abs(v) < 1e-9 ? "border-white" : "border-white/25"}`} style={{ top: at(v) }}><span className="absolute right-full -translate-y-1/2 pr-1.5 text-[0.75rem] whitespace-nowrap text-white/75">{Math.abs(v) < 1e-9 ? "0%" : `${points(v)}%`}</span></div>)}
        <div className="absolute inset-0 grid" style={column}>{years.map((y) => <div key={y.year} className="relative" title={`${y.year}: club fund ${percent(y.fund)}, ${bench} ${percent(y.bench)}`}>
          {[y.fund, y.bench].map((v, i) => <div key={i} className={`absolute w-[38%] ${i ? "left-[52%] bg-white/45" : "left-[10%] bg-white"}`} style={{ top: at(Math.max(0, v)), height: `${(Math.abs(v) / (hi - lo)) * 100}%` }} />)}
          <span className={`absolute left-[29%] -translate-x-1/2 bg-black px-0.5 text-[0.75rem] leading-tight font-medium ${y.fund < 0 ? "mt-1" : "-mt-1 -translate-y-full"}`} style={{ top: at(y.fund) }}>{whole(y.fund)}</span>
        </div>)}</div>
      </div>
      {[(y: Year) => `’${y.year.slice(2, 4)}`, (y: Year) => points(y.fund - y.bench)].map((text, i) => <div key={i} className={`ml-10 grid pt-2 text-center text-[0.75rem] lg:max-xl:text-[0.6875rem] lg:max-xl:tracking-tighter xl:text-[0.8125rem] ${i ? "mt-1.5 border-t border-white/25" : "mt-2"}`} style={column}>{years.map((y) => <span key={y.year} className={y.fund > y.bench ? "font-medium" : "text-white/75"}>{text(y)}</span>)}</div>)}
    </div>
    <p className="mt-3 font-sans text-[0.8125rem] text-white/75">Bottom row: points ahead of or behind the {bench}. Bold years beat it.</p>
  </div>;
}

const arc = (from: number, to: number) => {
  const p = (r: number, t: number) => `${(84 + r * Math.sin(t * 2 * Math.PI)).toFixed(2)} ${(84 - r * Math.cos(t * 2 * Math.PI)).toFixed(2)}`, big = to - from > 0.5 ? 1 : 0, end = Math.min(to, from + 0.9999);
  return `M${p(83, from)}A83 83 0 ${big} 1 ${p(83, end)}L${p(50, end)}A50 50 0 ${big} 0 ${p(50, from)}Z`;
};
function Industries({ slices, stocks }: { slices: Slice[]; stocks: number }) {
  const whole = slices.reduce((n, s) => n + s.long + s.short, 0) || 1, rest = slices.find((s) => s.parts);
  const sums = slices.map((s) => (s.long + s.short) / whole);
  const parts = slices.flatMap((s, i) => { const from = sums.slice(0, i).reduce((a, b) => a + b, 0), cut = from + s.long / whole; return [{ s, i, from, to: cut, short: false }, { s, i, from: cut, to: cut + s.short / whole, short: true }].filter((p) => p.to - p.from > 1e-6); });
  return <div>
    <h2 className="text-h3">Industries today</h2>
    <Key items={[["Long: a bet it rises", "bg-white"], ["Short: a bet it falls", "hatch"]]} />
    <svg viewBox="0 0 168 168" role="img" aria-label="Share of the fund in each industry. The figures are listed below." className="mx-auto mt-5 block size-42">
      <defs>{SHADES.map((o, i) => <pattern key={o} id={`short-${i}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="white" fillOpacity={o} /></pattern>)}</defs>
      {parts.map(({ s, i, from, to, short }) => <path key={`${s.name}${short}`} d={arc(from, to)} fill={short ? `url(#short-${i})` : "white"} fillOpacity={short ? 1 : SHADES[i]} stroke="black" strokeWidth="1.5"><title>{`${s.name}${short ? ", short" : ""}: ${share(short ? s.short : s.long)}`}</title></path>)}
      <text x="84" y="89" textAnchor="middle" fontSize="28" fontWeight="600" fill="white" className="font-sans">{stocks}</text><text x="84" y="106" textAnchor="middle" fontSize="13" fill="white" fillOpacity="0.75" className="font-sans">{stocks === 1 ? "stock" : "stocks"}</text>
    </svg>
    <ul className="mt-5 space-y-1.5 font-sans text-small">{slices.map((s, i) => <li key={s.name} className="flex items-baseline gap-3"><span className="block size-3 flex-none bg-white" style={{ opacity: SHADES[i] }} /><span className="w-12 font-medium tabular-nums">{share(s.long + s.short)}</span><span className="text-white/75">{s.name}{s.short > 0 && <span className="sr-only">, {share(s.short)} of it short</span>}</span></li>)}</ul>
    {rest && <p className="mt-3 font-sans text-[0.8125rem] text-white/75">{rest.name}: {rest.parts!.map(([name, w]) => `${/^[A-Z]&/.test(name) ? name : name.toLowerCase()} ${share(w)}`).join(", ")}.</p>}
  </div>;
}

/** Winners run right from the line and losers run left, on one scale. */
function Pitches({ best, worst }: { best: Pitch[]; worst: Pitch[] }) {
  const all = [...best, ...worst].map((p) => p.gain), unit = Math.min(39 / Math.max(0.01, ...all), 21 / Math.max(0.01, ...all.map((g) => -g)));
  const list = (pitches: Pitch[]) => pitches.map((p) => { const up = p.gain >= 0, width = `${Math.abs(p.gain) * unit}%`; return (
    <li key={p.id} className="relative h-8">
      <Link prefetch={false} href={`/pitches/${p.id}`} className={`!absolute inset-y-0 flex items-center whitespace-nowrap no-underline hover:underline after:!inset-0 ${up ? "right-[60%] pr-2.5" : "left-[40%] pl-2.5"}`}>{up && p.name.length > 17 ? p.ticker : p.name}</Link>
      <span className={`absolute inset-y-1.5 ${up ? "left-[40%] bg-white" : "right-[60%] bg-white/45"}`} style={{ width }} />
      <span className="absolute inset-y-0 flex items-center font-medium tabular-nums" style={up ? { left: `calc(40% + ${width} + 0.5rem)` } : { right: `calc(60% + ${width} + 0.5rem)` }}>{percent(p.gain)}</span>
    </li>); });
  return <div>
    <h2 className="text-h3">{worst.length ? "Best and worst pitches" : "Open pitches"}</h2>
    <div className="relative mt-4 font-sans text-small"><span className="absolute inset-y-0 left-[40%] border-l border-white" /><ul>{list(best)}</ul>{worst.length > 0 && <ul className="pt-6">{list(worst)}</ul>}</div>
  </div>;
}

const Row = ({ name, children }: { name: string; children: React.ReactNode }) => <details className="ask min-w-0 flex-1 border-t border-white/25 md:open:order-last md:open:basis-full"><summary className="flex cursor-pointer justify-between gap-6 py-3.5 font-sans text-small font-medium">{name}<span className="sign" /></summary><div className="pb-8">{children}</div></details>;

/** Everything under the chart on the fund page, in about one screen. */
export function FundBoard({ years, bench, fund, rival, slices, stocks, pitches, rows, children }: {
  years: Year[]; bench: string; fund: { drawdown: number; volatility: number }; rival: { drawdown: number; volatility: number };
  slices: Slice[]; stocks: number; pitches: Pitch[]; rows: [string, React.ReactNode][]; children?: React.ReactNode;
}) {
  const ahead = years.filter((y) => y.fund > y.bench), lately = years.length - 1 - years.findLastIndex((y) => y.fund <= y.bench);
  const ranked = [...pitches].sort((a, b) => b.gain - a.gain), winners = ranked.filter((p) => p.gain > 0).length, many = ranked.length > 10;
  const tiles = [
    [`Years ahead of the ${bench}`, `${ahead.length} of ${years.length}`, !ahead.length ? "None so far" : lately > 1 ? `Including the last ${WORDS[lately] ?? lately}` : lately ? `Including ${years.at(-1)!.year.slice(0, 4)}` : `Most recently ${ahead.at(-1)!.year.slice(0, 4)}`],
    ["Open pitches making money", `${winners} of ${ranked.length}`, ranked[0] ? `Best: ${ranked[0].name}, ${percent(ranked[0].gain)}` : ""],
    ["Worst fall from a high", percent(fund.drawdown), `${bench} ${percent(rival.drawdown)}`],
    ["How much it swings in a year", share(fund.volatility), `${bench} ${share(rival.volatility)}`],
  ];
  return <section className="band bg-black text-white md:!py-12"><div className="inner">
    <dl className="grid grid-cols-2 gap-x-7 gap-y-7 font-sans md:grid-cols-4">{tiles.map(([name, value, note]) => <div key={name} className="border-t border-white pt-2.5"><dt className="text-small font-medium">{name}</dt><dd className="mt-1 text-[clamp(1.9rem,1.3rem+1.7vw,2.7rem)] leading-tight font-medium tracking-[-0.02em]">{value}</dd><dd className="text-[0.8125rem] text-white/75">{note}</dd></div>)}</dl>
    <div className="mt-10 grid gap-x-14 gap-y-12 md:max-lg:grid-cols-2 lg:grid-cols-3 lg:[&>div+div]:relative lg:[&>div+div]:before:absolute lg:[&>div+div]:before:inset-y-0 lg:[&>div+div]:before:-left-7 lg:[&>div+div]:before:border-l lg:[&>div+div]:before:border-white/25">
      <Years years={years} bench={bench} />
      <Industries slices={slices} stocks={stocks} />
      <Pitches best={many ? ranked.slice(0, 5) : ranked} worst={many ? ranked.slice(-5) : []} />
    </div>
    <div className="mt-10 flex flex-wrap gap-x-14 max-md:flex-col">{rows.map(([name, body]) => <Row key={name} name={name}>{body}</Row>)}</div>
    {children}
  </div></section>;
}
