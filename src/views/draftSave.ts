// Saving a draft goal, shared by the typed formulator and the goal builder
// (spec/short-goals §7, spec/sync): autosave, a pause after a change on another device, start.
import { useEffect, useRef, useState } from 'react';
import { save, saveManyResult, saveTracked, versionOf, type SaveItem, type SaveResult } from '../data/store';
import { today } from '../model/goals';
import { uid } from '../model/text';
import type { BoardData, Goal } from '../model/types';

export type SaveState = 'idle' | 'needTitle' | 'saving' | 'saved' | 'conflict' | 'gone';
const stateOf = (r: SaveResult): SaveState => (r === 'ok' ? 'saved' : r === 'failed' ? 'idle' : r);

/**
 * Saves `draft` `delay` ms after its last change (`sig`), once it has a title. Every save carries
 * the version this form builds on. After another device changed or deleted the draft, saving
 * waits for keepMine() or for the caller to reload the stored version. Leaving the form saves
 * what is still waiting.
 */
export function useDraftSave(initial: Goal, isSaved: boolean, draft: Goal, sig: string, delay = 1200) {
  const [state, setState] = useState<SaveState>(isSaved ? 'saved' : initial.title ? 'saving' : 'needTitle');
  const first = useRef(!initial.title || isSaved);
  const vRef = useRef(initial._v);
  const paused = useRef(false);
  const pending = useRef<Goal | null>(null);
  const stamp = (g: Goal): Goal => ({ ...g, _v: vRef.current });

  const store = async (g: Goal) => {
    const { v, done } = saveTracked(['goals', g.id, stamp(g)]);
    vRef.current = v;
    const r = await done;
    if (r === 'conflict' || r === 'gone') paused.current = true;
    setState(stateOf(r));
  };
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (paused.current) return;
    if (!draft.title) { pending.current = null; setState('needTitle'); return; }
    setState('saving');
    pending.current = draft;
    const tm = setTimeout(() => {
      const g = pending.current; pending.current = null;
      if (g) void store(g);
    }, delay);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => () => { const g = pending.current; if (g && !paused.current) void save(['goals', g.id, stamp(g)]); }, []);

  /** "Keep mine": save the form on top of the version now stored. */
  const keepMine = () => {
    paused.current = false;
    vRef.current = versionOf('goals', initial.id);
    setState('saving');
    void store(draft);
  };
  /** Nothing waiting is saved any more (before discarding the draft). */
  const drop = () => { pending.current = null; };
  /** Hands the draft to another form ("Type it myself"): nothing waiting is saved here; the draft
   *  carries the version this form built on, so the other form's first save does not collide. */
  const handOver = (): { goal: Goal; unsaved: boolean } => {
    const unsaved = pending.current !== null;
    pending.current = null;
    return { goal: stamp(draft), unsaved };
  };
  /** One save makes the goal active and turns its planned steps into backlog cards. */
  const start = async (b: BoardData): Promise<boolean> => {
    pending.current = null;
    const now = Date.now();
    const goal = stamp({ ...draft, status: 'active', startDate: today(), steps: [], sprint: b.meta.num });
    const list: SaveItem[] = [['goals', goal.id, goal]];
    draft.steps.forEach((s, i) => {
      const id = uid('c') + i;
      list.push(['cards', id, { id, title: s, proof: '', notes: '', owner: draft.owner, col: 'backlog', skill: draft.skills[0] ?? '', size: 'S',
        tech: '', goal: goal.id, sprint: b.meta.num, ord: now + i, verifiedBy: '', doneAt: '', archived: false }]);
    });
    const r = await saveManyResult(list);
    if (r === 'conflict' || r === 'gone') { paused.current = true; setState(r); }
    return r === 'ok';
  };
  return { state, keepMine, drop, start, handOver };
}
