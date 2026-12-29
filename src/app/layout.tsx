import type { Metadata, Viewport } from "next";
import { EB_Garamond, Hanken_Grotesk } from "next/font/google";
import "./globals.css";

const garamond = EB_Garamond({ subsets: ["latin"], variable: "--garamond" });
const grotesk = Hanken_Grotesk({ subsets: ["latin"], variable: "--grotesk" });
export const metadata: Metadata = { title: "MII Pitch Record", description: "Past pitches of Michigan Interactive Investments", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#000000" };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${garamond.variable} ${grotesk.variable}`}><body>{children}</body></html>;
}
