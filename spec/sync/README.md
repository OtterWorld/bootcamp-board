# Sync and saving: no lost updates

Status: v1 built (fix 11). Builds on the board's delta sync (spec/board §7) and fix 10.

## 1. Purpose
Today the last save wins. If a teammate verifies your goal and your device saves a check-in
before it has synced (4 to 30 seconds), the check-in writes the old status back and the
verification is gone, with no message to anyone. Every save should instead say which version
it was based on, and the database should refuse it if that version is no longer the latest.
Nobody's change disappears without them being told.

## 2. Concepts
- **Revision (`rev`)**: the number every row in `board.docs` already gets on each change
  (delete markers too). Higher means newer.
- **Seen revision**: per item, the revision of the server version this device's copy is built
  on. It comes from sync, or from the reply to this device's own save.
- **Base**: the seen revision sent with a save: "I changed the version with this revision".
  `0` means "I believe this item does not exist yet".
- **Conflict**: the base no longer matches the item's current revision, because another device
  changed or deleted it in the meantime.
- **No-op save**: a save whose record is identical to what is already stored. It is accepted
  without a new revision, whatever its base (a retried save whose first reply was lost).

## 3. Data
No new stored fields: `board.docs.rev` already exists. The change is in the request and reply
of `board_save`:

| | Today | With fix 11 |
|---|---|---|
| Item | `[path, record]`, `[path, null]` | `[path, record, base]`, `[path, null, base]`; base optional |
| Reply | nothing | `{ "<path>": rev, ... }`, the item's revision after the save, for every item |
| Error | | `conflict: <path> <rev>`, or `conflict: <path> <rev> deleted`: the first item that conflicted and its current revision |

Server rules (`board_save`, checked in order for each item, inside the one transaction):
1. `base`, when present, must be a whole number from 0 up; anything else is `bad value`.
2. Current revision = the row's `rev` (a live item or a delete marker), or 0 when there is no row.
3. **No-op**: the cleaned record equals the stored data (or, for a delete, the item is already
   deleted or absent): nothing is written and the reply gives the current revision. No check.
4. **Check**: if `base` is present and differs from the current revision → `conflict: <path> <rev>`
   (` deleted` added when the item is deleted or absent).
   The whole batch is refused, as with every other error.
5. Otherwise save as today, and the reply gives the new revision.
6. No `base` → no check (step 4 skipped). Pages opened before the update keep working.
   A path repeated in one batch is checked against the row as the earlier item left it.

## 4. Lifecycle of a save (on the page)
```
local change ──► queued ──► sent (with base = seen revision) ──► saved: seen = reply's revision
                                                    ├─────────► conflict: undone, reloaded, told
                                                    └─────────► failed:   undone, reloaded, told
```
- The change is shown at once (as today) and put in **one save queue**: a device sends one batch
  at a time, so a second save of the same item uses the revision the first save returned.
  Two quick ticks on the same technology, or the draft autosave, never conflict with themselves.
- On a conflict, queued saves of the same item are dropped too: they were built on the refused
  version. Saves of other items continue.
- Sync updates an item's seen revision only when it takes the server's version, never while the
  item has a local change waiting (the same rule that already keeps old replies from flickering).
- Demo mode has no server and no conflicts.
- How the page knows which copy an edit came from: every decoded record carries `_v`, the local
  version of the copy it was built from (never stored). A save whose `_v` is the current copy
  sends the latest revision this device knows; a save from an older copy (a dialog left open
  while sync brought a newer one) sends that copy's revision, so the server refuses it.
  The draft form keeps the version of its own last save, so autosave builds on itself.

## 5. Measures
Nothing stored. The browser tests count conflicts and saves through the test server's traffic
stats; a conflict costs one refused save and one full reload.

## 6. Screens
- **Banner** after a refused save (sticky until clicked), naming the item:
  - changed elsewhere: "Not saved: «{name}» was changed on another device. The board now shows
    the newer version; make your change again if it is still needed." (`err.conflict`)
  - deleted elsewhere: "Not saved: «{name}» was deleted on another device." (`err.conflictGone`)
  - `{name}` is the item's title, name, question or note text, cut to 40 characters.
- **Draft form** (autosave): the typed text stays in the form. The save state shows
  "Changed on another device" with two buttons:
  - **Keep mine**: saves the form on top of the latest version (base = the new revision).
  - **Load latest**: reopens the draft as the server has it.
  Autosave pauses until one is picked. A draft deleted elsewhere offers **Keep mine** only
  (saved as a new draft with the same id).
- Dialogs (card, goal, check-in, probe, technology, member) close on save as today; a conflict
  shows the banner and the item reloads to the newer version.

## 7. Persistence
- `sql/11-save-conflicts.sql` (local only): replaces `board_save`. The reply type changes from
  nothing to JSON, which Postgres cannot do with `create or replace`, so the fix drops and
  re-creates the function and grants it to `anon` again, in one transaction. Phase 4 and phase 5
  are updated so a fresh install matches.
- **Order: run fix 11 first, then deploy the page.** Pages already open keep working (no base,
  and they ignore the reply). A new page talking to a database without fix 11 gets no reply
  revisions; it then sends no bases and behaves as today (last save wins).

## 8. Acceptance
Database (`tests/db.test.mjs`):
1. Matching base: saved; the reply maps the path to a revision higher than the base.
2. Stale base: `conflict: <path>`; nothing in the batch is saved.
3. Delete with a stale base: conflict; with the current base: deleted.
4. Base 0 on an existing item: conflict. Base 0 on a new path: saved.
5. Base on an item deleted since (newer delete marker, or marker already forgotten): conflict.
6. Same record sent again with its old base: accepted, revision unchanged (no-op).
7. Deleting an already deleted item: accepted, no new marker revision.
8. Items without a base: saved as before; the reply still lists them.
9. Base that is negative, fractional or text: `bad value`.
10. Fix 11 runs on an installed database and the web key can still call `board_save`.

Browser (`tests/e2e/browser-checks.js`):
11. Another device verifies a goal; this device then saves a check-in from its older copy:
    refused, banner names the goal, the goal shows as done, the server keeps the verification.
12. Two quick saves of the same item from one device (capability ticks): both saved, no conflict.
13. A draft changed on another device while the form is open: the form shows the choice;
    **Keep mine** stores the form's text; **Load latest** shows the other version.
14. A card deleted on another device, then moved on this one: refused with `err.conflictGone`.

## 9. Later
- Merge changes to different fields automatically (a check-in and a verification touch
  different keys) instead of refusing.
- Require a base on every item once no old pages are open.
- Show who changed the item ("Arch verified this a moment ago").
