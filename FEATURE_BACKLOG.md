# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1 and up: a new item takes the highest BT number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

## Ready

Words the owner uses (keep them in the UI):
- **PP**: one combination ticket aiming at total odds of about 20, placed with bonus money. (What the letters stand
  for was never said: do not expand them.)
- **Batch**: a set of PPs built and placed together from one pool of legs. He ran several batches a week, with
  about 100 PPs open at once.
- **Tiers** of legs inside a batch, by his confidence: **Major-major** (the no-brainer, around odds 2, on every PP),
  **Major** (next best, on many PPs; majors can have more than one level), **PP shot** (third tier, on a fixed
  small number of PPs).
- Why it exists: research, not profit. Every opinion gets a spot, and the results show whether what he believes
  works in volume. Before, it was done in Excalidraw with AIs inventing the scheme per batch, the history lived only
  in the bookmaker's app and vanished, and both building and following 100 PPs was the part that broke.

### BT-159 — The whiteboard can save a bet's Pre and Post notes
**In short:** Nothing changes in bettracker's pages: a note written on the gauntlet's game board is saved on the bet here.
**Batch:** G
**Why (owner, 2026-12-21):** "im assuming that this will be the main place for notes pregame/postgame and ill ramble on selfchat mid game" (the gauntlet's game board). So the board's text and bettracker's Pre and Post notes must be one text, never two copies. gauntlet GT-90 writes them and waits for this.
**What:** after BT-158.
- One small save the whiteboard can call for the two notes only: "set the Pre note (or the Post note) of this bet, or of this dutch, to this text". It uses the same save the app itself uses for those notes (a bet's edit; `/api/dutch-notes` for a dutch): no second way of writing a note.
- It is behind the same password as every other change in bettracker (`src/proxy.ts`): no new key, nothing weaker.
- It takes the stamp BT-158 gave for that note. If the note has changed here since, nothing is saved and the answer says so with the note as it is now, so the board can show it and never overwrite it blindly.
- Only Pre and Post. The Live note, the bet's money, odds, result and every other field cannot be changed through it.
- The notes show in bettracker exactly as if typed here.
**Tests:** unit: saves Pre and Post for a bet and for a dutch; a stale stamp saves nothing and returns the current note; any other field in the request is refused; without the password it is refused. e2e with a throwaway bet: save through it, open the bet in bettracker, the note is there.

## Held (needs the owner's "go"; never built from "build the backlog")
