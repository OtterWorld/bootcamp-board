// The board's data model, as the page uses it. The database stores a compact form of
// each record (see codec.ts); everything else (XP, levels, skill states) is derived.

export type PersonId = 'p1' | 'p2' | 'p3';
export type Owner = PersonId | '';
export type Col = 'backlog' | 'doing' | 'proof' | 'done';
export type Size = 'S' | 'M' | 'L';
export type Track = 'appsec' | 'blue' | 'red' | 'undecided';
export type RetroKind = 'demo' | 'keep' | 'change' | 'try';
export type GoalStatus = 'active' | 'proof' | 'done' | 'dropped';
export type ProbeOutcome = '' | 'goal' | 'notforme' | 'later';

/** A task on the kanban board. Usually one step toward a goal. */
export interface Card {
  id: string; title: string; proof: string; notes: string; owner: Owner; col: Col;
  skill: string; size: Size; tech: string; goal: string; sprint: number; ord: number;
  verifiedBy: Owner; doneAt: string; archived: boolean;
}

/** A short, tangible goal (1-2 weeks) with a clear "done when". */
export interface Goal {
  id: string; title: string; owner: Owner; doneWhen: string; skills: string[]; status: GoalStatus;
  proof: string; verifiedBy: Owner; doneAt: string; due: string; fromProbe: string; sprint: number; notes: string;
}

/** A time-boxed question about something we don't know yet. */
export interface Probe {
  id: string; question: string; owner: Owner; hours: number; open: boolean;
  finding: string; outcome: ProbeOutcome; skills: string[]; sprint: number; closedAt: string;
}

export interface Link { u: string; t: string }
export interface Capability { t: string; done: boolean }

/** A technology someone is learning (the learning stack). */
export interface Tech { id: string; name: string; owner: Owner; skill: string; links: Link[]; caps: Capability[]; notes: string }

export interface RetroNote { id: string; kind: RetroKind; text: string; who: Owner; sprint: number; at: number }
export interface Person { role: string; track: Track; goal: string }
export interface Meta { num: number; len: number; start: string }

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
