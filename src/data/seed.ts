// Starter content: goals and probes from each person's route, and (for an empty board) sprint and roles.
import { PATHS, STARTER_PEOPLE } from '../library/paths';
import { PIDS } from '../model/constants';
import { uid, ymd } from '../model/text';
import type { BoardData, PersonId } from '../model/types';
import { saveMany, type SaveItem } from './store';

function starterFor(pid: PersonId, sprint: number): SaveItem[] {
  const p = PATHS[pid];
  const out: SaveItem[] = [];
  p.goals.forEach(g => {
    const id = uid('g');
    out.push(['goals', id, { id, title: g.title, owner: pid, doneWhen: g.doneWhen, skills: g.skills, status: 'active', proof: '',
      verifiedBy: '', doneAt: '', due: '', fromProbe: '', sprint, notes: '' }]);
  });
  p.probes.forEach(q => {
    const id = uid('q');
    out.push(['probes', id, { id, question: q.question, owner: pid, hours: q.hours, open: true, finding: '', outcome: '', skills: q.skills, sprint, closedAt: '' }]);
  });
  return out;
}

/** Starter goals and probes for one person (used when they have none yet). */
export const seedPerson = (b: BoardData, pid: PersonId) => saveMany(starterFor(pid, b.meta.num));

/** A brand-new board: sprint 1, roles, and everyone's starter goals and probes. */
export function seedBoard(): Promise<boolean> {
  const list: SaveItem[] = [['meta', 'm', { num: 1, len: 14, start: ymd(new Date()) }]];
  for (const pid of PIDS) {
    const s = STARTER_PEOPLE[pid];
    list.push(['people', pid, { role: s.role, track: s.track, goal: s.goal }]);
    list.push(...starterFor(pid, 1));
  }
  return saveMany(list);
}
