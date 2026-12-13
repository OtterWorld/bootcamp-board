# Board (cards, sprints, retro)

## 1. Purpose
The day-to-day work: small cards that move from backlog to verified done, grouped in sprints,
with a demo-and-retro at the end of each sprint.

## 2. Concepts
| Word | Meaning |
|---|---|
| Card | One small task, owned by one person, usually a step toward a short goal. |
| Proof | A link or short description of what was done; needed before review. |
| Sprint | 7–42 days; starting the next one archives done cards. |
| Retro note | Demo, keep, change or try, per sprint. |

## 3. Data
| Path | Keys (compact) |
|---|---|
| `c/<id>` card | `t` title ≤100 (required), `o` owner, `c` column 0 backlog / 1 in progress / 2 proof pending / 3 done, `p` proof ≤300 (required from column 2), `n` notes ≤500, `k` skill id, `s` size S/M/L, `x` technology id, `gl` goal id, `sp` sprint, `q` sort order, `v` verifier ≠ owner (column 3), `d` done date (column 3), `a` archived |
| `m` sprint | `n` number, `l` length (7, 14, 21, 28, 42), `s` start date |
| `r/<id>` retro note | `k` kind 0–3, `t` text ≤200, `w` who, `sp` sprint, `at` time |
| `p/1-3` member | `r` day job ≤40, `tr` track, `g` sprint focus ≤300 |
| `t/<id>` technology | `n` name ≤40, `o` owner, `k` skill, `l` ≤5 links, `c` ≤8 capabilities, `d` ticked bits, `m` notes ≤300 |

## 4. Lifecycle
Backlog → In progress → Proof pending → Done (only a teammate). Moving back is allowed.
"Start next sprint" archives done cards and starts a new sprint today.

## 5. Measures
XP per done card: S 10, M 25, L 50. Done goals add 40, closed probes 10. Level = XP / 100 + 1.

## 6. Screens
Board tab (four columns, drag and drop or arrows, search, person filter, past sprints),
Learning stack tab, Retro tab, member cards above the tabs.

## 7. Persistence
Every change is one save; other devices pick it up within 4–30 seconds (delta sync).
Polling stays cheap (fix 10): "what changed after revision N?" uses an index on `docs.rev`,
checking a session is a read (a "keep me signed in" session is renewed at most once a day),
and a save counts the board's items once, not once per item.

## 8. Acceptance
Covered by `tests/db.test.mjs` (server rules) and `tests/e2e/browser-checks.js` (flows).

## 9. Later
Edit history per card.
