import Link from "next/link";
export function Choice({ label, options }: { label: string; options: { text: string; href: string; on: boolean }[] }) {
  return (
    <div role="group" aria-label={label}>
      <p className="label">{label}</p>
      <p className="mt-1 flex flex-wrap gap-x-5 font-sans">{options.map((o) => (
        <Link key={o.text} href={o.href} scroll={false} aria-current={o.on ? "true" : undefined}
          className={`py-2 ${o.on ? "font-medium decoration-2" : "no-underline hover:underline"}`}>{o.text}</Link>
      ))}</p>
    </div>
  );
}
