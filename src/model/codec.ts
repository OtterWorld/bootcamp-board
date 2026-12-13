// Compact storage format. The database keeps short keys and leaves out empty or default
// values; sql/2-checks.sql (board.clean) checks the same fields. Paths:
//   m sprint · p/1..3 member · c/<id> card · g/<id> goal · q/<id> probe · t/<id> technology · r/<id> retro note
import { COLS, isPid, LENS, MAX, RETRO_KINDS, TRACKS } from './constants';
import type {
  BoardData, Card, Col, Fun, Goal, GoalStatus, Health, Kind, Meta, Person, PersonId, Probe, ProbeOutcome, RetroNote, Size, Tech,
} from './types';
import { okUrl, ymd } from './text';

type Rec = Record<string, unknown>;

const PREFIX: Record<Exclude<Kind, 'meta' | 'people'>, string> = { cards: 'c', goals: 'g', probes: 'q', tech: 't', retro: 'r' };

export function pathOf(kind: Kind, id = ''): string {
  if (kind === 'meta') return 'm';
  if (kind === 'people') return 'p/' + id.slice(1);
  return PREFIX[kind] + '/' + id;
}

// Old boards used short node ids; map them onto the skill library.
const LEGACY: Record<string, string> = {
  net: 'b-http', linux: 'b-shell', win: 's-windows', script: 'b-shell', threats: 'b-attack', arch: 'w-tm',
  secops: 's-logs', grc: 'g-risk', owasp: 'w-top10', cicd: 'd-secrets', tm: 'w-tm', weblabs: 'w-top10',
  harden: 's-baseline', logging: 's-logs', detect: 's-detect', ir: 's-ir', recon: 'o-recon', exploit: 'o-exploit',
  ad: 'o-ad', report: 'o-report',
};
export const skillId = (v: unknown): string => {
  const s = str(v);
  return LEGACY[s] ?? (/^[a-z0-9-]{1,40}$/.test(s) ? s : '');
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const int = (v: unknown, lo: number, hi: number, dflt: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : dflt;
const pn = (id: string): number | undefined => (isPid(id) ? Number(id.slice(1)) : undefined);
const pid = (n: unknown): PersonId | '' => { const p = 'p' + String(n); return isPid(p) ? p : ''; };
const opt = <T>(v: T): T | undefined => (v ? v : undefined);
const optArr = (a: string[]): string[] | undefined => (a.length ? a : undefined);
const skills = (v: unknown): string[] =>
  [...new Set((Array.isArray(v) ? v : []).map(skillId).filter(Boolean))].slice(0, 6);
// Goal builder picks: the skill, then block ids like fw-ports; none twice (board.blocks).
const blockIds = (v: unknown): string[] => {
  const a = (Array.isArray(v) ? v : []).map(str);
  return a.length <= MAX.blocks && a.every(x => /^[a-z0-9-]{1,40}$/.test(x)) && new Set(a).size === a.length ? a : [];
};
const ref = (v: unknown): string => { const s = str(v); return /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : ''; };

const COL_IX = Object.fromEntries(COLS.map(([k], i) => [k, i])) as Record<Col, number>;
const GOAL_STATUS: GoalStatus[] = ['active', 'proof', 'done', 'dropped', 'draft'];
const HEALTH: Health[] = ['ok', 'risk', 'blocked'];
const OUTCOMES: ProbeOutcome[] = ['', 'goal', 'notforme', 'later'];
const FUN: Fun[] = ['', 'liked', 'unsure', 'not'];
const TRACK_SET = new Set(TRACKS.map(([k]) => k));

export const cleanMeta = (m: Partial<Meta> | undefined): Meta => ({
  num: int(Number(m?.num), 1, 9999, 1),
  len: LENS.includes(Number(m?.len)) ? Number(m?.len) : 14,
  start: /^\d{4}-\d{2}-\d{2}$/.test(String(m?.start)) ? String(m?.start) : ymd(new Date()),
});

// ---------- encode: page model -> compact record ----------
export const encode = {
  cards: (c: Card): Rec => ({
    t: c.title, p: opt(c.proof), n: opt(c.notes), o: pn(c.owner), c: opt(COL_IX[c.col]), k: opt(c.skill),
    s: c.size !== 'S' ? c.size : undefined, x: opt(c.tech), gl: opt(c.goal), sp: opt(c.sprint), q: opt(c.ord),
    v: c.col === 'done' ? pn(c.verifiedBy) : undefined, d: c.col === 'done' ? opt(c.doneAt) : undefined,
    a: c.archived ? true : undefined,
  }),
  goals: (g: Goal): Rec => {
    const s = GOAL_STATUS.indexOf(g.status);
    const m = g.measure, live = g.status === 'active' || g.status === 'proof';
    return {
      t: g.title, o: pn(g.owner), w: opt(g.doneWhen), k: optArr(g.skills), s: opt(s), p: opt(g.proof),
      v: g.status === 'done' ? pn(g.verifiedBy) : undefined, d: g.status === 'done' ? opt(g.doneAt) : undefined,
      sd: opt(g.startDate), u: opt(g.due), st: g.status === 'draft' ? optArr(g.steps) : undefined,
      ml: m ? m.label : undefined, mb: m ? m.baseline : undefined, mt: m ? m.target : undefined,
      mc: m && m.current !== null ? m.current : undefined,
      hl: live && g.health !== 'ok' ? HEALTH.indexOf(g.health) : undefined, ck: opt(g.checkIn),
      f: opt(g.fromProbe), bl: optArr(g.blocks), sp: opt(g.sprint), n: opt(g.notes),
      fn: g.status === 'done' ? opt(FUN.indexOf(g.fun)) : undefined,
    };
  },
  probes: (q: Probe): Rec => ({
    t: q.question, o: pn(q.owner), h: q.hours, s: q.open ? undefined : 1, f: opt(q.finding),
    r: q.open ? undefined : opt(OUTCOMES.indexOf(q.outcome)), k: optArr(q.skills), sp: opt(q.sprint),
    d: q.open ? undefined : opt(q.closedAt),
  }),
  tech: (t: Tech): Rec => ({
    n: t.name, o: pn(t.owner), k: opt(t.skill),
    l: t.links.length ? t.links.map(l => (l.t ? [l.u, l.t] : [l.u])) : undefined,
    c: t.caps.length ? t.caps.map(c => c.t) : undefined,
    d: opt(t.caps.reduce((m, c, i) => (c.done ? m | (1 << i) : m), 0)), m: opt(t.notes),
  }),
  retro: (r: RetroNote): Rec => ({
    k: opt(RETRO_KINDS.findIndex(([k]) => k === r.kind)), t: r.text, w: pn(r.who), sp: opt(r.sprint), at: opt(r.at),
  }),
  people: (p: Person): Rec => ({ r: opt(p.role), tr: p.track !== 'undecided' ? p.track : undefined, g: opt(p.goal) }),
  meta: (m: Meta): Rec => ({ n: m.num, l: m.len, s: m.start }),
};

/** Leaves out undefined values, so the stored record is as small as the server's copy. */
export const compact = (r: Rec): Rec => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined));

// ---------- decode: compact record -> page model ----------
const decodeCard = (id: string, d: Rec): Card => ({
  id, title: str(d.t), proof: str(d.p), notes: str(d.n), owner: pid(d.o),
  col: (COLS[int(d.c, 0, 3, 0)] ?? COLS[0]!)[0], skill: skillId(d.k),
  size: (['S', 'M', 'L'] as Size[]).includes(d.s as Size) ? (d.s as Size) : 'S',
  tech: ref(d.x), goal: ref(d.gl), sprint: int(d.sp, 1, 9999, 1), ord: int(d.q, 0, 99999999999999, 0),
  verifiedBy: pid(d.v), doneAt: str(d.d), archived: d.a === true,
});
const MV = 1000000;
const decodeGoal = (id: string, d: Rec): Goal => ({
  id, title: str(d.t), owner: pid(d.o), doneWhen: str(d.w), skills: skills(d.k),
  status: GOAL_STATUS[int(d.s, 0, 4, 0)] ?? 'active', proof: str(d.p), verifiedBy: pid(d.v), doneAt: str(d.d),
  startDate: str(d.sd), due: str(d.u), steps: (Array.isArray(d.st) ? d.st : []).map(str).filter(Boolean).slice(0, 5),
  measure: str(d.ml) ? { label: str(d.ml), baseline: int(d.mb, 0, MV, 0), target: int(d.mt, 0, MV, 1),
    current: typeof d.mc === 'number' ? int(d.mc, 0, MV, 0) : null } : null,
  health: HEALTH[int(d.hl, 0, 2, 0)] ?? 'ok', checkIn: str(d.ck),
  fromProbe: ref(d.f), sprint: int(d.sp, 1, 9999, 1), notes: str(d.n), blocks: blockIds(d.bl),
  fun: FUN[int(d.fn, 0, 3, 0)] ?? '',
});
const decodeProbe = (id: string, d: Rec): Probe => ({
  id, question: str(d.t), owner: pid(d.o), hours: int(d.h, 1, 40, 2), open: d.s !== 1, finding: str(d.f),
  outcome: OUTCOMES[int(d.r, 0, 3, 0)] ?? '', skills: skills(d.k), sprint: int(d.sp, 1, 9999, 1), closedAt: str(d.d),
});
const decodeTech = (id: string, d: Rec): Tech => ({
  id, name: str(d.n), owner: pid(d.o), skill: skillId(d.k), notes: str(d.m),
  links: (Array.isArray(d.l) ? d.l : []).filter(Array.isArray)
    .map(([u, t]: unknown[]) => ({ u: str(u), t: str(t) })).filter(l => okUrl(l.u)),
  caps: (Array.isArray(d.c) ? d.c : []).map((t: unknown, i: number) => ({ t: str(t), done: !!(int(d.d, 0, 255, 0) & (1 << i)) })),
});
const decodeRetro = (id: string, d: Rec): RetroNote => ({
  id, kind: (RETRO_KINDS[int(d.k, 0, 3, 0)] ?? RETRO_KINDS[0]!)[0], text: str(d.t), who: pid(d.w),
  sprint: int(d.sp, 1, 9999, 1), at: int(d.at, 0, 99999999999999, 0),
});

export const emptyBoard = (): BoardData => ({
  cards: new Map(), goals: new Map(), probes: new Map(), techs: new Map(), retro: new Map(), people: {},
  meta: cleanMeta(undefined),
});

/** Builds the page model from the replica (path -> compact record). Unknown paths are ignored.
 *  `ver` gives each record the local version it was decoded from (spec/sync). */
export function decodeAll(docs: Map<string, Rec>, ver?: Map<string, number>): BoardData {
  const b = emptyBoard();
  for (const [path, d] of docs) {
    const slash = path.indexOf('/'), kind = slash < 0 ? path : path.slice(0, slash), id = path.slice(slash + 1);
    if (!d || typeof d !== 'object') continue;
    const _v = ver?.get(path);
    if (kind === 'c') b.cards.set(id, { ...decodeCard(id, d), _v });
    else if (kind === 'g') b.goals.set(id, { ...decodeGoal(id, d), _v });
    else if (kind === 'q') b.probes.set(id, { ...decodeProbe(id, d), _v });
    else if (kind === 't') b.techs.set(id, { ...decodeTech(id, d), _v });
    else if (kind === 'r') b.retro.set(id, { ...decodeRetro(id, d), _v });
    else if (kind === 'p') { const p = pid(id); if (p) b.people[p] = { role: str(d.r), track: TRACK_SET.has(d.tr as never) ? (d.tr as Person['track']) : 'undecided', goal: str(d.g), _v }; }
    else if (path === 'm') b.meta = { ...cleanMeta({ num: d.n as number, len: d.l as number, start: d.s as string }), _v };
  }
  return b;
}
