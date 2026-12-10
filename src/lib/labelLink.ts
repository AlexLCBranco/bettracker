// BT-86: a label can carry a link (a web address typed or pasted after the #label). The link belongs to that one bet
// (or dutch / rollover), never to every bet with the same label; the chip then shows a small ↗ that opens it.

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"]+/gi;

/** A web address as stored: http(s) only, at most 500 characters; '' when it is not one. */
export function cleanLink(v: unknown): string {
  if (typeof v !== 'string') return '';
  let t = v.trim();
  if (!t) return '';
  if (/^www\./i.test(t)) t = `https://${t}`;
  if (t.length > 500) return '';
  try {
    const u = new URL(t);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.') ? t : '';
  } catch {
    return '';
  }
}

/** "sofascore.com" for "https://www.sofascore.com/x": the label a link gets when none was typed. */
const hostOf = (link: string) => {
  try {
    return new URL(link).hostname.replace(/^www\./i, '');
  } catch {
    return 'link';
  }
};

/**
 * The label text typed in the editor (what follows the #), split into the label and its link: the first web address
 * is the link, every web address is taken out of the label. A link typed with no label gets its site's name as the
 * label (a chip is needed to carry it).
 */
export function splitLabelLink(text: string): { label: string; link: string } {
  const found = text.match(URL_RE) ?? [];
  const link = found.map(cleanLink).find(Boolean) ?? '';
  let label = text.replace(URL_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!label && link) label = hostOf(link);
  return { label, link: label ? link : '' };
}

/** What the editor shows for a label and its link: "lost by one https://…". */
export const joinLabelLink = (label: string, link: string | null | undefined) => [label, label && link ? link : ''].filter(Boolean).join(' ');
