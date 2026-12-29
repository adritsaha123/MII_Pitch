import Link from "next/link";
import { Brand } from "@/components/brand";
import { Head } from "@/components/head";
export default function NotFound() {
  return <main><div className="bg-black"><Brand /></div><Head title="Page not found"><p className="mt-6"><Link href="/" className="button">See all pitches</Link></p></Head></main>;
}
