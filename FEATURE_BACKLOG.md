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

### BT-120 — New bet: "TV game" and "Special game" boxes
**In short:** The New bet window gets two more tick boxes: "TV game", and "Special game", which opens a short list to tick (Christmas Day, NBA Cup, against his old team ...).
**Batch:** C
**What:** from the owner 2026-12-17, with a screenshot of New bet (tick boxes Ladder, No brainer, "Bank it if it wins"): "one of these squares should be tv game? and also another one should be holiday/meaningful situation something like that like christmas day im missing the key word like a special situation/occasion opens a new box of checkable stuff like christmas game vs an ex teammate/team nba cup stuff like that". He did not settle the word: the box is labelled "Special game" until he picks another.
- "TV game": a tick box beside No brainer. If the game picked for the bet comes from the day's games list and that data says the game is on US national TV, tick it by itself (the owner can untick); check whether the games data this app already reads carries that flag, and if it does not, the box is manual only: do not add a new data source for it, say so in the report.
- "Special game": ticking it opens a small box of things to tick, more than one allowed: Christmas Day, Opening night, NBA Cup, Against his old team, Against an old teammate, Rivalry, Holiday (other), plus "add your own", which is remembered for next time. Unticking "Special game" clears them.
- Both are saved on the bet, show as small tags where "No brainer" shows on the bet (row, card, detail), can be edited later, and work in "Save and add another", in Log dutch (one set for the whole dutch) and in the quick-add. Keep the window's rows aligned: the new boxes sit on the existing tick-box lines, the list opens under them without moving the fields below more than its own height.
- Football bets get the same two boxes; the list there starts with: Derby, Final, Against his old team, Holiday (other).
**Tests:** unit: saving and reading both marks; clearing; the remembered own entries; the auto-tick when the data has the TV flag. e2e: tick "Special game", choose two, save, reopen: both ticked and the tags show on the row; a dutch saves one set on all its bets.


## Held (needs the owner's "go"; never built from "build the backlog")
