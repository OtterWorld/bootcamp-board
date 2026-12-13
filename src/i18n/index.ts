// UI languages (spec/i18n). Catalogs are flat JSON files; missing Russian texts fall back to English.
import { useSyncExternalStore } from 'react';
import en from './en.json';
import ru from './ru.json';
import ruLib from './ru.library.json';

export type Lang = 'en' | 'ru';
export const LANGS: Lang[] = ['en', 'ru'];
type Catalog = Record<string, string>;
const CATALOGS: Record<Lang, Catalog> = { en, ru };
const KEY = 'opsLang';

function read(): Lang {
  try { const v = localStorage.getItem(KEY); return v === 'ru' ? 'ru' : 'en'; } catch { return 'en'; }
}
let lang: Lang = read();
const listeners = new Set<() => void>();
if (typeof document !== 'undefined') document.documentElement.lang = lang;

export const getLang = () => lang;
export function setLang(l: Lang) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* storage blocked */ }
  document.documentElement.lang = l;
  listeners.forEach(f => f());
}
export const useLang = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, getLang);

/** Message for a key, with {placeholders} filled in as plain text. */
export function t(key: string, params?: Record<string, string | number>): string {
  const s = CATALOGS[lang][key] ?? (en as Catalog)[key] ?? key;
  return params ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : s;
}
/** Counted message: picks key.one / key.few / key.many / key.other; {n} is the count. */
export function tn(key: string, n: number, params?: Record<string, string | number>): string {
  const form = new Intl.PluralRules(lang).select(n);
  const k = CATALOGS[lang][key + '.' + form] !== undefined || (en as Catalog)[key + '.' + form] !== undefined ? key + '.' + form : key + '.other';
  return t(k, { n, ...params });
}
export const locale = () => (lang === 'ru' ? 'ru-RU' : 'en-GB');

// ---------- library texts (skills, areas, routes, goal builder blocks) ----------
type LibSkill = { name: string; doneWhen: string; why: string };
type LibBlock = { text?: string; line?: string; title?: string; label?: string };
const LIB = ruLib as unknown as {
  skills: Record<string, LibSkill>; areas: Record<string, [string, string]>; paths: Record<string, { headline: string; style: string }>;
  blocks: Record<string, LibBlock>; topics: Record<string, [string, string]>;
};

export function skillText(s: { id: string; name: string; doneWhen: string; why: string }): LibSkill {
  const r = lang === 'ru' ? LIB.skills[s.id] : undefined;
  return r ?? { name: s.name, doneWhen: s.doneWhen, why: s.why };
}
export function areaText(area: string, name: string, blurb: string): [string, string] {
  return (lang === 'ru' ? LIB.areas[area] : undefined) ?? [name, blurb];
}
/** A topic's name and blurb in the current language (spec/map). */
export function topicText(id: string, name: string, blurb: string): [string, string] {
  return (lang === 'ru' ? LIB.topics[id] : undefined) ?? [name, blurb];
}
export function pathText(pid: string, p: { headline: string; style: string }) {
  return (lang === 'ru' ? LIB.paths[pid] : undefined) ?? p;
}
/** A goal builder block in the current language: its texts, the rest (id, numbers, controls) unchanged. */
export function blockText<T extends { id: string }>(b: T): T {
  const r = lang === 'ru' ? LIB.blocks[b.id] : undefined;
  return r ? { ...b, ...r } : b;
}
