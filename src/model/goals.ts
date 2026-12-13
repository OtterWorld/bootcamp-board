// Short-goal measures (spec/short-goals §5). Everything is derived; nothing here is stored.
import { BOX_MAX, BOX_MIN, CHECKIN_DAYS, FOCUS_LIMIT } from './constants';
import { goalProgress } from './progress';
import { parseDay, ymd } from './text';
import type { BoardData, Goal, PersonId } from './types';

const DAY = 864e5;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const today = () => ymd(new Date());
export const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / DAY);
export const addDays = (d: string, n: number) => { const x = parseDay(d); x.setDate(x.getDate() + n); return ymd(x); };
export const isLive = (g: Goal) => g.status === 'active' || g.status === 'proof';

/** 0..1, from the measure, else from the linked steps; null when there is nothing to measure. */
export function progress(b: BoardData, g: Goal): number | null {
  if (g.status === 'done') return 1;
  if (g.measure) {
    const { baseline, target, current } = g.measure;
    return clamp(((current ?? baseline) - baseline) / (target - baseline));
  }
  const s = goalProgress(b, g);
  return s.total ? s.done / s.total : null;
}

/** 0..1 share of the time box that has passed; null without a start and due date. */
export function timeUsed(g: Goal, now = today()): number | null {
  if (!g.startDate || !g.due) return null;
  const span = daysBetween(g.startDate, g.due);
  return span <= 0 ? 1 : clamp(daysBetween(g.startDate, now) / span);
}

export type Pace = 'ahead' | 'on' | 'behind';
export function pace(b: BoardData, g: Goal, now = today()): Pace | null {
  if (g.status !== 'active') return null;
  const p = progress(b, g), t = timeUsed(g, now);
  if (p === null || t === null) return null;
  const d = (p - t) * 100;
  return d > 10 ? 'ahead' : d < -20 ? 'behind' : 'on';
}

export const daysLeft = (g: Goal, now = today()): number | null => (g.due ? daysBetween(now, g.due) : null);

export const needsCheckIn = (g: Goal, now = today()): boolean =>
  g.status === 'active' && !!(g.checkIn || g.startDate) && daysBetween(g.checkIn || g.startDate, now) >= CHECKIN_DAYS;

export interface Record { done: number; onTime: number; medianDays: number | null; dropped: number; active: number }
export function record(b: BoardData, pid: PersonId): Record {
  const mine = [...b.goals.values()].filter(g => g.owner === pid);
  const done = mine.filter(g => g.status === 'done');
  const spans = done.filter(g => g.startDate && g.doneAt).map(g => daysBetween(g.startDate, g.doneAt)).sort((x, y) => x - y);
  const mid = spans.length ? (spans.length % 2 ? spans[(spans.length - 1) / 2]! : (spans[spans.length / 2 - 1]! + spans[spans.length / 2]!) / 2) : null;
  return {
    done: done.length,
    onTime: done.filter(g => g.due && g.doneAt && g.doneAt <= g.due).length,
    medianDays: mid,
    dropped: mine.filter(g => g.status === 'dropped').length,
    active: mine.filter(isLive).length,
  };
}

export type CheckKey = 'named' | 'provable' | 'short' | 'measurable' | 'grounded' | 'startable' | 'focused';
export interface Check { key: CheckKey; ok: boolean; required: boolean }

/** Formulation checks for a draft (spec/short-goals §5). The first three are required to start. */
export function formulationChecks(b: BoardData, g: Goal, now = today()): Check[] {
  const box = g.due ? daysBetween(now, g.due) : -1;
  const active = [...b.goals.values()].filter(x => x.owner === g.owner && x.id !== g.id && isLive(x)).length;
  return [
    { key: 'named', ok: !!g.title.trim(), required: true },
    { key: 'provable', ok: !!g.doneWhen.trim(), required: true },
    { key: 'short', ok: box >= BOX_MIN && box <= BOX_MAX, required: true },
    { key: 'measurable', ok: !!g.measure || /\d/.test(g.doneWhen), required: false },
    { key: 'grounded', ok: g.skills.length > 0, required: false },
    { key: 'startable', ok: g.steps.some(s => s.trim()), required: false },
    { key: 'focused', ok: active < FOCUS_LIMIT, required: false },
  ];
}
export const canStart = (checks: Check[]) => checks.every(c => c.ok || !c.required);

/** An empty draft for a person. */
export const newDraft = (id: string, owner: PersonId, sprint: number, skills: string[] = []): Goal => ({
  id, title: '', owner, doneWhen: '', skills, status: 'draft', proof: '', verifiedBy: '', doneAt: '', startDate: '',
  due: '', steps: [], measure: null, health: 'ok', checkIn: '', fromProbe: '', sprint, notes: '', blocks: [], fun: '',
});
