# Short goals

## 1. Purpose
Each of us needs one or two small, concrete goals at a time: something finished in days, not
months, that ends in proof a teammate can check. The board has to help a person **formulate**
such a goal (most of us write goals that are too big or too vague), **measure** it while it runs,
and keep an honest **record** afterwards. Goals belong to one person; teammates verify them.

## 2. Concepts
| Word | Meaning |
|---|---|
| Short goal | One person's goal with a time box of 3 to 14 days and a "done when" proof. |
| Draft | A goal still being formulated. Saved on the server so it survives closing the tab and can be finished on another device. Not counted anywhere yet. |
| Done when | The proof you will show, in one or two sentences ("ssh-audit shows no red findings"). |
| Measure | Optional number that shows progress: a label, a baseline, a target and the current value ("Bandit levels solved: 0 → 10, now 4"). |
| Steps | The first small actions. In a draft they are a plain list; starting the goal turns them into backlog cards linked to the goal. |
| Check-in | A quick update while the goal runs: current value of the measure and health (on track, at risk, blocked). |
| Time box | From the start date to the due date. |
| Verification | Only someone other than the owner can mark a goal done, after the owner adds proof. |

## 3. Data
Path `g/<id>`, one row per goal. Page: `src/model/codec.ts`; server: `board.clean`, kind `g`
(`sql/2-checks.sql`, live database patched by `sql/9-goal-measures.sql`).

| Key | Field | Rules |
|---|---|---|
| `t` | title | required, one line, ≤ 100 |
| `o` | owner | required, member 1–3 |
| `s` | status | 0 active, 1 proof pending, 2 done, 3 dropped, 4 draft; default 0 |
| `w` | done when | ≤ 200, line breaks allowed |
| `k` | skills | ≤ 6 library ids, duplicates removed |
| `p` | proof | ≤ 300; required for status 1 and 2 |
| `v` | verified by | member ≠ owner; required for status 2, dropped otherwise |
| `d` | done date | kept only for status 2 |
| `sd` | start date | set when a draft starts (or the goal is created active) |
| `u` | due date | the end of the time box |
| `st` | planned steps | ≤ 5 one-line texts of ≤ 100; kept only for drafts |
| `ml` | measure label | ≤ 40, one line; when set, `mb` and `mt` are required and differ |
| `mb`, `mt`, `mc` | baseline, target, current | whole numbers 0–1,000,000; dropped without `ml` |
| `hl` | health | 0 on track, 1 at risk, 2 blocked; kept only for status 0 and 1 |
| `ck` | last check-in date | |
| `f` | probe it came from | id |
| `sp` | sprint | 1–9999 |
| `n` | notes | ≤ 500 |

Cards link to their goal with `gl` (see the board spec).

## 4. Lifecycle
```
draft ──start──▶ active ──submit proof──▶ proof pending ──teammate verifies──▶ done
  │                │  ▲                       │
discard          drop │ reopen                drop
  ▼                ▼  │                       ▼
(deleted)        dropped ◀────────────────────┘
```
- **Start** needs: a title, a done-when, and a due date 3–14 days ahead (checked on the page).
  It sets `sd` to today, turns the planned steps into backlog cards, and clears `st`, all in
  one save.
- **Submit proof** needs proof text; **verify** needs a signed-in teammate ("I am" ≠ owner).
- Done goals stay done; they can still be edited (for example to fix a link) by anyone.

## 5. Measures (derived on the page, never stored)
- **Progress**: with a measure, `(current − baseline) / (target − baseline)`, clamped to 0–100 %
  (works for targets that go down, too). Without one, done steps / all steps. Done = 100 %.
- **Time used**: `(today − start) / (due − start)`, clamped to 0–100 %.
- **Pace**: progress minus time used. *Ahead* above +10 points, *behind* below −20, else
  *on pace*. Shown only for active goals with a start and due date.
- **Days left**: due − today (negative = overdue).
- **Needs a check-in**: active, and the last check-in (or the start) is 3+ days old.
- **Record per person**: goals done, done on time (done date ≤ due date), median days from
  start to done, dropped goals, and the current number of active goals.
- **Formulation checks** (advisory, shown live while drafting):
  1. Named: has a title. *(required to start)*
  2. Provable: has a done-when. *(required to start)*
  3. Short: due within 3 to 14 days. *(required to start)*
  4. Measurable: has a measure, or the done-when contains a number.
  5. Grounded: trains at least one skill from the library.
  6. Startable: has at least one step.
  7. Focused: the owner has fewer than 3 active goals.

## 6. Screens
**Short goals** is the first tab. A row of chips picks the person (it follows the global person
filter, then "I am"). Three sections:
1. **Now**: each active / proof-pending goal as a panel: done-when, measure bar
   (baseline → current → target), time bar, pace, health, days left, steps with their state,
   and buttons: *Check in*, *Submit proof*, *Verify* (teammates), *Drop*, *Edit*.
2. **Drafts**: the person's drafts and the **formulator**, a guided form:
   what you want to be able to do (skill chips from the person's route, optional) → goal →
   done when → measure (optional) → time box (3, 5, 7, 10 or 14 days) → up to 5 steps →
   live formulation checks → *Start goal* or *Discard draft*. No templates are filled in for you.
3. **Record**: the measures from §5 and the finished goals (done and dropped) with their
   final measure and whether they finished on time.

Other places that start a draft for a person: the empty-board prompt, "New goal" on a member
card, and "Make it a goal" in the skill drawer (pre-selects that skill only).
Probes have their own **Probes** tab; a probe closed as "make it a goal" opens a draft linked to it.

## 7. Persistence
- Drafts save to the server automatically 1.2 s after the last change, once the title is
  filled in; the form shows *Saving…* / *Draft saved*. Before that nothing is stored.
- Every button press (start, check in, submit, verify, drop, reopen, discard) is one save.
- Starting a goal is one batch (goal + its step cards), so it either all happens or nothing does.
- If the server refuses a save, the page reloads the server copy and shows why.
- On this device only: "I am" and the language. Nothing else.

## 8. Acceptance (browser tests)
- A draft typed in the formulator is on the server without pressing Save.
- *Start goal* is disabled until the three required checks pass.
- Starting creates the goal (active, start date today) and one backlog card per step, linked to it.
- A check-in stores the current value, health and date; progress follows the measure.
- The owner cannot verify; a teammate can, and the goal moves to the record as done on time.
- Discarding a draft deletes it on the server.
- Server (database tests): drafts keep steps, other statuses drop them; a measure needs
  baseline and target; health and verifier are dropped where they don't apply; status 5 is refused.

## 9. Later
- **Next feature after spec/sync: why this goal, and what the outside world says.** Formulating
  a goal should start from motivation, not only from a skill:
  - Payoff: how will this goal help me in the next 2 to 3 months, in daily life or at work?
  - Outside feedback: what did I learn about how a real industry works in this area: its limits,
    the current approaches in other industries, and whether there is anything here for me to
    pursue? Captured when the goal is finished, so the record shows what each goal opened up.
  To be planned in this spec (new formulator questions, data keys, record view) before building.
- History of check-ins (today only the last one is kept).
- Weekly review screen for the whole team.
- Reminders outside the board (email, chat).
