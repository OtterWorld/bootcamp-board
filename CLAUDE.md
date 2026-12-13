# Bootcamp ops board: notes for Claude

Private, text-only kanban for a fixed team of three studying cybersecurity:
Momon (p1, owner of this repo), Arch (p2), Baksas (p3). See README.md for features and setup.

## Architecture
- React 19 + TypeScript + Vite, React Flow (`@xyflow/react`) for the map. No backend of our own.
  - `src/model/`: types, constants (`NAMES`, `LIM`, `MAX`), codec (compact encode/decode and the
    legacy skill-id mapping), progress (derived XP and skill states), goals (short-goal rules:
    formulation checks, pace, record), text helpers.
  - `src/data/store.ts`: replica and sync engine (`useSyncExternalStore`). No seeding: people
    formulate their own goals.
  - `src/library/`: `skills.ts` (63 skills, our own text, links only), `paths.ts` (per-person routes), `topics.ts`
    (topic trees for the map) and
    `blocks.ts` (goal builder blocks per person: leads to, proof, first step; all three people, each with a style in `STYLE`).
  - `src/ui/`: dialogs, skill drawer, shared controls. `src/views/`: ShortGoals (first tab), Board,
    Probes, MapView (lazy), Skills, Stack, Retro.
  - `src/i18n/`: `t(key, params)` / `tn(key, n)` (plurals via `Intl.PluralRules`), flat catalogs
    `en.json` and `ru.json`, plus `ru.library.json` for skill, area and route texts. The
    language is kept in localStorage `opsLang`.
- `spec/`: feature specs, one folder per model (`short-goals`, `board`, `skills`, `map`, `i18n`, `sync`, `sign-in`).
- The Supabase URL and publishable key come only from env `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`,
  compiled in by `vite.config.ts` (`__BOARD_URL__`, `__BOARD_KEY__`; it also fills the CSP placeholder
  `__SUPABASE_URL__` in index.html). Online: GitHub repository secrets, used by `.github/workflows/pages.yml`,
  run manually by the owner (workflow_dispatch, main only; pushes never deploy, keep it that way; GitHub
  Pages, source = GitHub Actions; `REQUIRE_SUPABASE=1`). Locally: `.env` (gitignored) and `npm run dev` on
  http://127.0.0.1:8080; no `.env` means demo mode. Never read `.env`; to test it, run code that prints
  only pass/fail, never the values.
- Database: Supabase (free plan). The page calls four Postgres functions through Supabase's
  auto-generated REST layer (PostgREST): `POST /rest/v1/rpc/<name>` with JSON keys = parameter names.
  - `board_login(p_pw, p_remember)` → 48-hex session token or null; error `all places taken` while 3
    sessions are live (checked before the password, spec/sign-in)
  - `board_logout(p_tok, p_others default false)` → number of sessions ended; `p_others` = sign out
    every other device (needs a live session)
  - `board_sync(p_tok, p_since)` → rows (path, data, rev) changed after revision p_since (0 = all)
  - `board_save(p_tok, p_items)` → items `[[path, record|null, base?], ...]`, max 50, all or nothing; null
    deletes. `base` = the revision the page's copy came from; if the item changed since: error
    `conflict: <path> <rev>[ deleted]`. Replies `{path: rev}`. Identical records are accepted as no-ops.
- Tables and helpers live in private schema `board` (not exposed to the API): `secret` (bcrypt
  hash + wrong-guess counter), `sessions` (SHA-256 of tokens), `docs` (path → compact JSON, rev, saved_at).
- Setup SQL is in `sql/` (gitignored, local only), run by hand in phases 1–6; `7-fix-login.sql`,
  `8-goals-and-probes.sql`, `9-goal-measures.sql`, `10-tune-sync.sql`, `11-save-conflicts.sql`,
  `12-goal-blocks.sql`, `13-fun-check.sql` and `14-session-limit.sql` (run in that order) patched the live database; `health.sql` is a read-only health check;
  `kill-switch.sql` (owner) signs every device out and optionally sets a new password.

## Data model (compact keys, defaults omitted; the client derives XP, levels, skill states)
Paths: `m` sprint, `p/1-3` member, `c/<id>` card, `g/<id>` goal, `q/<id>` probe, `t/<id>` technology,
`r/<id>` retro note. Key meanings are commented next to each check in `sql/2-checks.sql` (`board.clean`)
and in `src/model/codec.ts`. Limits in `LIM`/`MAX` (constants.ts) must match `board.clean`. Skill ids
match `^[a-z0-9-]{1,40}$`; old node ids (net, linux, ...) are mapped in `LEGACY` (codec.ts).

## Rules
- Spec first: plan or change a feature in `spec/<model>/README.md` (Purpose, Concepts, Data,
  Lifecycle, Measures, Screens, Persistence, Acceptance), then build it and keep the two in step.
- No UI text in components: every visible string is a key in `src/i18n/en.json` and
  `ru.json` (same keys; Russian plurals need one/few/many/other). Keys stay literal
  (`t('sg.start')`) or a known prefix plus a value (`t('col.' + k)`) so the i18n test can find them.
- Never put a `service_role` / `sb_secret_` key, the database password or the board password in
  any file. Committed `index.html` keeps its `__SUPABASE_URL__` placeholder and real values come
  only from env at build time; never commit real values. The build refuses `sb_secret_` keys.
- Don't commit, push or create GitHub/Supabase resources without the owner's OK.
- Supabase blocks web-originated `UPDATE`/`DELETE` without a `WHERE` (pg_safeupdate), even inside
  security definer functions. Every update/delete needs a where clause, also on one-row tables.
- Every function: `set search_path = ''` and fully qualified names (`board.x`, `extensions.crypt`).
- Server validation is the real guard; client checks are for UX. Keep both in sync.
- Saves must carry the version they were built from: spread the decoded item (`{ ...old, ... }`) or
  pass `_v: old._v` when building a new object, or a stale edit overwrites silently (spec/sync).
- Write invisible/control characters as escapes (`\u202a`), never literally; check files with a
  scan for U+200B–U+200F, U+202A–U+202E, U+2060–U+2069, U+FEFF after editing regexes.
- The live database can't be rebuilt casually: change it with small `create or replace` fix
  files in `sql/`, and update the phase files too so a fresh install matches.

## Testing
- `npm install`, then `npm test` (needs the local sql/ folder and Chrome; skips without them).
- `tests/i18n.test.mjs`: every key used in `src/` exists, en/ru key sets and placeholders match,
  and the Russian library covers every skill, area and route.
  `npm run build` type-checks and builds.
- `tests/db.test.mjs`: PGlite (Postgres in WASM with pgcrypto) loads phases 1-5 and checks
  every rule, plus a source check that every update/delete has a where (PGlite lacks
  pg_safeupdate, so also probe the live API: wrong password must return 200 null).
- `tests/e2e.test.mjs`: builds the real app with `vite build --mode e2e` (the only mode that accepts
  http://127.0.0.1 as the Supabase URL) and runs it in headless Chrome against a local PostgREST-like
  server backed by PGlite; the checks run inside the page from `tests/e2e/browser-checks.js`. React owns
  the inputs: set values with the native setter plus an input/change event, and wait after clicks.
- Live smoke test without the password: `board_sync` with a fake token → 400 "bad session";
  reading `board` tables via REST → "Invalid schema: board".
