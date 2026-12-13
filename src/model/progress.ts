// Everything here is derived from the board on the fly; nothing is stored.
import { PATHS } from '../library/paths';
import { SKILL } from '../library/skills';
import { XP } from './constants';
import type { BoardData, Goal, PersonId } from './types';

/**
 * owned   proven: in a done goal or a done card
 * active  being worked on: in an active goal or an open card
 * scouted looked at: in a probe (open or closed), nothing built yet
 * next    on your route and everything it needs is owned (the frontier)
 * fog     not reached yet
 */
export type SkillState = 'owned' | 'active' | 'scouted' | 'next' | 'fog';

export const GOAL_XP = 40, PROBE_XP = 10;

export function skillStates(b: BoardData, pid: PersonId): Map<string, SkillState> {
  const st = new Map<string, SkillState>();
  const rank: Record<SkillState, number> = { owned: 4, active: 3, scouted: 2, next: 1, fog: 0 };
  const put = (id: string, s: SkillState) => {
    if (!SKILL.has(id)) return;
    const cur = st.get(id);
    if (!cur || rank[s] > rank[cur]) st.set(id, s);
  };
  for (const g of b.goals.values()) {
    if (g.owner !== pid || g.status === 'dropped' || g.status === 'draft') continue;
    g.skills.forEach(k => put(k, g.status === 'done' ? 'owned' : 'active'));
  }
  for (const c of b.cards.values()) {
    if (c.owner !== pid || !c.skill) continue;
    if (c.col === 'done') put(c.skill, 'owned');
    else if (!c.archived) put(c.skill, 'active');
  }
  for (const q of b.probes.values()) if (q.owner === pid) q.skills.forEach(k => put(k, 'scouted'));

  // A need is met when it is owned, or when it is not on this person's route (assumed known).
  const route = new Set(PATHS[pid].route);
  const met = (id: string) => st.get(id) === 'owned' || !route.has(id);
  for (const id of PATHS[pid].route) {
    if (st.has(id)) continue;
    const s = SKILL.get(id);
    if (s && s.needs.every(met)) put(id, 'next');
  }
  return st;
}

/** The next few route skills to pick up: frontier first, then scouted ones not started yet. */
export function recommended(states: Map<string, SkillState>, pid: PersonId, n = 3): string[] {
  const route = PATHS[pid].route;
  return [...route.filter(id => states.get(id) === 'next'), ...route.filter(id => states.get(id) === 'scouted')].slice(0, n);
}

export function routeProgress(states: Map<string, SkillState>, pid: PersonId): { owned: number; total: number } {
  const route = PATHS[pid].route;
  return { owned: route.filter(id => states.get(id) === 'owned').length, total: route.length };
}

export function xpOf(b: BoardData, pid: PersonId): number {
  let x = 0;
  for (const c of b.cards.values()) if (c.owner === pid && c.col === 'done') x += XP[c.size];
  for (const g of b.goals.values()) if (g.owner === pid && g.status === 'done') x += GOAL_XP;
  for (const q of b.probes.values()) if (q.owner === pid && !q.open) x += PROBE_XP;
  return x;
}

export const levelOf = (xp: number) => ({ level: Math.floor(xp / 100) + 1, pct: xp % 100 });

/** Cards linked to a goal: how many are done out of all of them (archived ones still count). */
export function goalProgress(b: BoardData, g: Goal): { done: number; total: number } {
  let done = 0, total = 0;
  for (const c of b.cards.values()) if (c.goal === g.id) { total++; if (c.col === 'done') done++; }
  return { done, total };
}
