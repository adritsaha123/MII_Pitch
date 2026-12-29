/** The profile address in one fixed form, "" for an empty box, or null when it isn't a LinkedIn profile. */
export function profileLink(typed: string): string | null {
  const t = typed.trim();
  if (!t) return "";
  const slug = t.match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+)\/?(?:[?#]\S*)?$/i)?.[1];
  if (!slug) return null;
  let plain: string;
  try { plain = decodeURIComponent(slug); } catch { return null; }
  if (!/^[\p{L}\p{M}\p{N}_-]+$/u.test(plain)) return null;
  const safe = encodeURIComponent(plain);
  return /^[A-Za-z0-9%_-]{2,150}$/.test(safe) ? `https://www.linkedin.com/in/${safe}` : null;
}
/** Opens a search in the reader's own LinkedIn account, for people whose profile we don't have. */
export const searchLink = (name: string) => `https://www.linkedin.com/search/results/people/?${new URLSearchParams({ keywords: `${name} University of Michigan` })}`;
