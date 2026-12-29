"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { profileLink } from "@/lib/linkedin";
import { log } from "@/lib/log";

export type LinkState = { message?: string };
export async function linkName(_: LinkState, form: FormData): Promise<LinkState> {
  const { db, id } = await requireMember();
  const member = z.uuid().safeParse(form.get("member"));
  if (!member.success) return { message: "Choose your name from the list." };
  const { error } = await db.rpc("claim_member", { p_member: member.data });
  if (error) return { message: /taken/.test(error.message) ? "Another account already uses that name. If it’s yours, ask an admin to free it." : /already linked/.test(error.message) ? "Your account already has a name. Reload the page to see it." : "Your name was not saved. Try again." };
  await log("name_linked", { user: id, detail: member.data });
  redirect("/me");
}
export type DetailState = { message?: string; saved?: boolean };
const line = (max: number) => z.string().trim().max(max).regex(/^[^\p{C}<>]*$/u);
const Details = z.object({ member: z.uuid(), class_year: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1998).max(2040)]), major: line(80), workplace: line(80), work_when: line(40), linkedin: z.string().max(300).transform((v, ctx) => profileLink(v) ?? (ctx.addIssue({ code: "custom" }), z.NEVER)) });
/** The database decides whether this account may edit this person. */
export async function saveDetails(_: DetailState, form: FormData): Promise<DetailState> {
  const { db, id } = await requireMember();
  const f = Details.safeParse(Object.fromEntries(form));
  if (!f.success) {
    const field = f.error.issues[0].path[0];
    return { message: field === "class_year" ? "Enter a class year from 1998 to 2040, or leave it empty." : field === "linkedin" ? "Paste the address of a LinkedIn profile, such as linkedin.com/in/your-name." : "Use plain text in each field." };
  }
  const { error } = await db.rpc("save_member_details", { p_member: f.data.member, p_class_year: f.data.class_year, p_major: f.data.major, p_workplace: f.data.workplace, p_when: f.data.work_when, p_linkedin: f.data.linkedin });
  if (error) return { message: error.code === "42501" ? "You can only change your own details." : "Your details were not saved. Try again." };
  await log("details", { user: id, detail: f.data.member });
  revalidatePath("/", "layout");
  return { message: "Saved. The member directory shows this now.", saved: true };
}
/** People can undo their own link, and admins anyone's. The database checks which. */
export async function unlinkName(form: FormData) {
  const { db, id } = await requireMember();
  const member = z.uuid().parse(form.get("member"));
  const { error } = await db.rpc("release_member", { p_member: member });
  if (error && !/not linked/.test(error.message)) throw new Error("The name could not be unlinked");
  if (!error) await log("name_unlinked", { user: id, detail: member });
  redirect(form.get("back") === "member" ? `/members/${member}` : "/me");
}
