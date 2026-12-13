import { createContext, useContext } from 'react';
import type { BoardData, Card, Col, Goal, GoalStatus, Owner, PersonId, Probe, Tech } from '../model/types';

/** Which dialog is open. Drafts are not edited in a dialog: they live in the Short goals tab. */
export type Editing =
  | { kind: 'card'; item?: Card; draft?: Partial<Card>; toCol?: Col; warn?: string }
  | { kind: 'goal'; item: Goal; status?: GoalStatus; warn?: string }
  | { kind: 'checkin'; item: Goal }
  | { kind: 'probe'; item?: Probe; draft?: Partial<Probe>; closing?: boolean }
  | { kind: 'tech'; item?: Tech }
  | { kind: 'person'; id: PersonId }
  | null;

/** A request to open the formulator with a new draft (from a skill, a probe, a member card...). */
export interface DraftRequest { owner: PersonId; init: Partial<Goal>; at: number }

export interface AppCtx {
  b: BoardData;
  me: Owner;
  setMe: (p: Owner) => void;
  askWho: () => void;
  filter: 'all' | PersonId;
  setFilter: (f: 'all' | PersonId) => void;
  query: string;
  /** The person the goal, map and skill views are about: the filter, else me, else Momon. */
  focus: PersonId;
  edit: (e: Editing) => void;
  openSkill: (id: string) => void;
  go: (view: string) => void;
  /** Opens the Short goals tab for this person with a new draft. */
  startDraft: (owner: PersonId, init?: Partial<Goal>) => void;
  draftRequest: DraftRequest | null;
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
