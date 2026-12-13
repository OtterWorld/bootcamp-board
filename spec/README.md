# Specs

How the board is meant to work, one folder per model. Write or update the spec **before**
building a feature, then keep it true when the code changes. Code, SQL checks and tests point
back here; when they disagree with a spec, one of them is a bug.

| Folder | Model | Status |
|---|---|---|
| [short-goals/](short-goals/README.md) | Short goals: formulating, measuring, verifying | v1 built; [goal builder](short-goals/motivation.md) v1 built for all three (Baksas, Arch, Momon) |
| [board/](board/README.md) | Kanban cards, sprints, retro | describes what exists |
| [skills/](skills/README.md) | Skill library, routes, skill states | 63 skills; identity area added |
| [map/](map/README.md) | Map: my route and topic trees | v2 built (rendering fixes, first topic) |
| [i18n/](i18n/README.md) | English and Russian UI | v1 |
| [sync/](sync/README.md) | Saving and sync: no lost updates | v1 built (fix 11) |
| [sign-in/](sign-in/README.md) | Sign-in: at most 3 devices at a time | v1 built (fix 14) |

## How a spec is written
Each model folder has a `README.md` with the same sections, so they are easy to compare:

1. **Purpose**: the problem, in two or three sentences.
2. **Concepts**: the words we use, defined once.
3. **Data**: every stored field, its compact key, limits, and who checks it
   (page = `src/model`, server = `board.clean` in `sql/2-checks.sql`).
4. **Lifecycle**: states and the allowed moves between them.
5. **Measures**: what we count and how it is derived (never stored if it can be derived).
6. **Screens**: what each view shows and does.
7. **Persistence**: what is saved where (server, this device), and when.
8. **Acceptance**: checks a test can run; each one should have a matching test.
9. **Later**: ideas we chose not to build yet.

## Shared rules (all models)
- Everything the team creates is saved to the database (`board.docs`); a device only keeps
  its sign-in token, who it is ("I am"), and its language. Nothing important lives only in a tab.
- Every stored field has a limit on the page **and** the same check on the server.
- Saves are all-or-nothing batches of at most 50 items; a failed save is undone on the page
  and explained in the banner.
- A save says which version it changed; if another device changed the item meanwhile, the
  save is refused and the person is told (spec/sync).
- Derived numbers (XP, levels, skill states, goal measures) are calculated on each device.
- The team is fixed: Momon (`p1`), Arch (`p2`), Baksas (`p3`).
