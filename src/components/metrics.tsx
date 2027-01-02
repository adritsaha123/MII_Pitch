import type { Metrics } from "@/lib/fund";
import { percent, share } from "@/lib/performance";

const ROWS: [string, (m: Metrics) => string][] = [
  ["Total return", (m) => percent(m.total)], ["Return per year", (m) => percent(m.annual)], ["Volatility", (m) => share(m.volatility)],
  ["Sharpe ratio", (m) => m.sharpe.toFixed(2).replace("-", "−")], ["Beta", (m) => m.beta.toFixed(2).replace("-", "−")], ["Alpha per year", (m) => percent(m.alpha)], ["Worst fall", (m) => percent(m.drawdown)],
];
export function MetricsTable({ columns }: { columns: [string, Metrics][] }) {
  return <>
    <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Metrics"><table className={columns.length > 2 ? "tight max-w-5xl" : "max-w-2xl"}>
      <thead><tr><th scope="col"><span className="sr-only">Metric</span></th>{columns.map(([name]) => <th key={name} scope="col" className="text-right">{name}</th>)}</tr></thead>
      <tbody>{ROWS.map(([name, show]) => <tr key={name}><th scope="row" className="py-3 font-normal not-in-[.bg-black]:border-stone">{name}</th>{columns.map(([k, m], i) => <td key={k} className={`text-right whitespace-nowrap ${i === (columns.length > 2 ? 0 : 1) ? "font-medium" : ""}`}>{show(m)}</td>)}</tr>)}</tbody>
    </table></div>
    <details className="mt-4 max-w-3xl"><summary className="cursor-pointer py-2 underline underline-offset-4">What these mean</summary>
      <dl className="mt-2 grid gap-x-8 gap-y-3 sm:grid-cols-2 [&_dt]:label">
        <div><dt>Volatility</dt><dd>How widely daily returns swing, scaled to a year.</dd></div>
        <div><dt>Sharpe ratio</dt><dd>Return above Treasury bills for each unit of volatility. Higher is better.</dd></div>
        <div><dt>Beta</dt><dd>How much it tends to move when the S&amp;P 500 moves 1%.</dd></div>
        <div><dt>Alpha</dt><dd>Yearly return beyond what its beta explains.</dd></div>
        <div><dt>Worst fall</dt><dd>The deepest drop from a high to a later low.</dd></div>
        <div><dt>Treasury bills</dt><dd>Measured with the BIL fund, day by day.</dd></div>
      </dl></details>
  </>;
}
