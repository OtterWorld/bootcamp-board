import type { Col, PersonId, RetroKind, Size, Track } from './types';

// The team is fixed: exactly these three people. Change names here only.
export const NAMES: Record<PersonId, string> = { p1: 'Momon', p2: 'Arch', p3: 'Baksas' };
export const PIDS: PersonId[] = ['p1', 'p2', 'p3'];
export const isPid = (v: unknown): v is PersonId => v === 'p1' || v === 'p2' || v === 'p3';

export const COLS: [Col, string][] = [['backlog', 'Backlog'], ['doing', 'In progress'], ['proof', 'Proof pending'], ['done', 'Done']];
export const XP: Record<Size, number> = { S: 10, M: 25, L: 50 };
export const TRACKS: [Track, string][] = [['undecided', 'Not picked yet'], ['appsec', 'AppSec'], ['blue', 'Blue team'], ['red', 'Red team']];
export const LENS = [7, 14, 21, 28, 42];
export const TECH_LEVELS: [number, string][] = [[0, 'Exploring'], [25, 'Practicing'], [75, 'Applying'], [150, 'Proven']];

export const RETRO_KINDS: [RetroKind, string, string][] = [
  ['demo', 'Demo: what I shipped', 'The proof you show the group at the end of the sprint'],
  ['keep', 'Keep', 'What worked this sprint'],
  ['change', 'Change', 'What got in the way'],
  ['try', 'Try next sprint', 'One small experiment each'],
];

// Input limits in characters. sql/2-checks.sql enforces the same numbers on the server.
export const LIM = {
  title: 100, proof: 300, notes: 500, retro: 200, role: 40, goal: 300, tname: 40, ltitle: 40, url: 300,
  cap: 100, tnotes: 300, pw: 200, q: 60, doneWhen: 200, question: 150, finding: 500, measure: 40, step: 100,
} as const;
export const MAX = { links: 5, caps: 8, techPerPerson: 20, docs: 3000, skillsPerItem: 6, probeHours: 40, steps: 5, measureValue: 1000000, blocks: 4 } as const;
/** Signed-in devices at a time; the real limit is in board_login (spec/sign-in). */
export const SESSIONS = 3;

// Short goals (spec/short-goals): time box choices and limits, in days.
export const TIME_BOXES = [3, 5, 7, 10, 14];
// FOCUS_LIMIT: a person with this many active goals is warned before starting another.
export const BOX_MIN = 3, BOX_MAX = 14, FOCUS_LIMIT = 3, CHECKIN_DAYS = 3;
