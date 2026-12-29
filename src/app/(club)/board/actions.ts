"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { log } from "@/lib/log";
import { isPosition, POSITIONS, type PositionName } from "@/lib/positions";

export type SeatState = { message?: string; ok?: boolean };
const Seat = z.object({ position: z.custom<PositionName>(isPosition), email: z.string().trim().toLowerCase().regex(/^[a-z0-9._+-]{1,64}@umich\.edu$/) });

export async function addSeat(_: SeatState, form: FormData): Promise<SeatState> {
  const { db, id } = await requireAdmin();
  const f = Seat.safeParse(Object.fromEntries(form));
  if (!f.success) return { message: f.error.issues[0].path[0] === "email" ? "Enter a umich.edu address." : "Choose a position." };
  const { error } = await db.from("board_seats").insert(f.data);
  if (error) return { message: error.code === "23505" ? "That person already holds this position." : "The position was not saved. Try again." };
  await log("board", { user: id, detail: `${POSITIONS[f.data.position].title} given` });
  revalidatePath("/board");
  return { message: `${f.data.email} is now ${POSITIONS[f.data.position].title}.`, ok: true };
}
export async function removeSeat(form: FormData) {
  const { db, id } = await requireAdmin();
  const f = Seat.parse(Object.fromEntries(form));
  const { error } = await db.from("board_seats").delete().eq("position", f.position).eq("email", f.email);
  if (error) throw new Error("The position could not be removed");
  await log("board", { user: id, detail: `${POSITIONS[f.position].title} removed` });
  revalidatePath("/board");
}
