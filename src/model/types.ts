// The board's data model, as the page uses it. The database stores a compact form of
// each record (see codec.ts); everything else (XP, levels, skill states) is derived.

export type PersonId = 'p1' | 'p2' | 'p3';
export type Owner = PersonId | '';
export type Col = 'backlog' | 'doing' | 'proof' | 'done';
export type Size = 'S' | 'M' | 'L';
export type Track = 'appsec' | 'blue' | 'red' | 'undecided';
export type RetroKind = 'demo' | 'keep' | 'change' | 'try';
export type GoalStatus = 'active' | 'proof' | 'done' | 'dropped' | 'draft';
export type Health = 'ok' | 'risk' | 'blocked';
export type ProbeOutcome = '' | 'goal' | 'notforme' | 'later';
/** "Did you enjoy it?" on a done goal (spec/short-goals/motivation.md §11); '' = not answered. */
export type Fun = '' | 'liked' | 'unsure' | 'not';

/** Records carry the version of this device's copy they were built from (spec/sync), so a save
 *  from an older copy is checked against what changed since. Never stored. */
export interface Versioned { _v?: number }

/** A task on the kanban board. Usually one step toward a goal. */
export interface Card extends Versioned {
  id: string; title: string; proof: string; notes: string; owner: Owner; col: Col;
  skill: string; size: Size; tech: string; goal: string; sprint: number; ord: number;
  verifiedBy: Owner; doneAt: string; archived: boolean;
}

/** Optional number that shows a goal's progress (spec/short-goals). */
export interface Measure { label: string; baseline: number; target: number; current: number | null }

/** A short, tangible goal (3-14 days) with a clear "done when". See spec/short-goals. */
export interface Goal extends Versioned {
  id: string; title: string; owner: Owner; doneWhen: string; skills: string[]; status: GoalStatus;
  proof: string; verifiedBy: Owner; doneAt: string; startDate: string; due: string; steps: string[];
  measure: Measure | null; health: Health; checkIn: string; fromProbe: string; sprint: number; notes: string;
  /** goal builder picks: the skill id, then block ids (spec/short-goals/motivation.md); empty for typed goals */
  blocks: string[];
  /** the owner's answer to "Did you enjoy it?", kept on done goals only */
  fun: Fun;
}

/** A time-boxed question about something we don't know yet. */
export interface Probe extends Versioned {
  id: string; question: string; owner: Owner; hours: number; open: boolean;
  finding: string; outcome: ProbeOutcome; skills: string[]; sprint: number; closedAt: string;
}

export interface Link { u: string; t: string }
export interface Capability { t: string; done: boolean }

/** A technology someone is learning (the learning stack). */
export interface Tech extends Versioned { id: string; name: string; owner: Owner; skill: string; links: Link[]; caps: Capability[]; notes: string }

export interface RetroNote extends Versioned { id: string; kind: RetroKind; text: string; who: Owner; sprint: number; at: number }
export interface Person extends Versioned { role: string; track: Track; goal: string }
export interface Meta extends Versioned { num: number; len: number; start: string }

/** Everything on the board, decoded. */
export interface BoardData {
  cards: Map<string, Card>;
  goals: Map<string, Goal>;
  probes: Map<string, Probe>;
  techs: Map<string, Tech>;
  retro: Map<string, RetroNote>;
  people: Partial<Record<PersonId, Person>>;
  meta: Meta;
}

export type Kind = 'cards' | 'goals' | 'probes' | 'tech' | 'retro' | 'people' | 'meta';
