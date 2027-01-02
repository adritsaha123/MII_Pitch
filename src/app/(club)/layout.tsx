import Link from "next/link";
import logo from "@/assets/mii-logo.webp";
import { Menu } from "@/components/menu";
import { NavLink } from "@/components/nav-link";
import { requireMember } from "@/lib/auth";
import { signOut } from "./actions";

export default async function Club({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  return (
    <>
      <a href="#main" className="absolute left-2 top-2 z-10 -translate-y-20 bg-white px-4 py-2 text-black focus:translate-y-0">Skip to content</a>
      <header className="band bg-black py-4 text-white">
        <div className="inner flex flex-wrap items-center font-sans font-medium [&_a]:no-underline [&_a:hover]:underline">
          <Link href="/" className="mr-auto"><img src={logo.src} width={235} height={50} alt="Michigan Interactive Investments, all pitches" className="h-11 w-auto md:h-[3.125rem]" /></Link>
          <Menu><nav aria-label="Main" className="wide:flex wide:gap-x-7">
            <NavLink href="/" under={["/pitches"]}>Pitches</NavLink>
            <NavLink href="/me">My pitches</NavLink>
            <NavLink href="/members">Members</NavLink>
            <NavLink href="/fund">Fund</NavLink>
            <NavLink href="/resources">Resources</NavLink>
            <NavLink href="/upload">Upload</NavLink>
            {(me.admin || me.seats.length > 0) && <NavLink href="/board">Board</NavLink>}
            {me.admin && <NavLink href="/review">Review</NavLink>}
          </nav>
          <form action={signOut}><button className="cursor-pointer py-2 hover:underline">Sign out</button></form></Menu>
        </div>
      </header>
      <main id="main">{children}</main>
    </>
  );
}
