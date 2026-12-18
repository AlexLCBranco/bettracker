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

### BT-126 — A calendar link on every NBA bet's game
**In short:** Next to BOX and HJ on an NBA bet there is a new button that opens calendarkit's page with both teams' schedules for that game.
**Batch:** A
Owner, 2026-12-18 (screenshots: a dutch card with "Kings @ Pelicans [BOX] [HJ]", and calendarkit's SAC @ NOP both-schedules page): "gimme a button for calendarkits private version and that link directs me to this kind of tab of calendarkit".
A third mark, "CAL", after BOX and HJ, wherever those two show (cards, lists, the day's cards, the data the whiteboard's Bets widget reads). It opens, in a new tab, the private calendarkit (`gauntlet-home.vercel.app/calendar`) on its matchup page for that game (CK-62: `view=matchup` with the game's id; read the exact address from calendarkit's own code, do not guess it). Hover text: "Open both teams' schedules in calendarkit". Only for bets matched to an NBA game (the same match BOX uses); a bet with two games gets one per game, as BOX does. Football bets: nothing yet.
**Tests:** unit: the address for a matched game; none without a match. e2e: the mark shows after HJ and opens the right address.

## Held (needs the owner's "go"; never built from "build the backlog")
