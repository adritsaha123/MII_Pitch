import { NextResponse, type NextRequest } from "next/server";
import { requireMember } from "@/lib/auth";
import { searchStocks } from "@/lib/club";

/** Suggestions for the stock search box on the fund page. */
export async function GET(request: NextRequest) {
  await requireMember();
  const q = (request.nextUrl.searchParams.get("q") ?? "").replaceAll("\0", "").trim().slice(0, 40);
  return NextResponse.json(q ? await searchStocks(q) : [], { headers: { "Cache-Control": "private, no-store" } });
}
