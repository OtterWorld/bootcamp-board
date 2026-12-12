# Bootcamp ops board

A private, text-only board for a fixed 3-person cybersecurity study group (names are set in
`app.js`, `NAMES`). Four views:

- **Board**: a lane per person, Backlog → In progress → Proof pending → Done. Every card needs
  a proof of done, and only a teammate can verify it.
- **Learning stack**: one block per technology you're learning, with up to 5 links,
  up to 8 "I can..." capabilities, a score and a level.
- **Skill trees**: hexagon nodes that unlock as verified work comes in.
- **Demo and retro**: per sprint, with history.

Static site (any static host) + a free Supabase database. The page opens on a password screen;
the team shares one password, which the database exchanges for a session.

Files: `index.html` (page), `app.js` (logic), `config.js` (placeholders for the Supabase URL
and publishable key), `dev-server.js` (local preview), `.github/workflows/pages.yml` (deploy).
Kept out of the repo by `.gitignore`: `.env` (real values for local preview) and `sql/`
(database setup in six phases, run by hand in Supabase).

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
   | `7-fix-login.sql` | only for databases set up before the fix: wrong passwords no longer error | `login_result` null |

   Any time later, `sql/health.sql` (read-only) shows one row per check: `ok`, `info`
   or `CHECK`. If Supabase warns about "destructive operations" for phases 3, 4 or 7,
   that is the cleanup `delete` lines inside the functions; they don't run at setup.

3. For phase 6, replace `CHANGE-ME` with your own password (12 to 200 characters) in the
   Supabase editor only, then delete that query in Supabase (it keeps a list of your
   queries). Running it again changes the password and signs everyone out.
4. **Authentication > Sign In / Providers**: turn off **Allow new users to sign up**.
5. **Project Settings > Data API / API Keys**: note the **Project URL** and the
   **publishable** key (`sb_publishable_...`). Never use the `service_role` / `sb_secret_`
   key; the page, the dev server and the deploy all refuse it.

### 2. Website
The two values never go into a committed file. `config.js` holds placeholders, filled in:
- **Online**: GitHub repo > **Settings > Secrets and variables > Actions** > New repository
  secret: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Then **Settings > Pages** > Source:
  **GitHub Actions**. Deploying is manual: **Actions > Deploy board to GitHub Pages > Run
  workflow** (branch `main`). It fills in `config.js` and publishes `index.html`, `app.js`
  and `config.js` only. Pushing alone publishes nothing. (Pages on a private
  repo needs a paid GitHub plan; otherwise use a public repo or Cloudflare Pages.)
- **Locally**: copy `.env.example` to `.env`, fill in the same two names, run
  `node dev-server.js` and open http://localhost:8080.

Once live, every visitor's browser receives both values; they are public by design. The
team password is what keeps the board private.

### 3. First visit
Open the site, enter the password, pick who you are, and click **Load starter cards** once.
Send the link and the password to the other two in a private chat.

## Input limits
The page and the database enforce the same limits (characters):

| Field | Limit | Rules |
|---|---|---|
| Card goal | 100 | required, one line |
| Proof of done | 300 | required before *Proof pending* / *Done*; links become clickable |
| Card notes | 500 | line breaks allowed |
| Retro note | 200 | one line |
| Day job | 40 | one line |
| Sprint goal | 300 | line breaks allowed |
| Technology name | 40 | required, one line |
| Link title / address | 40 / 300 | full `https://` (or `http://`) address only |
| Capabilities | 8 lines of 100 | one per line, duplicates removed |
| Technology notes | 300 | line breaks allowed |
| Password | 12 to 200 | |

Counts: 3 members (fixed), 20 technologies per person, 5 links and 8 capabilities per
technology, 3000 items in total. Control characters and invisible text-direction characters
are removed on the page and rejected by the database.

## Security
- Tables and helper functions live in a private schema, `board`, that the web API can't
  reach (in the Table Editor, pick schema **board** to see them). The public key in
  `config.js` can only call four functions: `board_login`, `board_logout`, `board_sync` and
  `board_save`.
- The password is stored only as a bcrypt hash. Signing in returns a random session token
  (12 hours, or 30 days with "keep me signed in", renewed while the device is in use); the
  device keeps the token, never the password, and the database keeps only the token's hash.
  **Sign out** ends the session on the server.
- 30 wrong passwords in a row (each within 10 minutes of the last) pause new sign-ins for
  10 minutes; people already signed in keep working.
- The database checks every save field by field and stores only known fields. A card can only
  be *Done* when someone other than its owner verified it.
- The page loads nothing from third parties, has a strict Content Security Policy, refuses to
  be embedded in other sites, and shows all text as text.
- Limits of the design: everyone shares one password, so "I am" is on trust and there is no
  edit history. Don't put secrets or real findings from work systems on the board.
  **Download a copy** (footer) saves a backup file.

## Data and traffic
- Records use short keys and leave out empty values, so they take about half the space of
  plain field names. Scores, levels, XP and skill trees are calculated on each device, never
  stored. Each short key is explained next to its check in `sql/2-checks.sql` (`board.clean`).
- Each change gets a revision number. Devices download only what changed since their last
  check, start by checking every 4 seconds, and slow down to every 30 seconds while nothing
  changes. A "nothing changed" answer is 2 bytes; the whole starter board is about 4 KB.
- Worst-case storage, with every field of all 3000 items full, is under 15 MB against the
  free plan's 500 MB. Deleted items leave a small marker for 7 days (at most 3000 markers).
  Sessions are capped at 50. On the free
  plan without a card there are no overage charges: over a limit, Supabase restricts the
  project (error 402) instead of billing. A free project **pauses after a week without
  activity**; click **Restore** in the dashboard and the data is still there.

## Tests
Need Node and the local `sql/` folder (they skip without it):

    cd tests && npm install
    npm run test:db    # every database rule, in PGlite (Postgres in WebAssembly), ~1 min
    npm run test:e2e   # the real page in headless Chrome against a local stand-in, a few min
    npm test           # both

The database tests also check that every `update`/`delete` in `sql/` has a `where`
(Supabase refuses them otherwise, and PGlite can't show that).

## Demo mode
Opened without its settings filled in (for example `index.html` straight from disk), the
page runs on its own and saves to that browser only.
