# Short goals: the goal builder (motivation in blocks)

Status: v1 built for Baksas (fix 12), Arch (fix 13, §11) and Momon (§12, no database
change). Extends [README.md](README.md): same goal record, new keys `bl` and `fn`.

## 1. Purpose
Nobody starts with a clear goal. The board should not wait for a person to type one; it should
hand them pieces to choose from, one decision at a time, and show the goal growing as a small
mind map. Each piece says what the skill **leads to**: bots that bounce off, or evidence an
auditor accepts. The person ends with a short, provable goal and one sentence they could say in
an interview, without typing anything but a number.

Baksas wants to join a startup where bots and compliance are everywhere (SOC 2, ISO 27001).
The blocks are written for that: proofs live in a lab and come with a half-page write-up to
show; audit blocks name the control in both frameworks.

## 2. Concepts
| Word | Meaning |
|---|---|
| Block | One choice card: a short line, picked by a tap. Never a finished goal: blocks are pieces. |
| Corridor | The fixed order of levels. One level is open at a time; the next opens after a pick. |
| Level | ① Skill → ② Leads to → ③ Proof → ④ Size are the **core** (required, in order). ⑤ First step is **optional**. |
| Leads to | What the skill gets you. Two kinds: **Bots bounce off** (only where it fits the skill) and **Audit evidence** (names an ISO 27001:2022 Annex A control, or clause 6.1.2 for risk assessment, and a SOC 2 criterion). |
| Proof | A lab result, plus a half-page write-up. Most have two number slots (before → after) that become the goal's measure; a few are a plain yes/no result. |
| Slot | A number in a proof block, changed with − / + (or typed). The only input that is not a tap. |
| Interview line | One sentence composed from the picks, shown at the centre of the map. Derived, never stored. |
| Block set | The blocks written for one person and skill: 1–2 per level (decided: fewer is better). |
| Builder style | Per person: how many skills are offered, what the centre sentence says, what goes with every proof, and whether finished goals ask "Did you enjoy it?". Baksas and Arch differ (§11). |

## 3. Decisions (with Momon, 2026-12-13)
| Question | Decision |
|---|---|
| Order of levels | Skill first |
| Layout | Corridor on the left, live mind map on the right; on a phone the map goes under the corridor |
| Strictness | Strict core in order; optional extras; changing an earlier pick clears the picks that depend on it |
| Baksas's context | Wants to join a bot-and-compliance-heavy startup (not the current job) → lab proofs |
| Frameworks | Both SOC 2 and ISO 27001, with control numbers |
| Leads-to kinds | Bots bounce off, Audit evidence |
| Proof form | Lab result + half-page write-up |
| Interview line | Yes, at the centre of the map |
| Who notices | The team only, which is the existing teammate verification: shown as a fixed node, not a level |
| Blocks per level | 1–2 |
| Skills offered | The next 3 on the route (not done, prerequisites met), plus "show whole route" |
| Skills per goal | One |
| Momon and Arch | Keep the typed formulator until their blocks exist (since built: Arch §11, Momon §12) |
| Route | Windows and Wireshark move to the end of Baksas's route |

## 4. Data
Same path `g/<id>`. One new key (page: `src/model/codec.ts`; server: `board.clean`, kind `g`;
live database patched by `sql/12-goal-blocks.sql`):

| Key | Field | Rules | Kept for |
|---|---|---|---|
| `bl` | builder picks | array of 1–4 ids, each `^[a-z0-9-]{1,40}$`, none twice: the skill first, then the leads-to, proof and first-step blocks picked so far; empty is left out | all statuses |

Everything else lands in fields that already exist, so the Now panel, pace and record work
unchanged:

| Pick | Goal field |
|---|---|
| Skill | `k` = [skill id] |
| Proof | `t` title (block title with the slot numbers), `w` done-when (block text + "and a half-page write-up"), `ml`/`mb`/`mt` measure when the block has slots |
| Size | time box → `u` due when the goal starts (3, 5, 7, 10 or 14 days; Baksas's default 7) |
| First step | `st` = [step text]; on start it becomes a backlog card, as today |

The skill comes first in `bl` so that a draft with only a skill picked is still recognised as
built (it reopens in the builder). Before a proof is picked, the draft's title is the skill name.
A block id the page no longer knows (content changed) is skipped; the stored title and done-when
stay as they were.

**Block library** (`src/library/blocks.ts`, our own text; Russian in `ru.library.json`):
```
BLOCKS[person][skillId] = {
  leads:  [{ id, kind: 'bots' | 'audit', text, line, iso?, soc? }],   // 1–2
  proofs: [{ id, title, text, line, label?, base?, target? }],        // 1–2; {a} {b} = slots
  steps:  [{ id, text }],                                             // 1–2
  days:   [suggested, alternative]                                    // two of the time boxes
}
```
Control numbers are checked against ISO/IEC 27001:2022 Annex A and the AICPA Trust Services
Criteria before they are written.

Reference block set (Baksas, the first three skills offered):

| Skill | Leads to | Proof | First step |
|---|---|---|---|
| Harden SSH | **Bots:** password-guessing bots get nothing (keys only, no root). **Audit:** secure authentication, ISO A.8.5 · SOC 2 CC6.1 | ssh-audit red findings {a} → {b} | Run ssh-audit on the lab server and save the report |
| Host firewall | **Bots:** scanning bots see only the ports you meant. **Audit:** network security, ISO A.8.20 · SOC 2 CC6.6 | Ports open from outside {a} → {b} | Nmap the lab server from another machine |
| Patch management | **Bots:** bots scanning for known CVEs find nothing old. **Audit:** vulnerability management, ISO A.8.8 · SOC 2 CC7.1 | Pending security updates {a} → {b} | Turn on unattended security updates |

Interview line = lead line + proof line (with numbers) + size, for example:
"Scanning bots see only the ports I meant to open on my lab server: open ports seen from outside
went from 6 to 2. Written up in 7 days."

Numbers are written so they read right for any value: "went from 6 to 1" in English, and
"…: 1 вместо 6" in Russian (no number-noun agreement needed). Russian lines avoid gendered
past-tense verbs ("я сделал/сделала"); passive or present forms are used instead.

## 5. Lifecycle
```
① skill ──▶ ② leads to ──▶ ③ proof (slots) ──▶ ④ size ──▶ [⑤ first step] ──▶ Start goal
   ▲ change: clears ②③⑤      ▲ any level can be reopened from its chip
draft (autosaved on every pick) ──start──▶ active ──▶ … existing lifecycle (README §4)
```
- The first pick creates the draft on the server; every later pick is saved 0.6 s after it (quick
  picks and − / + clicks become one save).
- *Start goal* is enabled once the four core levels are picked. Starting does what it does
  today (start date, due, steps → backlog cards).
- Reopening a level (*Change*) shows its blocks with the current pick marked; picking another one
  keeps the later picks unless they depended on it (only a new skill clears ②, ③ and ⑤).
  *Continue* closes a reopened level without changing it.
- Picking a proof with slots keeps that level open so the numbers can be set; *Continue* goes on.
- The size sets the due date when it is picked (today + days). A draft left for days may fall
  under 3 days left; the size level then opens again.
- *Discard draft* works as today.

## 6. Measures
No new measures. The proof slots are the goal's measure, so pace, check-ins and the record
treat a built goal like any other. The existing formulation checks run on the result and
pass by construction (skill, done-when, measure, time box).

## 7. Screens
**Short goals tab**, person = Baksas: the formulator area becomes the builder.
```
┌ Building a goal for Baksas ─────┐  ┌ your goal (map) ───────────────────────┐
│ ✓ Skill     Host firewall Change│  │            [SKILL Host firewall]       │
│ ✓ Leads to  Bots bounce off  …  │  │                    │                   │
│ ┌ 3. What will you show? ─────┐ │  │ [LEADS TO] ─ ( "Scanning bots see only │
│ │ [▶ Open ports in an outside │ │  │   Bots       the ports I meant to open │
│ │    Nmap scan down from 6    │ │  │   bounce     on my lab server: open    │
│ │    to 1 …  + write-up ]     │ │  │   off        ports … went from 6 to 1."│
│ │ Before [−] 6 [+] → After    │ │  │              ) ─ [PROOF Firewall: …]   │
│ │        [−] 1 [+]            │ │  │     ╱            │            ╲        │
│ │ [Continue →]                │ │  │ [SIZE ?]   [FIRST STEP     [CHECKED BY │
│ └─────────────────────────────┘ │  │             optional]    a teammate]   │
│ 4 Size  Open                    │  └────────────────────────────────────────┘
│ 5 First step · optional         │
└─────────────────────────────────┘
[Discard draft]                                                    [Start goal]
```
- Left: all five levels in order. Done levels fold into one line with *Change*; levels not
  reached yet are greyed; the open level shows its 1–2 blocks as large buttons. Level ① shows the
  next 3 route skills that have blocks and a "Show the whole route" link (the whole route shows
  by itself when none is left).
- Right: a small mind map drawn with plain HTML/SVG (no React Flow, so the tab stays light):
  the interview line in the centre, one node per level around it, empty levels shown as "?",
  and the fixed "Checked by a teammate" node.
- Below 760 px the map moves under the corridor; below 520 px it is one column without lines.
- Drafts made with blocks reopen in the builder; older typed drafts open in the typed form.
- Other ways in: *New draft*, the empty-board button and the member card open the builder; the
  skill drawer opens it with the skill already picked when that skill has blocks (otherwise the
  typed form); a probe closed as "make it a goal" opens the typed form, since it brings a title.
- Arch and Momon got their builders later (§11, §12); **Type it myself** (§12) keeps the typed
  form one click away for everyone.
- Every visible text is in `en.json` / `ru.json`; block texts in `ru.library.json`.

**Skills route**: Baksas's route ends with Wireshark, then Windows.

## 8. Persistence
- One save per pick through the normal save queue: spread the decoded draft so `_v` travels
  (spec/sync), conflict banner and *Keep mine / Load latest* as for typed drafts.
- `sql/12-goal-blocks.sql` replaces `board.clean`; phase 2 is updated so a fresh install
  matches. Run it before deploying the page. A page opened before the deploy does not know
  `bl` and drops it when it saves that goal: reload open pages after deploying.

## 9. Acceptance
Database:
1. `bl` with 1–4 good ids is kept on a draft and on every other status; an empty list is left out.
2. Refused: not an array, more than 4, a bad or non-text id, an id listed twice.
   Fix 12 runs on an installed database and restates `board.clean` exactly as phase 2 has it.

Library (unit, `tests/i18n.test.mjs`):
3. Every Baksas route skill has a block set: 1–2 leads, 1–2 proofs, 1–2 steps, two time boxes;
   ids unique and not skill ids; every audit lead has `iso` and `soc` and names them in its
   line; slots are consistent; filled texts fit the goal limits in both languages; every block
   has its Russian texts with the same placeholders.

Browser:
4. Baksas's short-goals tab shows the builder (Arch: 14, Momon: 20).
5. Level ① offers at most 3 skills, in route order, none done, prerequisites met.
6. Levels open in order; *Start goal* stays disabled until the core is picked.
7. Each pick is on the server (`k`, `bl`, `t`, `w`, measure, due, step) without pressing Save;
   leaving the tab and coming back reopens the builder at the same level with the same picks.
8. Changing the skill clears leads, proof and step; changing the proof keeps the step.
9. The map shows the picks and the interview line; − / + on a slot changes the line and `mb`/`mt`.
10. *Start goal* makes an active goal that keeps `bl`, with the step as a backlog card; the next
    skills offered move on.
11. After switching to Russian, the corridor, blocks and line are in Russian.

## 10. Later
- "Write it myself": free text inside the builder for any level.
- More leads-to kinds: customer questionnaire answer, career step.
- The outside view from the first draft: after proof, how the industry does this, its limits,
  how other industries solve it, and whether to pursue it; a payoff review about two months
  after a goal is done; goals that build on an earlier one.

## 11. Arch (p2): built, fix 13
Arch is a complete beginner who is **curious, not sure yet** which part of security to go for.
The builder for Arch is about tiny wins and finding out what is fun, not about a job.

### Decisions (with Momon, 2026-12-13)
| Question | Decision |
|---|---|
| Where it pays off | Curious, not sure yet: exploration, low pressure |
| Skills offered | Only the next one on the route (plus "Show the whole route") |
| Leads to | One kind: **Explain it to a friend**: what Arch will be able to explain in plain words afterwards (1–2 per skill) |
| Proof form | **Show a teammate**: a 5-minute show-and-tell to Momon or Baksas, who then verify the goal |
| Size | 3 or 5 days for every skill; bigger skills (shell, CTF) are done over several goals, the slots carry the progress (Bandit levels 0 → 5, then 5 → 10) |
| Centre sentence | "Now I can …" (plain words, no interview framing) |
| Fun check | Yes, in this feature: a done goal asks "Did you enjoy it?" (*Liked it / Not sure / Not for me*) |
| Who answers | Arch, in the Record, while the device says "I am Arch"; others see the answer |
| What it does | Shown per goal in the Record; the builder's skill step reminds "You liked: …". The route order stays the same |
| Route | The CTF moves right after the shell (it needs the shell): … lab → shell → CTF → crypto … |
| Tone | Plain words, as in the worked example below |

### Builder style
| | Baksas (p3) | Arch (p2) |
|---|---|---|
| Skills offered | next 3 | next 1 |
| Leads-to kinds | bots, audit | explain |
| Centre sentence | "{lead}: {proof}. Written up in {n} days." | "Now I can {lead}: {proof}. Done in {n} days." |
| With every proof | "Plus a half-page write-up." | "Shown to a teammate in 5 minutes." |
| Fun check | no | yes |

Lead lines for Arch are infinitive phrases ("explain the three things to check before clicking a
link"), so "Now I can …" / "Теперь я могу …" reads right in both languages without gender.

### Data
One more goal key (server: `board.clean`, kind `g`; live database patched by
`sql/13-fun-check.sql`):

| Key | Field | Rules | Kept for |
|---|---|---|---|
| `fn` | did you enjoy it? | 1 liked it, 2 not sure, 3 not for me | done goals only (dropped otherwise, like the verifier) |

The block library gets the lead kind `explain` and a style per person (`STYLE` in
`src/library/blocks.ts`).

### Reference block set (Arch, the first three skills)
| Skill | Explain it to a friend | Show a teammate | First step |
|---|---|---|---|
| Map the field | what five security jobs do all day | security jobs I can explain {a} → {b} | Read one "day in the life" of a SOC analyst |
| Lock down your own accounts | why a second factor stops most account takeovers · why a password manager beats a good memory | important accounts with MFA {a} → {b} (no codes shown) | Install a password manager and save one login in it |
| Spot a phishing message | the three things to check before clicking a link · why "urgent!" emails are a red flag | phishing quiz score {a} → {b} of 8 · warning signs found in my own spam folder {a} → {b} | Take the phishing quiz once, cold |

Example centre: "Now I can explain the three things to check before clicking a link: my phishing
quiz score went from 5 to 8. Done in 3 days."

Proofs never ask for secrets: no codes, passwords or real work findings on the board (the
board rule); a show-and-tell can use a screen share with sensitive parts covered.

### Screens
- Arch's short-goals tab shows the builder (same layout as Baksas's) with one skill offered.
  When Arch has answered the fun check before, the skill step shows "You liked: …" (skills
  answered *Liked it*, newest first, at most three).
- **Record**: each done goal of someone with the fun check shows the answer as a tag; without an
  answer, and on Arch's own device, three buttons: *Liked it*, *Not sure*, *Not for me*. One
  save each; the answer can be changed by pressing another button.

### Persistence
- `sql/13-fun-check.sql` replaces `board.clean` (adds `fn`); phase 2 is updated so a fresh
  install matches. Run it before deploying the page, and reload open pages after deploying: a
  page from before does not know `fn` and drops it when it saves that goal. Fix 12 now stops
  with an error when fix 13 is already in, so running it again by mistake cannot drop `fn`.
- The answer is one save of the done goal, spread from the decoded record (spec/sync).

### Acceptance
Database:
12. `fn` 1–3 is kept on a done goal and dropped on any other status; 0, 4, text refused (on
    any status). Fix 13 runs on an installed database and restates `board.clean` exactly as
    phase 2 has it; fix 12 is refused after it.

Library:
13. Every route skill of Arch has a block set as in acceptance 3, with `explain` leads only
    and the time boxes 3 and 5.

Browser:
14. Arch's tab shows the builder with exactly one skill offered (the next on the route).
15. A built goal for Arch: the centre reads "Now I can …", the done-when ends with the
    show-a-teammate note.
16. A done goal of Arch's shows the three fun buttons on Arch's device, not on another
    member's; pressing one stores `fn` and shows the tag; the builder then says "You liked: …".
17. Arch's route: the CTF comes right after the shell.

## 12. Momon (p1): built, no database change
Momon is a senior full-stack developer (about 7 years) who wants security to pay off in four
ways: as the security champion at work, toward an AppSec role, on a pentest side track, and in
interviews. AppSec skills end in a code change, pentest skills in a lab result.

### Decisions (with Momon, 2026-12-13)
| Question | Decision |
|---|---|
| Where it pays off | All four: security champion at work, a move into AppSec, a pentest side track, security in interviews |
| Leads to | Four kinds: **Safer at work**, **AppSec portfolio**, **Pentest track**, **Interview story**. Each skill gets the best 2 (1–2 per level stays); every kind shows up somewhere on the route |
| Skills offered | The next 3 on the route, plus "Show the whole route" (like Baksas) |
| Proof form | A merged change for AppSec skills, a lab result for pentest skills |
| With the proof | Code: "Merged in a pull request."; lab: "Plus a half-page write-up." |
| Work code | Kept simple for now: proofs say "one repo" and count things; no work repo, service or finding names on the board (the board rule) |
| Size | 7 or 10 days for every skill |
| Centre sentence | An interview line, like Baksas: "{lead}: {proof}. Shipped in {n} days." after a code proof, "… Written up in {n} days." after a lab proof |
| Fun check | No |
| Route | Unchanged: AppSec first, then the pentest crash course, then the deeper topics |
| Typed form | Kept for everyone: a **Type it myself** link in the builder opens the typed formulator |
| Tone | As in the worked example below |

### Builder style (all three)
| | Momon (p1) | Arch (p2) | Baksas (p3) |
|---|---|---|---|
| Skills offered | next 3 | next 1 | next 3 |
| Leads-to kinds | work, role, pentest, interview | explain | bots, audit |
| Centre sentence | interview line | "Now I can …" | interview line |
| With the proof | per proof: pull request (code) or write-up (lab) | show to a teammate | write-up |
| Fun check | no | yes | no |

What comes with a proof is the person's default unless the proof names its own (`with` on the
proof). The time at the end of the centre sentence follows it: "Shipped in {n} days." after a
pull request, "Written up in {n} days." after a write-up, "Done in {n} days." after a show.

### Data
No new key and no database change: lead kinds and styles live only in the page
(`src/library/blocks.ts`, `STYLE`); goals keep `bl` as before.

### Reference block set (Momon, the first three skills, and the worked example)
| Skill | Leads to (best 2) | Proof | First step |
|---|---|---|---|
| Threat modeling | **Interview story:** threat-model a service live, from trust boundaries to owners. **Safer at work:** threats in one service found before they ship | threats with an owner {a} → {b}, the diagram in the repo docs (pull request) | Draw the data flow of one service with its trust boundaries |
| OWASP Top 10 | **Interview story:** every Top 10 risk mapped to code I know. **AppSec portfolio:** a Top 10 cheat sheet for my stack | Top 10 categories mapped to my stack {a} → {b} (pull request) | Read A01 and find one example in code you know |
| Intercepting proxy | **Pentest track:** intercept, change and replay any request. **AppSec portfolio:** a proxy set up for testing my own apps | Juice Shop challenges solved through the proxy {a} → {b} (write-up) | Run Juice Shop locally and send the browser through Burp or ZAP |
| Secret scanning (worked example) | **Safer at work:** leaked keys never reach main: gitleaks blocks them in CI. **AppSec portfolio:** a secret-scanning gate set up end to end, ready to demo | gitleaks findings in one repo's history {a} → {b}, with a gitleaks gate in CI (pull request) | Run gitleaks on one repo's full history |

Example centre: "Leaked keys can't reach main in my repos: gitleaks findings in the history went
from 3 to 0. Shipped in 7 days."

Lab counts (PortSwigger labs, Juice Shop challenges) are checked against the sites before they
are written; the slots only suggest numbers, Momon can change them.

### Screens
- Momon's short-goals tab shows the builder, like Baksas's, with the next three skills.
- A proof block ends with its own note: "Merged in a pull request." or "Plus a half-page
  write-up." (The note is shown as written, without a leading "+".)
- **Type it myself** (all three people), under the builder: opens the typed formulator for the
  same draft. What is picked so far becomes the typed form's starting text (title, done-when,
  measure, due, step); the next save of the typed form drops `bl`, so the draft opens in the
  typed form from then on. A new empty draft gets the person's default time box.

### Persistence
- No SQL. The switch to the typed form carries the draft's current version, so the typed form's
  first save does not collide with the builder's last one (spec/sync).

### Acceptance
Library:
18. Every route skill of Momon has a block set as in acceptance 3, with leads of the four kinds
    only (every kind used on the route), the time boxes 7 and 10, and each proof ending in a pull
    request or a write-up. One exception: the pentest report's proof is itself the write-up, so it
    ends "Shown to a teammate in 5 minutes." and its centre "Done in {n} days."

Browser:
19. Momon's tab shows the builder with the next three route skills; typed drafts made before
    still open in the typed form.
20. A code proof: the done-when ends "Merged in a pull request." and the centre "Shipped in
    {n} days."; a lab proof: "Plus a half-page write-up." and "Written up in {n} days."
21. No "Did you enjoy it?" on Momon's done goals.
22. **Type it myself** opens the typed form with the picks as text; editing it saves the draft
    without `bl` and without a conflict; on a new empty draft it opens an empty typed form.

