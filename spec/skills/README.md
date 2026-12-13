# Skills (library, routes, skill states)

## 1. Purpose
Give each of us a concrete, personal route through security skills, instead of generic topics
like "networking", and show honestly what has been proven.

## 2. Concepts
| Word | Meaning |
|---|---|
| Skill | A small, provable unit with a "done when", a reason, what it builds on, and open resources. Library: `src/library/skills.ts` (55 skills, 6 areas). |
| Route | A suggested order of skills per person: `src/library/paths.ts`. |
| Skill state | Per person: proven, in progress, scouted, next, fog (see §5). |

## 3. Data
The library and routes are code, not database rows (same for everyone, reviewed in git).
Text is ours; resources are links only. Russian names and texts: `src/i18n/ru.library.json`.
Goals, probes, cards and technologies refer to skills by id (`^[a-z0-9-]{1,40}$`).

## 4. Lifecycle
A skill has no lifecycle of its own; its state is derived from the person's items.

## 5. Measures
- **proven**: in a done goal or a done card of that person.
- **in progress**: in an active / proof-pending goal or an open card.
- **scouted**: in one of the person's probes.
- **next**: on the person's route, and everything it builds on is proven (or not on the route).
- **fog**: everything else. Drafts and dropped goals don't count.
- Suggested next: the first three *next* skills on the route, then scouted ones.

## 6. Screens
Skills tab: the route as a trail and the library by area; the skill drawer (why, done when,
resources, team states, items on the board, "Make it a goal", "Probe it first").

## 7. Persistence
Nothing stored; derived on each device.

## 8. Acceptance
A verified goal with a skill marks it proven on the Skills tab and the map.

## 9. Later
Team-wide coverage view (who can teach what).
