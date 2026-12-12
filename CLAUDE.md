# Bootcamp ops board: notes for Claude

Private, text-only kanban for a fixed team of three studying cybersecurity:
Momon (p1, owner of this repo), Arch (p2), Baksas (p3). See README.md for features and setup.

## Architecture
- Static site: `index.html` (markup + CSS), `app.js` (all logic), `config.js` (placeholders
  `__SUPABASE_URL__`, `__SUPABASE_PUBLISHABLE_KEY__`). No dependencies, no backend of our own.
- Real values: GitHub repository secrets `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, filled in by
  `.github/workflows/pages.yml`, run manually by the owner (workflow_dispatch, main only; pushes
  never deploy, keep it that way; GitHub Pages, source = GitHub Actions); locally
  from `.env` (gitignored) by `node dev-server.js` on http://localhost:8080. Never read `.env`;
  to test it, run code that prints only pass/fail, never the values.
- Database: Supabase (free plan). The page calls four Postgres functions through Supabase's
  auto-generated REST layer (PostgREST): `POST /rest/v1/rpc/<name>` with JSON keys = parameter names.
  - `board_login(p_pw, p_remember)` → 48-hex session token or null
  - `board_logout(p_tok)`
  - `board_sync(p_tok, p_since)` → rows (path, data, rev) changed after revision p_since (0 = all)
  - `board_save(p_tok, p_items)` → items `[[path, record|null], ...]`, max 50, all or nothing; null deletes
- Tables and helpers live in private schema `board` (not exposed to the API): `secret` (bcrypt
  hash + wrong-guess counter), `sessions` (SHA-256 of tokens), `docs` (path → compact JSON, rev, saved_at).
- Setup SQL is in `sql/` (gitignored, local only), run by hand in phases 1–6; `7-fix-login.sql`
  patched the live database; `health.sql` is a read-only health check.

## Data model (compact keys, defaults omitted; client derives XP, levels, trees)
Paths: `m` sprint, `p/1-3` member, `c/<id>` card, `t/<id>` technology, `r/<id>` retro note.
The key meanings are commented next to each check in `sql/2-checks.sql` (`board.clean`) and in
`ENC`/`DEC` in `app.js`. Limits in `LIM` (app.js) must match `board.clean`.

## Rules
- Never put a `service_role` / `sb_secret_` key, the database password or the board password in
  any file. Committed `config.js` keeps its placeholders; never commit real values.
- Don't commit, push or create GitHub/Supabase resources without the owner's OK.
- Supabase blocks web-originated `UPDATE`/`DELETE` without a `WHERE` (pg_safeupdate), even inside
  security definer functions. Every update/delete needs a where clause, also on one-row tables.
- Every function: `set search_path = ''` and fully qualified names (`board.x`, `extensions.crypt`).
- Server validation is the real guard; client checks are for UX. Keep both in sync.
- Write invisible/control characters as escapes (`\u202a`), never literally; check files with a
  scan for U+200B–U+200F, U+202A–U+202E, U+2060–U+2069, U+FEFF after editing regexes.
- The live database can't be rebuilt casually: change it with small `create or replace` fix
  files in `sql/`, and update the phase files too so a fresh install matches.

## Testing
- `cd tests && npm install && npm test` (needs the local sql/ folder; skips without it).
- `tests/db.test.mjs`: PGlite (Postgres in WASM with pgcrypto) loads phases 1-5 and checks
  every rule, plus a source check that every update/delete has a where (PGlite lacks
  pg_safeupdate, so also probe the live API: wrong password must return 200 null).
- `tests/e2e.test.mjs`: headless Chrome runs the real page (only its address check and
  placeholders patched) against a local PostgREST-like server backed by PGlite; the checks
  run inside the page from `tests/e2e/browser-checks.js`.
- Live smoke test without the password: `board_sync` with a fake token → 400 "bad session";
  reading `board` tables via REST → "Invalid schema: board".
