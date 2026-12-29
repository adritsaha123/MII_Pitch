import { NextResponse, type NextRequest } from "next/server";
import { requireMember } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/server";

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireMember();
  const { id } = await params;
  const { data: deck } = await db.from("decks").select("storage_path, original_name").eq("id", id).maybeSingle();
  if (!deck) return new NextResponse("Deck not found", { status: 404 });
  const { data, error } = await serviceClient().storage.from("decks")
    .createSignedUrl(deck.storage_path, 60, { download: deck.original_name.split("/").pop() });
  if (error) return new NextResponse("The deck could not be opened. Try again.", { status: 502 });
  return NextResponse.redirect(data.signedUrl);
}
