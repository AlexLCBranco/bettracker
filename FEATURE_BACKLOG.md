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

### BT-170 — The ladder card: links, and what started the ladder
**In short:** The ladder card the whiteboard draws gets a link on its title, on each rung and on each leg, and a line saying which bet started it.
**Batch:** C
**Why (owner, 2026-12-22):** "the ladder widget has to be clickable and direct me to places man its currently just dead in the whiteboard and i would also want to know what triggered the ladder in this case it was the ad trae dutch that went double win".
**What:**
- In the ladder card of BT-147 (and the ladder on the Bets page): the title opens the ladder on the Bets page; a rung opens that bet there; a leg's name opens its game's board on the whiteboard when the bet has a game, as the row's game board link does. Links open in a new tab from the whiteboard, in place inside bettracker.
- A ladder started from a bet (a banked win, a dutch that paid, any bet it was started from) keeps which bet that was. The card and the Bets page show one grey line under the title: "Started from: <the bet's name> · <how it ended>", for example "Started from: AD or Trae dutch · both won". It is a link to that bet.
- A ladder made before this item with no such record shows no line. Nothing is guessed.
- What the whiteboard reads for a ladder carries the links and the "started from" text, so the whiteboard needs no rule of its own.
**Tests:** unit: a ladder started from a dutch that won both splits gives "both won"; one with no record gives no line. e2e: the card's title, a rung and a leg are links with the right addresses; the line shows on the Bets page.
**Estimate:** build ~30–45 min · suite ~5 min

### BT-171 — Planned picks the whiteboard can draw
**In short:** Nothing changes on screen: the whiteboard can now read a day's planned picks and draw them as a small list.
**Batch:** C
Blocked: waits for bettracker BT-165
**Why (owner, 2026-12-22):** "planned bets should also get a widget in the gauntlet".
**What:** As BT-147 did for ladders: one answer the whiteboard can read with a day's planned picks (name, day, placed / skipped / not placed, the why of a skip) and a small card that draws them as lines of one height, grey for not placed, in the Bets widget's row style (BT-144). "Place" on a line opens bettracker's bet window for that pick in a new tab.
**Tests:** unit: the answer for a day with placed, skipped and waiting picks; e2e: the card draws three states and "Place" has the right address.
**Estimate:** build ~25–35 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
