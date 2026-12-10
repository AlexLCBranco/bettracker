# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1 and up: a new item takes the highest BT number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

## Ready

### BT-86 — Links on labels
**In short:** A bet's label can carry a link: the label chip then opens it in a new tab.
**Batch:** B
From I-4
From the owner, 2026-12-10: "bettracker i-4 links on labels there should be links on labels". How it works was never
decided by him; this is the proposal kept in I-4 since 2026-11-24, built as written unless he says otherwise:
- In the inline label editor (T), a web address pasted or typed after the #label is kept as that bet's link, not as
  part of the label's text.
- The chip of a label with a link shows a small ↗ and opens the link in a new tab; a click on the chip's text part
  still edits, so adding or changing the label is as fast as today.
- The link belongs to that one bet, not to every bet with the same label. A dutch's own label (BT-73) can have one too.
- On the bet cards (Copy cards, betkit) the chip stays plain text.
**Tests:** unit for reading "#label https://…"; e2e: add, open (new tab), change and remove a link; labels without a
link behave exactly as before.

### BT-87 — "Bank it if it wins", set when the bet is made
**In short:** On the new-bet form you can tick "Bank it if it wins": when that bet wins it goes to Banked by itself, ready for its next leg.
**Batch:** B
From the owner, 2026-12-10: "option of auto banking a smaller bet if it ends up being a win on the making a bet page
somewhere in here in the new bet tab". (Banking today is a step done by hand on a won bet, BT-29.)
- A "Bank it if it wins" tick on the new-bet form and in quick-add, for a bet below shot odds (under 1.8); shown but
  off for the others.
- Settled as a win: the bet is banked at once, exactly as the hand step of BT-29 does it (same Banked list, same
  "what if", same later leg). Lost, void or cashed out: nothing is banked and the tick just goes away.
- A small "banks on win" mark on the pending bet's row says it is set; a click turns it off.
- Undo of the settle also undoes the banking.
- **Answered (2026-12-10):** does "smaller bet" mean a bet under shot odds (1.8)? → "ok thats what i meant".
**Tests:** unit for the rule; e2e: tick, settle W → the bet is in Banked; settle L → it is not; undo; turn the mark off
before settling.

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

## Held (needs the owner's "go"; never built from "build the backlog")
