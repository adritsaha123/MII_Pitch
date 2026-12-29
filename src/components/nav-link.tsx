"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function NavLink({ href, under, children }: { href: string; under?: string[]; children: React.ReactNode }) {
  const path = usePathname();
  const here = path === href || [...(under ?? []), ...(href === "/" ? [] : [href])].some((p) => path.startsWith(`${p}/`));
  return <Link href={href} aria-current={here ? "page" : undefined} className="py-2 aria-[current]:underline aria-[current]:decoration-2">{children}</Link>;
}
