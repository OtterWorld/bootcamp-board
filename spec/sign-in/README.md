# Sign-in: three places at a time

Status: v1 built (fix 14). Today's sign-in (password → session token) is described in the
project README, Security; this spec adds the limit.

## 1. Purpose
The board has one shared password, so anyone who has it can sign in on any number of devices
(up to 50 today, the oldest pushed out silently). The team is three people. The board should
allow **three signed-in devices at a time** and refuse a fourth while the first three are still
valid, instead of pushing one of them out. A place frees up when a device signs out, when its
session expires, or when a signed-in device signs the others out.

## 2. Concepts
- **Session**: a row in `board.sessions`: the SHA-256 of a device's token, when it expires, and
  whether it was "keep me signed in" (12 hours, or 30 days renewed while used; unchanged).
- **Place**: a live session (not expired). At most **3** places. The server can't tell people
  apart (one shared password), so the limit counts devices, not people: one person on a
  laptop and a phone takes two places.
- **Full**: three live sessions exist.
- **Sign out other devices**: a signed-in device ends every session except its own.

## 3. Data
No new table or column. The change is in two web functions:

| | Before | With fix 14 |
|---|---|---|
| `board_login(p_pw, p_remember)` | keeps at most 50 sessions, pushing out the oldest | refuses with `all places taken` while 3 live sessions exist |
| `board_logout(p_tok)` | ends this session, replies nothing | `board_logout(p_tok, p_others default false)`, replies with the number of sessions it ended |

`board_login`, in order (sign-ins run one at a time: the first step locks the password row):
1. Lock the password row.
2. 30 wrong passwords, each within 10 minutes of the last → `too many attempts` (unchanged).
3. Delete expired sessions.
4. 3 live sessions → `all places taken`. **The password is not checked** and nothing is
   counted as a wrong guess, so while the board is full nobody can guess the password through
   the page at all. Anyone can tell that the board is full; that says nothing about the
   password or the data.
5. Wrong password → count it, reply null (unchanged).
6. Create the session and reply with its token.

`board_logout(p_tok, p_others)`:
- `p_others` false (the default, what older pages send): end this device's session; reply 1,
  or 0 if it was already gone. A bad token is not an error (unchanged).
- `p_others` true: the token must be a live session (`bad session` otherwise, so nobody
  without a place can sign the team out); end every **other** session and reply how many.
  This device stays signed in.

The limit (3) is in `board_login` and in `SESSIONS` (`src/model/constants.ts`, used only for
the message). Keep them equal.

## 4. Lifecycle of a place
```
free ──sign in (not full)──► taken ──sign out / expires / signed out by another device──► free
```
- A device that closes its tab without signing out keeps its place until the session expires:
  12 hours without "keep me signed in", 30 days after its last use with it. The way to free it
  sooner is **Sign out other devices** on a device that is signed in.
- If no device is signed in and all places are taken (all three tokens lost), or a device or
  the password may be in the wrong hands, the owner runs the **kill switch**,
  `sql/kill-switch.sql`, in the Supabase SQL editor: it signs every device out, and with a new
  password typed into it there (never in the file) it also changes the password. All or
  nothing: a refused password leaves the sessions as they were.
- Changing the password (phase 6) signs everyone out (unchanged).

## 5. Measures
`sql/health.sql` row 9 shows signed-in devices as `active / expired` and says `CHECK` when more
than 3 are active (possible only for sessions made before fix 14). Row 18 says whether fix 14
is in.

## 6. Screens
- **Sign-in screen**, when full: "All places are taken: at most 3 devices can be signed in at
  once. Sign out on one of them, or press "Sign out other devices" there." The password field
  keeps what was typed, so trying again later is one click.
- **Footer**, next to **Sign out** (online only): **Sign out other devices**. The first click
  turns it into "Sign out all other devices?"; a second click within 5 seconds does it.
  The banner then says "Other devices signed out: {n}." or "No other device was signed in."
  If the board can't be reached: "Could not reach the board; the other devices are still signed
  in. Try again."
- A device that was signed out by another one finds out at its next sync (within 30 seconds
  while open) and shows the sign-in screen with "Your session has ended" (unchanged).
- Every text is in `en.json` / `ru.json`.

## 7. Persistence
- `sql/14-session-limit.sql` on the live database; phases 4 and 5 updated so a fresh install
  matches. A function's parameters and reply type cannot change with `create or replace`, so
  `board_logout` is dropped and created again and the web key gets its permission back, in
  one transaction. Sessions that exist stay; if more than 3 are live when the fix runs, new
  sign-ins wait until fewer than 3 are left.
- Run the fix **before** deploying the page. Pages already open keep working: their sign-out
  sends only `p_tok`; their sign-in screen shows "Cannot reach the board" when it's full, until
  the new page is deployed.
- Nothing new is stored on the device.

## 8. Acceptance
Database (`tests/db.test.mjs`):
1. Three sign-ins work; the fourth, with the right password, is refused with
   `all places taken`.
2. While full, a wrong password is refused the same way and is not counted as a wrong guess.
3. An expired session frees its place.
4. Signing out one device frees a place; the next sign-in works.
5. `board_logout(tok, true)` ends every other session, keeps this one, and replies with the
   count; with a fake token it fails with `bad session` and ends nothing.
6. `board_logout(tok)` (what older pages send) still works and replies 1.
7. Fix 14 runs on an installed database twice, keeps the web key's permission, and the public
   schema still holds only the four web functions.

Browser (`tests/e2e/browser-checks.js`):
8. With the page and two other devices signed in, a fourth sign-in is refused.
9. **Sign out other devices** asks once more, then signs the others out; the banner says how
   many; this page stays signed in and syncing; the other tokens are dead.
10. With three places taken elsewhere, the sign-in screen shows the full message; after one
    of them signs out, the same password signs in.

## 9. Later
- Show "2 of 3 places taken" on signed-in devices.
- Name the devices ("Momon's laptop") so one can be signed out instead of all others.
