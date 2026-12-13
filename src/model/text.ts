import { locale } from '../i18n';

// Text helpers. React escapes everything it renders, so the page never builds HTML from
// strings; these only clean what people type and recognise safe links.

// Control characters and invisible text-direction tricks (the server rejects them too).
const BAD_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

/** Trims and removes hidden characters; keeps line breaks only when multi is true. */
export function clean(s: unknown, multi = false): string {
  let t = String(s ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(BAD_CHARS, '');
  t = multi ? t.replace(/[ \u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : t.replace(/\n+/g, ' ');
  return t.trim();
}

export const okUrl = (u: unknown): boolean => /^https?:\/\/[^\s<>"'`]{1,290}$/i.test(String(u ?? ''));

export const host = (u: string): string => {
  try { return new URL(u).host.replace(/^www\./, ''); } catch { return 'link'; }
};

/** Splits text into plain parts and http(s) links, for rendering as React elements. */
export function splitLinks(s: string): { text: string; url?: string }[] {
  const parts = String(s).split(/(https?:\/\/[^\s<>"'`]*[^\s<>"'`.,;:!?)\]])/i);
  return parts.map((p, i) => (i % 2 && okUrl(p) ? { text: p.length > 50 ? p.slice(0, 47) + '…' : p, url: p } : { text: p }));
}

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDay = (s: string): Date => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y || 2000, (m || 1) - 1, d || 1);
};
export const fmtDay = (d: Date): string => d.toLocaleDateString(locale(), { month: 'short', day: 'numeric' });

/** Short random id for a new record: prefix + time + randomness (fits the server's path rule). */
export const uid = (p: string): string => {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return p + Date.now().toString(36) + (r[0] ?? 0).toString(36).slice(0, 5);
};
