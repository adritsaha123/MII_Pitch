export type Holding = { ticker: string; held: boolean; weight: number | null };
const YES = /^(y|yes|true|1|hold|holding|held|own|owned)$/i;
const NO = /^(n|no|false|0|not held|not holding|sold|out)$/i;

/** Reads "TWLO, holding, 5%" lines from a spreadsheet export or pasted text. */
export function parseHoldings(text: string): { rows: Holding[] } | { error: string } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, "").trim()));
  const rows = new Map<string, Holding>();
  const first = lines.findIndex((l) => l.some(Boolean));
  for (const [i, [name = "", state = "", size = ""]] of lines.entries()) {
    if (!name && !state) continue;
    if (i === first && /^(ticker|tickers|symbol|stock|name|company)$/i.test(name)) continue;
    const at = `Line ${i + 1}`;
    const typed = name.replace(/^\$/, "");
    const ticker = typed.toUpperCase();
    // Checked before upper-casing, which turns some foreign letters into plain ones.
    if (!/^[A-Za-z0-9.\-]{1,12}$/.test(typed)) return { error: `${at}: “${name.slice(0, 30)}” isn’t a ticker.` };
    if (!YES.test(state) && !NO.test(state)) return { error: `${at}: put the ticker first, then “holding” or “not holding”. This line starts with ${ticker}.` };
    if (rows.has(ticker)) return { error: `${at}: ${ticker} is listed twice.` };
    // A bare 0.05 could mean 5% or 0.05%, and 5,5% splits into two columns, so the sign is required.
    if (size && !/^(?:\d+(?:\.\d+)?|\.\d+)\s*%$/.test(size)) return { error: `${at}: write the weight for ${ticker} as a percentage, such as 5% or 5.5%.` };
    const n = size ? Number(size.replace("%", "")) : null;
    if (n !== null && !(n >= 0.01 && n <= 100)) return { error: `${at}: the weight must be a percentage from 0.01 to 100, such as 5%.` };
    rows.set(ticker, { ticker, held: YES.test(state), weight: n === null ? null : n / 100 });
    if (rows.size > 500) return { error: "The list is limited to 500 tickers." };
  }
  return rows.size ? { rows: [...rows.values()] } : { error: "The list is empty." };
}
