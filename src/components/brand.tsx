import Link from "next/link";
import logo from "@/assets/mii-logo.webp";
/** The logo alone, for pages outside the signed-in layout. */
export function Brand() {
  return <div className="band w-full py-6"><div className="inner"><Link href="/" className="inline-block"><img src={logo.src} width={300} height={64} alt="Michigan Interactive Investments" className="h-auto w-64 md:w-[19rem]" /></Link></div></div>;
}
