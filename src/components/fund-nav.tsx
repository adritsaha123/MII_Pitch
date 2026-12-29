import Link from "next/link";
const PAGES = [["/fund", "Every pitch"], ["/fund/official", "Official portfolio"], ["/fund/challenge", "Challenge"]] as const;
export function FundNav({ at }: { at: (typeof PAGES)[number][0] }) {
  return <nav aria-label="Fund pages" className="mt-6 flex flex-wrap gap-x-7 font-sans font-medium">{PAGES.map(([href, text]) => (
    <Link key={href} href={href} aria-current={at === href ? "page" : undefined} className={`py-2 ${at === href ? "decoration-2" : "no-underline hover:underline"}`}>{text}</Link>))}</nav>;
}
