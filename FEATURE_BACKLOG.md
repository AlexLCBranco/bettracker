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

### BT-247 — Results come in by themselves: the player's number from the box score
**In short:** A player bet fills in what the player really had ("34 pts") after the game, and settles like BT-246.
**Batch:** F
**Why (owner, 2026-12-26, in Claude chat):** "could it show the final score or final lines of players automatically"; "by lines i mean the final score like 24 points in the box score not betting lines of course".
**What:**
1. After BT-246. For a player bet or leg on an NBA game (pts, ass, reb and the other stats the form knows), once the game is final: "What happened" gets the player's number from the box score ("34 pts"), the row's "needed 30 · had 34" reading follows, and BT-246's settling and "Results are in" notice cover it.
2. Source: a free box score. gauntlet's Stats card reads ESPN's public data without a key; bettracker reads no box score today, it only links to them. Use the same source, from the server, cached per finished game.
3. Bets on a part of the game ("2h", "4q", "had 26 coming in"): fill them only if the source gives the player's numbers per quarter. Not checked whether it does: check first, and if it does not, leave those bets to him and say so in the report (no guess from the full-game number).
4. A player the site cannot match to the box score by name (BT-209's joined names help) is left alone and listed in the notice as "could not read".
5. One result typed for a pick still fills every bet on that pick (his rule of 2026-12-25).
**Tests:** unit from a saved box score: full-game pts / ass / reb; an unmatched name; a part-of-game bet with and without per-quarter numbers. e2e: the notice after a saved final.
**Estimate:** build ~90 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
