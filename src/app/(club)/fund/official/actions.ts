"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePosition } from "@/lib/auth";
import { findStock, priceBook } from "@/lib/club";
import { date } from "@/lib/format";
import { log } from "@/lib/log";

export type TradeState = { message?: string; ok?: boolean };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const Buy = z.object({ ticker: z.string().max(40), call: z.enum(["long", "short"]), weight: z.coerce.number().min(0.1).max(100), date: z.iso.date(), note: z.string().trim().max(300) });

/** The database also checks that this person is VP Investments. */
export async function buy(_: TradeState, form: FormData): Promise<TradeState> {
  const { db, id } = await requirePosition("investments");
  const f = Buy.safeParse(Object.fromEntries(form));
  if (!f.success) return { message: { weight: "Enter a weight from 0.1% to 100%.", date: "Enter the date it was bought." }[String(f.error.issues[0].path[0])] ?? "Check each field and try again." };
  const { call, weight, date: day, note } = f.data;
  if (day > today()) return { message: "The date can’t be in the future." };
  const book = await priceBook(), stock = await findStock(book, f.data.ticker);
  if (!stock) return { message: "Search for a stock and choose it from the list." };
  if (stock.ticker === "SPY") return { message: "Whatever isn’t in a stock already counts as the S&P 500 fund, so SPY can’t be added." };
  if (!stock.series) return { message: `Prices for ${stock.ticker} are being updated. Try again in a few minutes.` };
  const first = book.days[stock.series.findIndex((v) => v !== null)], end = stock.series.findLastIndex((v) => v !== null);
  if (day < first) return { message: `Prices for ${stock.ticker} begin on ${date(first)}. Enter that day or a later one.` };
  if (end < book.days.length - 1 && day >= book.days[end]) return { message: `${stock.ticker} stopped trading on ${date(book.days[end])}.` };
  const { error } = await db.from("official_positions").insert({ ticker: stock.ticker, direction: call, weight: weight / 100, bought_on: day, note: note || null });
  if (error) return { message: error.code === "23P01" ? `The portfolio already holds ${stock.ticker} at that time. Sell it first, or pick another date.` : "It was not saved. Try again." };
  await log("portfolio", { user: id, detail: `Added ${stock.ticker}` });
  revalidatePath("/fund", "layout");
  return { message: `${stock.ticker} is in the official portfolio.`, ok: true };
}
const Sale = z.object({ id: z.uuid(), date: z.iso.date() });
export async function sell(_: TradeState, form: FormData): Promise<TradeState> {
  const { db, id } = await requirePosition("investments");
  const f = Sale.safeParse(Object.fromEntries(form));
  if (!f.success) return { message: "Enter the date it was sold." };
  if (f.data.date > today()) return { message: "The date can’t be in the future." };
  const { data, error } = await db.from("official_positions").update({ sold_on: f.data.date }).eq("id", f.data.id).is("sold_on", null).lt("bought_on", f.data.date).select("ticker").maybeSingle();
  if (error || !data) return { message: "Enter a date after it was bought." };
  await log("portfolio", { user: id, detail: `Sold ${data.ticker}` });
  revalidatePath("/fund", "layout");
  return {};
}
export async function undo(form: FormData) {
  const { db, id } = await requirePosition("investments");
  const { data, error } = await db.from("official_positions").delete().eq("id", z.uuid().parse(form.get("id"))).select("ticker").maybeSingle();
  if (error) throw new Error("The line could not be deleted");
  if (data) await log("portfolio", { user: id, detail: `Deleted ${data.ticker}, entered by mistake` });
  revalidatePath("/fund", "layout");
}
