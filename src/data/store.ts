// This device's copy of the board and its connection to Supabase (or to localStorage in demo mode).
//
// `docs` is the replica: short path -> compact record. Every change is applied to it first, so the
// page reacts instantly, then sent. Sync downloads only rows changed after the last revision seen.
// Every local save or delete gets a stamp, so a sync reply that was requested before that change
// cannot briefly bring the old version back.
import { useSyncExternalStore } from 'react';
import { BASE, CONFIG_MSG, KEY, ONLINE } from '../config';
import { compact, decodeAll, emptyBoard, encode, pathOf } from '../model/codec';
import { MAX } from '../model/constants';
import type { BoardData, Kind } from '../model/types';

type Rec = Record<string, unknown>;
export type SyncState = 'ok' | 'demo' | 'busy' | 'bad';
/** A banner message: a key from src/i18n with its parameters. */
export interface Banner { key: string; params?: Record<string, string | number>; sticky: boolean; at: number }
export interface Snapshot {
  board: BoardData;
  locked: boolean;
  loaded: boolean;
  empty: boolean;
  sync: SyncState;
  /** message key for the sync status */
  syncText: string;
  banner: Banner | null;
  /** message key for the sign-in screen, or '' */
  gateMsg: string;
}
export type SaveItem = { [K in keyof typeof encode]: [K, string, Parameters<(typeof encode)[K]>[0]] }[keyof typeof encode];

const FAST = 4000, SLOW = 30000, LOCAL_KEY = 'opsBoard2', TOKEN_KEY = 'opsTok';
const TOKEN_RE = /^[0-9a-f]{48}$/;

const docs = new Map<string, Rec>();
const pending = new Set<string>();
const touched = new Map<string, number>();
let tick = 0;
let tok = '', online = true, loaded = false, busy = false, needFull = false;
let lastRev = 0, lastSync = 0, delay = FAST, timer = 0, bannerTimer = 0;
let locked = true, gateMsg = '', banner: Banner | null = CONFIG_MSG ? { key: CONFIG_MSG, sticky: true, at: 0 } : null;
let board = emptyBoard();
let snap: Snapshot = makeSnap();
const listeners = new Set<() => void>();

function syncLabel(): [SyncState, string] {
  if (!ONLINE) return ['demo', 'sync.demo'];
  if (pending.size) return ['busy', 'sync.saving'];
  if (!online) return ['bad', 'sync.offline'];
  if (!loaded) return ['busy', 'sync.loading'];
  return ['ok', 'sync.ok'];
}
function makeSnap(): Snapshot {
  const [sync, syncText] = syncLabel();
  return { board, locked, loaded, empty: loaded && docs.size === 0, sync, syncText, banner, gateMsg };
}
function emit(rebuild = false) {
  if (rebuild) board = decodeAll(docs);
  snap = makeSnap();
  listeners.forEach(l => l());
}

export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getSnapshot = () => snap;
export const useBoard = () => useSyncExternalStore(subscribe, getSnapshot);

/** Shows a banner message (a key from src/i18n); an empty key hides it. */
export function note(key: string, params?: Record<string, string | number>, sticky = false) {
  clearTimeout(bannerTimer);
  banner = key ? { key, params, sticky, at: Date.now() } : null;
  if (key && !sticky) bannerTimer = window.setTimeout(() => { banner = null; emit(); }, 7000);
  emit();
}

// ---------- network ----------
async function rpc(fn: string, body: Rec): Promise<unknown> {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(BASE + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify(body),
      signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    const t = await r.text();
    if (!r.ok) {
      let m = t;
      try { m = (JSON.parse(t) as { message?: string }).message || t; } catch { /* plain text */ }
      throw new Error(String(m || 'HTTP ' + r.status).slice(0, 200));
    }
    return t ? JSON.parse(t) : null;
  } finally { clearTimeout(to); }
}

// Server messages (sql/2-checks.sql) that have a translated text.
const SERVER_REASONS: Record<string, string> = {
  'proof of done is required': 'err.proof',
  'a teammate has to verify the proof': 'err.verify',
  'a closed probe needs a finding and an outcome': 'err.probe',
  'a measure needs a baseline and a different target': 'err.measure',
  'unknown member': 'err.member',
};

function fail(e: unknown) {
  const m = String((e as Error)?.message ?? e);
  if (/bad session/.test(m)) { lock('gate.ended'); return; }
  const reason = m.startsWith('bad value: ') ? m.slice(11) : '';
  if (/board is full/.test(m)) note('err.full', undefined, true);
  else if (reason && SERVER_REASONS[reason]) note(SERVER_REASONS[reason], undefined, true);
  else if (reason) note('err.reason', { reason }, true);
  else if (/bad path/.test(m)) note('err.path', undefined, true);
  else if (/too long|bad value|bad item/.test(m)) note('err.value', undefined, true);
  else note('err.other', { reason: m.slice(0, 80) }, true);
}

function loadLocal() {
  docs.clear();
  try {
    const o = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') as Record<string, unknown>;
    for (const [p, v] of Object.entries(o)) if (v && typeof v === 'object') docs.set(p, v as Rec);
  } catch { /* nothing saved yet */ }
}
const persistLocal = () => localStorage.setItem(LOCAL_KEY, JSON.stringify(Object.fromEntries(docs)));

async function send(recs: [string, Rec | null][]): Promise<boolean> {
  recs.forEach(([p]) => pending.add(p)); emit();
  let ok = true;
  try {
    if (ONLINE) await rpc('board_save', { p_tok: tok, p_items: recs }); // [[path, record or null to delete], ...]
    else persistLocal();
    delay = FAST;
  } catch (e) { ok = false; fail(e); }
  finally { recs.forEach(([p]) => pending.delete(p)); emit(); }
  if (!ok && ONLINE && tok) { needFull = true; void sync(true); } // undo: reload what the server really has
  return ok;
}

/** Saves records (applied locally first). Sent in batches of 50, the server's limit. */
export async function saveMany(list: SaveItem[]): Promise<boolean> {
  const recs = list.map(([kind, id, obj]) =>
    [pathOf(kind as Kind, id), compact((encode[kind] as (o: unknown) => Rec)(obj))] as [string, Rec]);
  if (docs.size + recs.filter(([p]) => !docs.has(p)).length > MAX.docs) { fail(new Error('board is full')); return false; }
  recs.forEach(([p, r]) => { docs.set(p, r); touched.set(p, ++tick); });
  emit(true);
  let ok = true;
  for (let i = 0; i < recs.length && ok; i += 50) ok = await send(recs.slice(i, i + 50));
  return ok;
}
export const save = (item: SaveItem) => saveMany([item]);

export async function remove(kind: Exclude<Kind, 'meta' | 'people'>, id: string): Promise<boolean> {
  const p = pathOf(kind, id);
  if (!docs.has(p)) return true;
  docs.delete(p); touched.set(p, ++tick); emit(true);
  return send([[p, null]]);
}

/** Downloads what changed since the last revision. A quiet board is checked every 4 s, slowing to 30 s. */
export async function sync(full = false): Promise<void> {
  if (!ONLINE || !tok || locked) return;
  if (busy) { if (full) needFull = true; return; }
  // A device that hasn't synced for 6 hours reloads everything (old deletion markers get cleared).
  full = full || needFull || Date.now() - lastSync > 6 * 36e5;
  needFull = false; busy = true; clearTimeout(timer);
  const at = tick; // local changes after this are newer than the reply
  const mine = (p: string) => pending.has(p) || (touched.get(p) ?? 0) > at;
  try {
    const rows = await rpc('board_sync', { p_tok: tok, p_since: full ? 0 : lastRev });
    if (!Array.isArray(rows)) throw new Error('unexpected reply');
    if (full) {
      const keep = [...docs].filter(([p]) => mine(p));
      docs.clear(); lastRev = 0; keep.forEach(([p, v]) => docs.set(p, v));
    }
    let changed = full;
    for (const x of rows as { path: string; data: Rec | null; rev: number }[]) {
      lastRev = Math.max(lastRev, Number(x.rev) || 0);
      if (typeof x.path !== 'string' || mine(x.path)) continue;
      changed = true;
      if (x.data == null) docs.delete(x.path); else docs.set(x.path, x.data);
    }
    for (const [p, t] of touched) if (t <= at) touched.delete(p);
    online = true; loaded = true; lastSync = Date.now();
    delay = rows.length ? FAST : Math.min(SLOW, Math.round(delay * 1.5));
    busy = false;
    emit(changed);
  } catch (e) {
    busy = false;
    if (/bad session/.test((e as Error).message)) { lock('gate.ended'); return; }
    online = false; delay = Math.min(SLOW, delay * 2); if (full) needFull = true;
    emit();
  }
  schedule();
}
function schedule() {
  clearTimeout(timer);
  if (ONLINE && tok && !locked && document.visibilityState === 'visible') timer = window.setTimeout(() => void sync(false), delay);
}

// ---------- sign-in: the password is exchanged for a session token ----------
function lock(msg: string) {
  tok = '';
  try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
  clearTimeout(timer);
  docs.clear(); pending.clear(); touched.clear();
  lastRev = 0; lastSync = 0; loaded = false; locked = true; gateMsg = msg;
  emit(true);
}
function unlock() {
  locked = false; gateMsg = '';
  if (ONLINE) { delay = FAST; emit(true); void sync(true); }
  else { loadLocal(); loaded = true; emit(true); }
}

/** Returns '' when signed in, otherwise the key of the message to show. */
export async function login(pw: string, remember: boolean): Promise<string> {
  try {
    const t = await rpc('board_login', { p_pw: pw, p_remember: remember });
    if (typeof t !== 'string' || !TOKEN_RE.test(t)) return 'gate.wrong';
    tok = t;
    try { (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, tok); } catch { /* storage blocked */ }
    unlock();
    return '';
  } catch (e) {
    return /too many attempts/.test((e as Error).message)
      ? 'gate.tooMany'
      : 'gate.unreachable';
  }
}
export async function logout() {
  const t = tok;
  lock('');
  if (t) try { await rpc('board_logout', { p_tok: t }); } catch { /* the token expires anyway */ }
}

export function start() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { delay = FAST; void sync(false); } else clearTimeout(timer);
  });
  try { tok = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''; } catch { tok = ''; }
  if (!TOKEN_RE.test(tok)) tok = '';
  if (!ONLINE || tok) unlock(); else lock('');
}
