// Looks for people without details in U-M's published commencement programs (data/com/*.txt). Prints candidates; saves nothing.
import { createClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync } from "fs";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const NICK = ["nick nicholas nicolas", "alex alexander alexandra alexandre alexis", "rob robert bob", "matt matthew", "mike michael", "sam samuel samantha", "geoff geoffrey jeffrey", "jake jacob", "jack john jackson", "tim timothy", "sid siddharth sidarth sidharth siddhartha", "josh joshua", "teddy theodore edward", "max maxwell maximilian", "katie katherine kathryn kate", "ryan", "luke lucas", "danny daniel", "bella isabella", "abby abigail", "billy william will", "dana", "jenny jennifer", "charles charlie", "andrew andy", "tommy thomas", "raj", "jd james john", "nikki nicole", "pat patrick", "rocky rocco", "chris christopher", "eric erik", "david dave", "raymond ray", "ethan", "lev", "ben benjamin", "mia", "maria", "peter", "chandler", "cole", "cameron", "jay", "philip phillip", "spencer", "grant", "shiv", "ella eleanor", "lola"].map((g) => g.split(" "));
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’'`.]/g, "").toLowerCase().replace(/[^a-z\- ]/g, " ").trim();
const parts = (s: string) => norm(s).split(/[\s\-]+/).filter((w) => w && !["jr", "ii", "iii", "iv"].includes(w));
const same = (a: string, b: string) => a === b || NICK.some((g) => g.includes(a) && g.includes(b));
type G = { file: string; year: number; spring: boolean; degree: string; line: string; p: string[] };
const grads: G[] = [];
for (const f of readdirSync("data/com").filter((f) => f.endsWith(".txt"))) {
  let degree = "", field = "";
  for (const raw of readFileSync(`data/com/${f}`, "utf8").split("\n")) {
    const l = raw.trim();
    if (/^(Bachelor|Master|Doctor|Juris|Specialist|Artist|Executive|Graduate|Certificate)\b/i.test(l) && l.length < 90) { degree = l; continue; }
    if (!/^bachelor/i.test(degree)) continue;
    const p = parts(l.replace(/[*†‡§+#]/g, ""));
    if (p.length >= 2 && p.length <= 7 && l.length < 60) grads.push({ file: f.slice(0, 3), year: 2000 + +f.slice(1, 3), spring: f[0] !== "w", degree, line: l, p });
  }
}
async function main() {
  const { data, error } = await db.from("members").select("id, full_name, class_year, pitch_presenters(pitches(pitched_on))");
  if (error) throw error;
  for (const m of data as any[]) {
    if (process.argv.includes("--check") ? !m.class_year : m.class_year) continue;
    const dates = m.pitch_presenters.map((x: any) => x.pitches?.pitched_on).filter(Boolean).sort();
    const n = parts(m.full_name), first = n[0], last = n.slice(1).filter((w) => w !== "von" && w !== "de");
    const hits = grads.filter((g) => same(first, g.p[0]) && last.every((w) => g.p.slice(1).includes(w)) && g.p[g.p.length - 1] === last[last.length - 1]);
    const ok = hits.filter((g) => { const end = `${g.year}-${g.spring ? "05-15" : "12-31"}`; return !dates.length || (end >= dates[dates.length - 1] && g.year <= +dates[0].slice(0, 4) + 4); });
    console.log([m.full_name, m.class_year ?? "", dates[0] ?? "no date", dates.at(-1) ?? "", ok.map((g) => `${g.file} ${g.line} [${g.degree}]`).join(" ; ") || "-", hits.length - ok.length ? `(${hits.length - ok.length} out of range)` : ""].join(" | "));
  }
}
main();
