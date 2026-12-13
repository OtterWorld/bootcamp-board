// This device's copy of the board and its connection to Supabase (or to localStorage in demo mode).
//
// `docs` is the replica: short path -> compact record. Every change is applied to it first, so the
// page reacts instantly, then sent. Sync downloads only rows changed after the last revision seen.
// Every local save or delete gets a stamp, so a sync reply that was requested before that change
// cannot briefly bring the old version back.
//
// No lost updates (spec/sync): every save says which server revision it changed (its base), and
// the server refuses it if another device changed the item since. Saves go out one batch at a
// time, so a second save of an item builds on the revision the first one got back.
import { useSyncExternalStore } from 'react';
import { BASE, CONFIG_MSG, KEY, ONLINE } from '../config';
import { compact, decodeAll, emptyBoard, encode, pathOf } from '../model/codec';
import { t } from '../i18n';
import { MAX, NAMES, isPid } from '../model/constants';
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
/** What became of a save: kept, refused because the item changed or was deleted elsewhere, or failed. */
export type SaveResult = 'ok' | 'conflict' | 'gone' | 'failed';
export type SaveItem = { [K in keyof typeof encode]: [K, string, Parameters<(typeof encode)[K]>[0]] }[keyof typeof encode];

const FAST = 4000, SLOW = 30000, LOCAL_KEY = 'opsBoard2', TOKEN_KEY = 'opsTok';
const TOKEN_RE = /^[0-9a-f]{48}$/;

const docs = new Map<string, Rec>();
/** path -> saves of it queued or on the way */
const pending = new Map<string, number>();
const touched = new Map<string, number>();
// Versions (spec/sync): every copy of an item this device holds gets a local version number. A
// version from the server, or one of ours the server accepted, also has a server revision.
const ver = new Map<string, number>();        // path -> local version of the copy shown now
const verRev = new Map<number, number>();     // local version -> its server revision
const seen = new Map<string, number>();       // path -> latest server revision this device knows
const refused = new Map<string, number>();    // path -> stamp of the last change a conflict undid
let vcount = 0, legacy = false, queue: Promise<unknown> = Promise.resolve();
/** One item of a save: path, compact record (null deletes), its local version, and its base. */
interface Out { p: string; r: Rec | null; v: number; base: number | 'latest'; name: string }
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
  if (rebuild) board = decodeAll(docs, ver);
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

function fail(e: unknown, outs: Out[] = []): SaveResult {
  const m = String((e as Error)?.message ?? e);
  const c = /^conflict: (\S+) (\d+)( deleted)?$/.exec(m);
  if (c) {
    const p = c[1]!, gone = !!c[3];
    refused.set(p, tick);                       // changes of it still queued were built on the refused copy
    seen.set(p, Number(c[2]));                  // the server's revision now (a deletion too), so "Keep mine" can build on it
    note(gone ? 'err.conflictGone' : 'err.conflict', { name: outs.find(o => o.p === p)?.name || p }, true);
    return gone ? 'gone' : 'conflict';
  }
  if (/bad session/.test(m)) { lock('gate.ended'); return 'failed'; }
  const reason = m.startsWith('bad value: ') ? m.slice(11) : '';
  if (/board is full/.test(m)) note('err.full', undefined, true);
  else if (reason && SERVER_REASONS[reason]) note(SERVER_REASONS[reason], undefined, true);
  else if (reason) note('err.reason', { reason }, true);
  else if (/bad path/.test(m)) note('err.path', undefined, true);
  else if (/too long|bad value|bad item/.test(m)) note('err.value', undefined, true);
  else note('err.other', { reason: m.slice(0, 80) }, true);
  return 'failed';
}

/** A short name for the banner: the item's title, name or question, or the member's name. */
function nameOf(p: string, r: Rec | null | undefined): string {
  const pid = 'p' + p.slice(2);
  if (p.startsWith('p/') && isPid(pid)) return NAMES[pid];
  if (p === 'm') return t('sprint.name', { n: Number(r?.n) || 1 });
  return String(r?.t ?? r?.n ?? '').slice(0, 40);
}
const newVersion = (p: string, rev?: number) => {
  const v = ++vcount;
  ver.set(p, v);
  if (rev !== undefined) verRev.set(v, rev);
  return v;
};
/** The base of a save built on version `snap`: the current copy -> whatever the server has as far
 *  as this device knows when the save goes out; an older copy -> that copy's revision. */
const baseFor = (p: string, snap: number | undefined): number | 'latest' =>
  snap === undefined || snap === ver.get(p) ? 'latest' : verRev.get(snap) ?? 'latest';
/** The local version of an item's current copy (spec/sync). */
export const versionOf = (kind: Kind, id: string) => ver.get(pathOf(kind, id));

function loadLocal() {
  docs.clear();
  try {
    const o = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') as Record<string, unknown>;
    for (const [p, v] of Object.entries(o)) if (v && typeof v === 'object') docs.set(p, v as Rec);
  } catch { /* nothing saved yet */ }
}
const persistLocal = () => localStorage.setItem(LOCAL_KEY, JSON.stringify(Object.fromEntries(docs)));

/** Queues a batch; the queue sends one batch at a time. */
function send(outs: Out[]): Promise<SaveResult> {
  const at = tick;
  outs.forEach(o => pending.set(o.p, (pending.get(o.p) ?? 0) + 1)); emit();
  const run = queue.then(() => transmit(outs, at));
  queue = run.catch(() => undefined);
  return run;
}
async function transmit(outs: Out[], at: number): Promise<SaveResult> {
  const go = outs.filter(o => (refused.get(o.p) ?? -1) < at);   // built on a copy a conflict undid: drop
  let res: SaveResult = go.length < outs.length ? 'conflict' : 'ok';
  try {
    if (go.length && ONLINE) {
      const items = go.map(o => (legacy ? [o.p, o.r] : [o.p, o.r, o.base === 'latest' ? seen.get(o.p) ?? 0 : o.base]));
      const reply = await rpc('board_save', { p_tok: tok, p_items: items }); // [[path, record or null, base], ...]
      if (reply && typeof reply === 'object' && !Array.isArray(reply)) {
        const revs = reply as Record<string, unknown>;
        go.forEach(o => { const n = Number(revs[o.p]); if (Number.isFinite(n)) { seen.set(o.p, n); verRev.set(o.v, n); } });
      } else legacy = true;                     // a database without fix 11: last save wins, as before
    } else if (go.length) persistLocal();
    delay = FAST;
  } catch (e) { res = fail(e, go); }
  finally {
    outs.forEach(o => { const n = (pending.get(o.p) ?? 1) - 1; if (n > 0) pending.set(o.p, n); else pending.delete(o.p); });
    emit();
  }
  if (res !== 'ok' && ONLINE && tok) { needFull = true; void sync(true); } // undo: reload what the server really has
  return res;
}

/** Saves records (applied locally first). Sent in batches of 50, the server's limit. */
function enqueue(list: SaveItem[]): { vs: number[]; done: Promise<SaveResult> } {
  const outs: Out[] = list.map(([kind, id, obj]) => {
    const p = pathOf(kind as Kind, id), r = compact((encode[kind] as (o: unknown) => Rec)(obj));
    return { p, r, v: 0, base: baseFor(p, (obj as { _v?: number })._v), name: nameOf(p, r) };
  });
  if (docs.size + outs.filter(o => !docs.has(o.p)).length > MAX.docs) {
    fail(new Error('board is full'));
    return { vs: [], done: Promise.resolve('failed') };
  }
  outs.forEach(o => { docs.set(o.p, o.r!); touched.set(o.p, ++tick); o.v = newVersion(o.p); });
  emit(true);
  const runs: Promise<SaveResult>[] = [];
  for (let i = 0; i < outs.length; i += 50) runs.push(send(outs.slice(i, i + 50)));
  return { vs: outs.map(o => o.v), done: Promise.all(runs).then(rs => rs.find(r => r !== 'ok') ?? 'ok') };
}
export const saveManyResult = (list: SaveItem[]) => enqueue(list).done;
export const saveMany = async (list: SaveItem[]) => (await saveManyResult(list)) === 'ok';
export const save = (item: SaveItem) => saveMany([item]);
/** Saves one record and tells the caller the local version it became (the draft form keeps
 *  building on it), plus how the save ended. */
export function saveTracked(item: SaveItem): { v: number | undefined; done: Promise<SaveResult> } {
  const { vs, done } = enqueue([item]);
  return { v: vs[0], done };
}

export async function remove(kind: Exclude<Kind, 'meta' | 'people'>, id: string): Promise<boolean> {
  const p = pathOf(kind, id);
  if (!docs.has(p)) return true;
  const name = nameOf(p, docs.get(p));
  docs.delete(p); touched.set(p, ++tick);
  const v = newVersion(p);
  emit(true);
  return (await send([{ p, r: null, v, base: 'latest', name }])) === 'ok';
}

/** Downloads what changed since the last revision. A quiet board is checked every 4 s, slowing to 30 s. */
export async function sync(full = false): Promise<void> {
  if (!ONLINE || !tok || locked) return;
  if (busy) { if (full) needFull = true; return; }
  // A device that hasn't synced for 6 hours reloads everything (old deletion markers get cleared).
  full = full || needFull || Date.now() - lastSync > 6 * 36e5;
  needFull = false; busy = true; clearTimeout(timer);
  const at = tick; // local changes after this are newer than the reply
  // A local change waiting, or one made after this request, wins over the reply's copy, unless the
  // server has accepted ours and the row is newer than it (another device saved after us).
  const local = (p: string) => (pending.get(p) ?? 0) > 0 || (touched.get(p) ?? 0) > at;
  const mine = (p: string, rev: number) => (pending.get(p) ?? 0) > 0
    || ((touched.get(p) ?? 0) > at && (legacy || !seen.has(p) || rev <= seen.get(p)!));
  try {
    const rows = await rpc('board_sync', { p_tok: tok, p_since: full ? 0 : lastRev });
    if (!Array.isArray(rows)) throw new Error('unexpected reply');
    if (full) {
      const keep = [...docs].filter(([p]) => local(p));
      docs.clear(); lastRev = 0; keep.forEach(([p, v]) => docs.set(p, v));
    }
    let changed = full;
    for (const x of rows as { path: string; data: Rec | null; rev: number }[]) {
      const rev = Number(x.rev) || 0;
      lastRev = Math.max(lastRev, rev);
      if (typeof x.path !== 'string' || mine(x.path, rev)) continue;
      changed = true;
      if (x.data == null) docs.delete(x.path); else docs.set(x.path, x.data);
      seen.set(x.path, rev); newVersion(x.path, rev);
    }
    if (full) for (const p of [...ver.keys()]) if (!docs.has(p) && !local(p)) ver.delete(p);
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
  docs.clear(); pending.clear(); touched.clear(); ver.clear(); verRev.clear(); seen.clear(); refused.clear();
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
    const m = (e as Error).message;
    return /too many attempts/.test(m) ? 'gate.tooMany'
      : /all places taken/.test(m) ? 'gate.full'
      : 'gate.unreachable';
  }
}
export async function logout() {
  const t = tok;
  lock('');
  if (t) try { await rpc('board_logout', { p_tok: t }); } catch { /* the token expires anyway */ }
}
/** Signs every other device out; this one stays signed in (spec/sign-in). */
export async function signOutOthers() {
  if (!tok) return;
  try {
    const n = Number(await rpc('board_logout', { p_tok: tok, p_others: true })) || 0;
    note(n ? 'app.othersOut' : 'app.othersNone', { n });
  } catch (e) {
    if (/bad session/.test((e as Error).message)) lock('gate.ended');
    else note('app.othersFailed', undefined, true);
  }
}

export function start() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { delay = FAST; void sync(false); } else clearTimeout(timer);
  });
  try { tok = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''; } catch { tok = ''; }
  if (!TOKEN_RE.test(tok)) tok = '';
  if (!ONLINE || tok) unlock(); else lock('');
}
