import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/server";

/** Opens a stored PDF with a link that lasts a minute. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireMember();
  const { id } = await params;
  const { data } = z.uuid().safeParse(id).success ? await db.from("resources").select("path").eq("id", id).not("path", "is", null).maybeSingle() : { data: null };
  if (!data) return new NextResponse("File not found", { status: 404 });
  const link = await serviceClient().storage.from("resources").createSignedUrl(data.path, 60);
  if (link.error) return new NextResponse("The file could not be opened. Try again.", { status: 502 });
  return NextResponse.redirect(link.data.signedUrl);
}
