import { createContext, useContext } from 'react';
import type { BoardData, Card, Col, Goal, Owner, PersonId, Probe, Tech } from '../model/types';

/** Which dialog is open. Drafts prefill a new item (for example a goal from a skill or a probe). */
export type Editing =
  | { kind: 'card'; item?: Card; draft?: Partial<Card>; toCol?: Col; warn?: string }
  | { kind: 'goal'; item?: Goal; draft?: Partial<Goal>; warn?: string }
  | { kind: 'probe'; item?: Probe; draft?: Partial<Probe>; closing?: boolean }
  | { kind: 'tech'; item?: Tech }
  | { kind: 'person'; id: PersonId }
  | null;

export interface AppCtx {
  b: BoardData;
  me: Owner;
  setMe: (p: Owner) => void;
  askWho: () => void;
  filter: 'all' | PersonId;
  setFilter: (f: 'all' | PersonId) => void;
  query: string;
  /** The person the map and skill views are about: the filter, else me, else Momon. */
  focus: PersonId;
  edit: (e: Editing) => void;
  openSkill: (id: string) => void;
  go: (view: string) => void;
}

export const Ctx = createContext<AppCtx | null>(null);
export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('outside the app');
  return c;
}

export const hit = (q: string, ...xs: string[]) => !q || xs.some(x => x.toLowerCase().includes(q));
export const inLane = (filter: 'all' | PersonId, owner: Owner) => filter === 'all' || owner === filter;
export const colorOf = (p: Owner) => `var(--${p || 'teal'})`;
