# Bootcamp ops board

A private, text-only board for a fixed 3-person cybersecurity study group (names are set in
`src/model/constants.ts`, `NAMES`). Built with React, TypeScript, Vite and React Flow, on a
free Supabase database. The page opens on a password screen; the team shares one password,
which the database exchanges for a session.

## How it works: short goals, probes and a map
- **Short goals** belong to one person and last 3 to 14 days, with a *done when* line saying
  what you will show. The **Short goals** tab (the first one) has three parts per person:
  - **Drafts**, a formulator that walks through six questions (skill, goal, done when, an
    optional number to move, time box, first steps) and shows which checks pass. Drafts save
    themselves while you type. **Start** needs a name, a *done when* and a due date 3 to 14
    days ahead; it makes the goal active and turns the steps into backlog cards in one save.
    Everyone starts in the **goal builder** instead: no typing, a corridor of picks (skill →
    what it leads to → a proof with before/after numbers → size → optional first step) and a
    small mind map with one sentence at its centre. Each pick is saved. Each person has a style:
    Baksas gets the next three skills, lab proofs with a write-up and a line to say in an
    interview; Arch gets the next skill only, something to explain to a friend, a 5-minute show
    to a teammate and a "Now I can …" sentence; Momon gets the next three skills, a merged pull
    request for AppSec skills or a lab write-up for pentest skills, and an interview line.
    **Type it myself** under the builder switches the draft to the typed formulator. Blocks are
    written per person (`src/library/blocks.ts`). Plan: `spec/short-goals/motivation.md`.
  - **Now**: running goals with their measure, time used, pace, steps and a **Check in**
    (current value and *on track / at risk / blocked*), suggested after 3 quiet days.
  - **Record**: done, on time, median days, dropped, and the finished goals. Arch's finished
    goals ask *Did you enjoy it?* on Arch's device; everyone sees the answer, and Arch's builder
    recalls the skills Arch liked.
  Proof is required, and only a teammate can verify a goal (or a card) as done. The full plan
  is in `spec/short-goals/README.md`.
- **Probes** are for what we don't know yet: a time-boxed question ("Is Wazuh light enough for
  our servers?", 1 to 40 hours). When the time is up you write what you found and decide:
  *make it a goal*, *later* or *not for me*. A probe that becomes a goal stays linked to it.
- **Cards** on the kanban board are the small steps toward a goal (Backlog → In progress →
  Proof pending → Done), and a goal shows how many of its steps are done.
- **The skill library** (`src/library/skills.ts`) has 63 concrete skills in seven areas
  (basics, web, identity and access, secure delivery, offense, defense, risk). Each has a *done when* proof, why it
  matters, what it builds on, and links to open material (OWASP, PortSwigger Web Security
  Academy, OverTheWire, MITRE ATT&CK, CIS, NIST, tool docs). The text is ours; sources are linked.
- **Routes** (`src/library/paths.ts`) are a suggested order through the library for each person,
  with a default time box:
  - Momon: proactive AppSec in shipped code, then a pentest crash course.
  - Arch: security basics only, one small win at a time (the first CTF right after the shell).
  - Baksas: short bursts that harden, watch and respond on real servers.
- **The map** draws one person's skills as a graph with fog of war. A skill is *proven* when a
  goal or card with it is verified, *in progress* while one is open, *scouted* when a probe looks
  at it, *next* when everything it builds on is proven, and in the fog otherwise. Probes and
  goals sit beside the skills they explore and train. A skill always sits right of what it builds
  on, so every line runs left to right.
- **Topic trees** (Map > Topic tree, `src/library/topics.ts`): pick a destination and see every
  skill it takes, from first steps up, with each member's progress as a dot. The first topic is
  *Users and access in apps* (sign-in, passwords, MFA, roles, OAuth, OpenID Connect, SAML),
  proven with a local Keycloak and PortSwigger labs. More topics come one at a time.

Views: **Short goals**, **Board**, **Probes**, **Map**, **Skills** (route + library, with a
drawer to turn any skill into a draft goal or a probe), **Learning stack** (tools you're
learning, with links and "I can..." capabilities), **Retro** (per sprint, with history).

Languages: English and Russian (**EN / RU** in the header and on the password screen; the choice
is kept on the device). Texts live in `src/i18n/`: `en.json`, `ru.json` and
`ru.library.json` (the skill library, areas and routes in Russian).

## Files
- `index.html`, `src/` (the app), `vite.config.ts`, `tsconfig.json`, `package.json`.
- `spec/`: feature specs, one folder per model (short goals, board, skills, map, i18n, sync, sign-in). Plan
  a feature there first, then build it.
- `.github/workflows/pages.yml`: the deploy (manual only).
- `tests/`: translation, database and browser tests.
- Kept out of the repo by `.gitignore`: `.env` (real values for local preview), `sql/`
  (database setup, run by hand in Supabase), `node_modules/`, `dist/`.

## Set up (about 10 minutes, once)

### 1. Database (Supabase, free)
1. Sign up at https://supabase.com **with a personal email** (not "Sign in with GitHub"),
   and don't add a payment card. Create a project: neutral name, region Europe,
   *Enable Data API* on, *Grant API access to new tables automatically* off,
   *Enable RLS on new tables automatically* on. Don't connect GitHub.
2. **SQL Editor**: run the files in `sql/` in order, each in its own **New query**, with
   no text selected when you click **Run**. Each phase ends with a check query; compare its
   result with the "Check:" comment before going on. A failed phase creates nothing, so
   fix the problem and run that phase again.

   | Phase | Creates | Check result |
   |---|---|---|
   | `1-tables.sql` | private schema `board`, tables | docs, secret, sessions |
   | `2-checks.sql` | field checks (internal) | `{"o": 1, "t": "Hello"}` |
   | `3-sign-in-helpers.sql` | session check, password setter (internal) | 6 function names |
   | `4-web-functions.sql` | the four functions the page calls | 4 `board_...` names |
   | `5-access.sql` | lets the public key call those four | true, false |
   | `6-password.sql` | the team password | `password_is_set` true |
   | `7-fix-login.sql` | only for databases set up before that fix | `login_result` null |
   | `8-goals-and-probes.sql` | only for databases set up before goals and probes | a cleaned goal with `"k": ["s-ssh"]` |
   | `9-goal-measures.sql` | only for databases set up before short goals (run after 8) | a draft with `"st": ["Level 0"]` |
   | `10-tune-sync.sql` | only for databases set up before sync tuning (run after 9) | `rev_index` true, `auth_reads_first` true |
   | `11-save-conflicts.sql` | only for databases set up before conflict checks (run after 10, before deploying) | `returns_json` true, `web_can_save` true |
   | `12-goal-blocks.sql` | only for databases set up before the goal builder (run after 11, before deploying) | a cleaned draft with `"bl": ["s-firewall", "fw-bots"]` |
   | `13-fun-check.sql` | only for databases set up before the fun check (run after 12, before deploying) | a done goal with `"fn": 1` |
   | `14-session-limit.sql` | only for databases set up before the 3-device limit (run after 13, before deploying) | `login_has_limit` true, `web_can_sign_out` true, `signed_in` 0 to 3 |

   A fresh install needs phases 1 to 6 only (they already include fixes 7 to 14). Never run an
   older fix after a newer one (fix 10 is refused once 11 is in, fix 12 once 13 is in, fix 7
   once 14 is in). Any time later, `sql/health.sql` (read-only) shows one row per check: `ok`,
   `info` or `CHECK`, and `sql/kill-switch.sql` signs everyone out (and optionally sets a new
   password). If Supabase warns about "destructive operations", that is `create or replace` or the cleanup
   `delete` lines inside the functions; no saved data is touched.

3. For phase 6, replace `CHANGE-ME` with your own password (12 to 200 characters) in the
   Supabase editor only, then delete that query in Supabase (it keeps a list of your
   queries). Running it again changes the password and signs everyone out.
4. **Authentication > Sign In / Providers**: turn off **Allow new users to sign up**.
5. **Project Settings > Data API / API Keys**: note the **Project URL** and the
   **publishable** key (`sb_publishable_...`). Never use the `service_role` / `sb_secret_`
   key; the build refuses it.

### 2. Website
The two values never go into a committed file. They are compiled into the page at build time:
- **Online**: GitHub repo > **Settings > Secrets and variables > Actions** > New repository
  secret: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Then **Settings > Pages** > Source:
  **GitHub Actions**. Deploying is manual: **Actions > Deploy board to GitHub Pages > Run
  workflow** (branch `main`). It installs the exact locked packages, type-checks, builds and
  publishes `dist/` only; it refuses to build without both values. Pushing alone publishes nothing.
- **Locally**: `npm install`, copy `.env.example` to `.env` and fill in the same two names, then
  `npm run dev` and open http://127.0.0.1:8080. Without `.env` the page runs in demo mode.

Once live, every visitor's browser receives both values; they are public by design. The
team password is what keeps the board private.

### 3. First visit
Open the site, enter the password and pick who you are. Nothing is pre-filled: on an empty
board, each person starts a draft with **Goal for ...** (or **+ Short goal** on their member
card) and formulates their own first short goal. Send the link and the password to the other
two in a private chat.

## Input limits
The page and the database enforce the same limits (characters):

| Field | Limit | Rules |
|---|---|---|
| Card / goal title | 100 | required, one line |
| Goal "done when" | 200 | line breaks allowed |
| Goal measure | label 40, values 0 to 1,000,000 | start and target must differ |
| Draft steps | 5 lines of 100 | kept only while the goal is a draft |
| Proof | 300 | required before *Proof pending* / *Done*; links become clickable |
| Notes (card, goal) | 500 | line breaks allowed |
| Probe question | 150 | required, one line |
| Probe finding | 500 | required to close a probe, with a decision |
| Probe time box | 1 to 40 hours | whole hours |
| Skills on a goal or probe | 6 | ids from the skill library |
| Retro note | 200 | one line |
| Day job / sprint focus | 40 / 300 | |
| Technology name | 40 | required, one line |
| Link title / address | 40 / 300 | full `https://` (or `http://`) address only |
| Capabilities | 8 lines of 100 | one per line, duplicates removed |
| Technology notes | 300 | line breaks allowed |
| Password | 12 to 200 | |

Counts: 3 members (fixed), 20 technologies per person, 3000 items in total. Control characters
and invisible text-direction characters are removed on the page and rejected by the database.

## Security
- Tables and helper functions live in a private schema, `board`, that the web API can't
  reach. The public key can only call four functions: `board_login`, `board_logout`,
  `board_sync` and `board_save`.
- The password is stored only as a bcrypt hash. Signing in returns a random session token
  (12 hours, or 30 days with "keep me signed in", renewed while the device is in use); the
  device keeps the token, never the password, and the database keeps only the token's hash.
  **Sign out** ends the session on the server.
- At most 3 devices are signed in at a time. While 3 are, every sign-in is refused before the
  password is checked ("All places are taken"), so nobody can guess the password then either.
  A place frees up when a device signs out or its session expires; **Sign out other devices**
  (footer) ends every session but this one. Plan: `spec/sign-in/README.md`.
- **Kill switch** (owner, Supabase SQL editor): `sql/kill-switch.sql` signs every device out at
  once; with a new password typed into it in the editor, it also changes the password. Use it
  when a device or the password may be in the wrong hands, or when all places are stuck.
- 30 wrong passwords in a row (each within 10 minutes of the last) pause new sign-ins for
  10 minutes; people already signed in keep working.
- The database checks every save field by field and stores only known fields. Cards and goals
  can only be *Done* when someone other than their owner verified them.
- The page loads nothing from third parties, may connect only to its own Supabase project
  (Content Security Policy), refuses to be embedded in other sites, and React shows all text as text.
- The deploy runs pinned GitHub actions, installs exactly what `package-lock.json` lists without
  running package install scripts, and checks the build for leftover placeholders and secret keys.
- Limits of the design: everyone shares one password, so "I am" is on trust and there is no
  edit history. Don't put secrets or real findings from work systems on the board.
  **Export JSON** (footer) saves a backup file.

## Data and traffic
- Each record is one row: `path` (type and id, like `g/mxl48hz9xwhu5`) → compact JSON with short
  keys, empty values left out. Paths: `m` sprint, `p/1-3` member, `c/` card, `g/` goal, `q/` probe,
  `t/` technology, `r/` retro note. Ids are made in the browser (time + random part), so a retried
  save updates the same row. XP, levels and skill states are calculated on each device, never stored.
  Each short key is explained next to its check in `sql/2-checks.sql` (`board.clean`).
- Each change gets a revision number. Devices download only what changed since their last
  check, start by checking every 4 seconds, and slow down to every 30 seconds while nothing
  changes. A "nothing changed" answer is 2 bytes, found through an index on the revision, and
  checking the session is a read: a "keep me signed in" session is renewed at most once a day.
- No lost updates: each save says which revision it changed. If another device changed or
  deleted the item in the meantime, the save is refused, undone and explained in the banner;
  an open draft offers **Keep mine** or **Load latest** (`spec/sync`).
- Deleted items leave a small marker (path, no data) for 7 days, so other devices learn about
  the deletion; at most 3000 markers are kept. Worst-case storage is well under the free plan's
  500 MB. On the free plan without a card there are no overage charges: over a limit, Supabase
  restricts the project instead of billing. A free project **pauses after a week without
  activity**; click **Restore** in the dashboard and the data is still there.

## Tests
Need Node, Chrome (for the browser tests) and the local `sql/` folder (they skip without it):

    npm install
    npm run test:i18n  # every text key exists in English and Russian, the Russian library is complete
    npm run test:db    # every database rule, in PGlite (Postgres in WebAssembly), ~1 min
    npm run test:e2e   # a real production build in headless Chrome against a local stand-in, a few min
    npm test           # all three
    npm run build      # type-check and build (demo mode without .env)

The database tests also check that every `update`/`delete` in `sql/` has a `where`
(Supabase refuses them otherwise, and PGlite can't show that).
