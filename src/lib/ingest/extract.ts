import type { Deck } from "./pptx";

export type Flag = { field: string; reason: string };
export type Extraction = {
  kind: "pitch" | "update" | "meeting" | "fragment";
  ticker?: string;
  exchange?: string;
  direction?: "long" | "short";
  presenters: string[];
  pitchedOn?: string;
  dateSource?: "cover" | "file";
  horizonMinMonths?: number;
  horizonMonths: number;
  horizonAssumed: boolean;
  freshman: boolean;
  flags: Flag[];
};

const EXCHANGE =
  /\b(NYSE|NASDAQ|NASDAG|NSDQ|AMEX|LSE|BIT|KRX|HKEX|TSX|OTC|Copenhagen)\s*(?:GS|GM)?\s*[:\-]\s*\$?([A-Z][A-Z0-9.]{0,5}|\d{4,6})\b/i;
const ALIAS: Record<string, string> = { NASDAG: "NASDAQ", NSDQ: "NASDAQ" };
const SUFFIX: Record<string, string> = { HK: "HKEX", L: "LSE", MI: "BIT", KS: "KRX" };
const NOT_TICKER = new Set(
  "NYSE NASDAQ KRX LSE OTC RE XX XXX RTJ LONG SHORT BUY SELL HOLD PT USD EUR IRR CAGR MII LBO EV EBITDA ADR UIC IPO CEO CFO THE INC DCF NAV FCF".split(" "),
);
const NOT_NAME =
  /\b(inc|corp|corporation|company|holdings?|group|limited|ltd|plc|trust|partners|properties|growth|pitch|team|meeting|review|update|overview|summary|recommendation|price|target|upside|downside|current|implied|investments?|investor|michigan|interactive|conference|university|business|school|citi|capital|thesis|valuation|industry|risks?|special|situations?|restructuring|energy|solutions?|template|slide|title|name|holding|period|horizon|return|expected|long|short|buy|sell|hold|stock|shares?|technolog(?:y|ies)|therapeutics|healthcare|airlines?|goose|entertainment|senior|freshm[ae]n|project|case|draft|agenda|executive|january|february|march|april|may|june|july|august|september|october|november|december|new york|the|of|in|a|an|to|for|with|is|its)\b/i;

const PERSON = /^\p{Lu}[\p{L}'’.\-]*(?: (?:\p{Lu}[\p{L}'’.\-]*|von|van|de|der|del|la)){1,3}$/u;
const isPerson = (s: string) => PERSON.test(s) && !NOT_NAME.test(s) && !/^[A-Z .]+$/.test(s);

const LABELLED = /^(?:presented )?(?:by|analysts?|pitch team|pitch leads?|team(?: members)?|members)\b\s*:?\s*/i;

/** Lists ("A B, C D") and labelled lines are trusted; a lone capitalized phrase never is. */
function findPresenters(lines: string[], folderName?: string): { names: string[]; sure: boolean } {
  if (folderName && isPerson(folderName)) return { names: [folderName], sure: true };
  const trusted = new Set<string>();
  const lone = new Set<string>();
  let partial = false;
  for (const line of lines) {
    const parts = line
      .replace(LABELLED, "")
      .replace(/[\[\]*]/g, "")
      .split(/\s*(?:,|&|;|\||•|–|\band\b)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    const good = parts.filter(isPerson);
    if (!good.length) continue;
    const all = good.length === parts.length;
    if ((good.length >= 2 && good.length >= parts.length * 0.6) || (LABELLED.test(line) && all)) {
      good.forEach((n) => trusted.add(n));
      if (!all) partial = true;
    } else if (parts.length === 1) lone.add(good[0]);
  }
  const extra = [...lone].filter((n) => !trusted.has(n));
  return { names: [...trusted, ...extra], sure: trusted.size > 0 && !extra.length && !partial };
}

const UNIT = "(years?|yrs?|months?|mos?)";
// Every repeat is bounded, so hostile text can't make these patterns run for minutes.
const GAP = "\\s{0,2}";
const COUNT = "(\\d{1,3}(?:\\.\\d{1,2})?)";
const SPAN = `(?<![\\d.])${COUNT}${GAP}(?:[-–—]|to)?${GAP}(?:(?<!\\d)${COUNT})?${GAP}\\+?${GAP}[-–]?${GAP}${UNIT}\\b`;
const LABEL = "(?:holding period|hold period|time horizon|investment horizon|investment period|horizon|holding|period)";
const HORIZON = [
  new RegExp(`${LABEL}${GAP}(?:of|is)?${GAP}[:\\-–]?${GAP}${SPAN}`, "i"),
  new RegExp(`${SPAN}${GAP}${LABEL}`, "i"),
];

export function findHorizon(text: string): { min: number; max: number } | undefined {
  for (const re of HORIZON) {
    const m = text.match(re);
    if (!m) continue;
    const scale = /^y/i.test(m[3]) ? 12 : 1;
    const a = Number(m[1]) * scale;
    const b = m[2] ? Number(m[2]) * scale : a;
    if (a > 0 && b >= a && b <= 240) return { min: a, max: b };
  }
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
function iso(y: number, m: number, d: number): string | undefined {
  if (y < 100) y += 2000;
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
    ? t.toISOString().slice(0, 10)
    : undefined;
}
export function findDate(text: string): string | undefined {
  let m = text.match(new RegExp(`\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})\\b`, "i"));
  if (m) return iso(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ${MONTH},? (\\d{4})\\b`, "i"));
  if (m) return iso(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  m = text.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})\b/);
  if (m) return iso(+m[3], +m[1], +m[2]);
}

/** School year named in the archive path, as an inclusive date range. */
function schoolYear(path: string): [string, string] | undefined {
  const m = path.match(/(20\d\d)\s*-\s*(?:Winter\s*)?(20\d\d)/i);
  if (m && +m[2] === +m[1] + 1) return [`${m[1]}-08-01`, `${m[2]}-07-31`];
}

export function extract(raw: Deck, path: string, archivedOn?: string): Extraction {
  // The deck readers already do this. Repeating it means long runs of spaces can never slow the patterns below.
  const deck = { ...raw, slides: raw.slides.map((s) => s.map((l) => l.replace(/\s+/g, " "))) };
  const parts = path.split("/").map((p) => p.trim());
  const file = parts[parts.length - 1];
  const folders = parts.slice(1, -1);
  const cover = deck.slides.slice(0, 2).flat().slice(0, 40);
  const first = deck.slides[0] ?? [];
  const head = first.join("\n");
  const early = deck.slides.slice(0, 4).flat().join("\n");
  const flags: Flag[] = [];
  const flag = (field: string, reason: string) => flags.push({ field, reason });

  const freshman = /freshm[ae]n/i.test(path);
  let kind: Extraction["kind"] = "pitch";
  if (/general meeting/i.test(file)) kind = "meeting";
  else if (/\b(review|update|anti)\b/i.test(file.replace(/[_\-]/g, " ")) || /\b(pitch review|update|anti-pitch)\b/i.test(head))
    kind = "update";
  else if (deck.slides.length < 8 || /\b(template|structure|riders?|slides to add)\b/i.test(file.replace(/[_\-]/g, " "))) kind = "fragment";

  // The deepest folder whose ticker appears in the deck wins: old archives nest one pitch inside another.
  const body = deck.slides.flat().join("\n");
  const owned = folders.map((f) => f.match(/^\$?([A-Z0-9.]{1,10})(?:\s*\(.*?\))?\s*-\s*(.+)$/)).find(Boolean);
  const krx = folders.map((f) => f.match(/^KRX[_ ]*(\d{6})$/)?.[1]).find(Boolean);
  const candidates = [owned?.[1], krx, ...folders
    .map((f) => f.match(/^\$?([A-Z][A-Z0-9.]{0,7})(?=$|[ _(-])/)?.[1])
  ].filter((t): t is string => !!t && !NOT_TICKER.has(t))
    .reverse();
  const inBody = (t: string) => new RegExp(`(?<![A-Za-z0-9])${t.split(".")[0]}(?![A-Za-z0-9])`).test(body);
  const confirmed = candidates.find(inBody);
  const qualified = early.match(EXCHANGE);
  const loose = [...early.matchAll(/\$([A-Z]{1,5})\b|\(\$?([A-Z]{2,5})(?: [A-Z]{2})?\)/g)]
    .map((m) => m[1] ?? m[2])
    .find((t) => !NOT_TICKER.has(t));
  const quoted = qualified?.[2].toUpperCase();
  const ticker = quoted ?? confirmed ?? candidates[0] ?? loose;
  if (!ticker) flag("ticker", "No ticker found in the deck or folder name");
  else if (quoted && candidates.length && !candidates.some((t) => t.split(".")[0] === quoted.split(".")[0]))
    flag("ticker", `Deck says ${quoted} but the folder says ${candidates[0]}`);
  else if (!quoted && !confirmed)
    flag("ticker", candidates.length ? "Ticker comes only from the folder name" : "Ticker is a guess from the opening slides");

  const suffix = ticker?.match(/\.([A-Z]{1,2})$/)?.[1];
  const listed = (qualified?.[1].toUpperCase() ?? (krx ? "KRX" : suffix && SUFFIX[suffix])) || undefined;
  // "Nasdaq" also runs the Nordic exchanges, whose tickers mean nothing in New York.
  const nordic = listed === "NASDAQ" && /\b(helsinki|stockholm|copenhagen|finland|finnish|HEL)\b/i.test(early);
  const named = nordic ? "NASDAQ NORDIC" : listed && (ALIAS[listed] ?? listed);
  const abroad = !!named && /^(NYSE|NASDAQ|AMEX)$/.test(named) && /\beuros?\b|\bKRW\b|\bGBP\b|\bHKD\b|[€£₩]/i.test(head);
  const exchange = abroad ? undefined : named;
  if (abroad) flag("exchange", `Deck says ${named} but prices the stock in a foreign currency`);
  else if (ticker && !exchange) flag("exchange", "Exchange not stated, so prices can't be matched safely");

  const dir =
    early.match(/\b(?:recommendation|position)\b\s*:?\s*(long|buy|short|sell)\b/i)?.[1] ??
    early.match(/\b(long|buy|short)\s+recommendation\b/i)?.[1] ??
    head.match(/^\W*(long|short|buy)\b/im)?.[1] ??
    head.match(/\b(long|short)\s*$/im)?.[1];
  // An "upside" with no stated call points to a long, but a person confirms it.
  const implied = dir ? undefined : head.match(/\b(upside|downside)\b/i)?.[1];
  const direction = dir || implied ? (/long|buy|upside/i.test(dir ?? implied!) ? "long" : "short") : undefined;
  if (implied) flag("direction", `Inferred from "${implied}" on the cover`);
  else if (!direction) flag("direction", "No long or short recommendation found on the opening slides");

  let { names, sure } = findPresenters(first, owned?.[2]);
  if (!names.length) ({ names } = findPresenters(deck.slides[1] ?? [], undefined));
  if (!names.length) flag("presenters", "No presenter names found");
  else if (!sure) flag("presenters", "Names need checking");

  const range = schoolYear(path);
  const inRange = (d?: string) => !!d && (!range || (d >= range[0] && d <= range[1]));
  const coverDate = findDate(head) ?? findDate(cover.join("\n"));
  let pitchedOn: string | undefined;
  let dateSource: Extraction["dateSource"];
  if (inRange(coverDate)) [pitchedOn, dateSource] = [coverDate, "cover"];
  else {
    const saved = [deck.modified, archivedOn].find((d) => inRange(d));
    if (saved) [pitchedOn, dateSource] = [saved, "file"];
  }
  if (!pitchedOn) flag("date", coverDate ? `Date ${coverDate} falls outside the archive's school year` : "No reliable pitch date");
  else if (dateSource === "file") flag("date", "Date is the file's last edit, not a date in the deck");

  const horizon = findHorizon(body);
  return {
    kind, ticker, exchange, direction,
    presenters: names, pitchedOn, dateSource,
    horizonMinMonths: horizon?.min, horizonMonths: horizon?.max ?? 12, horizonAssumed: !horizon,
    freshman, flags,
  };
}
