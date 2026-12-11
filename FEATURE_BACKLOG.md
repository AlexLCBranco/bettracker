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

### BT-94 — Second-half, fourth-quarter and "more X" bets get their own numbers in Analytics
**In short:** Bets on one half, one quarter or "X more from here" are marked with a click instead of by how you type them, and Analytics shows how each kind does.
**Batch:** C
From the owner, 2026-12-10: "2h and 4q and the more x (something left in da something) on bettracker should get
something on the analytics page and i know that the way i name them sucks so im open to suggestions to facilitate stats
and disp-laying them in general especially the more at some point in the game that isnt in a round situation like 2h or
4q".
**Answered (2026-12-10):** is "2h" / "4q" a bet on that half / quarter only, or any bet placed at that moment? → "2h means
that the bet is for the entire 2nd half only and 4q means that the bet is for the entire 4th quarter only and the more
points is for however amount of time i put behind the parenthesises".
- A bet (and each leg) gets an optional "Part of game" field, picked with one click from chips: Full game (the start
  value) · 1H · 2H · 1Q · 2Q · 3Q · 4Q · OT · More.
  - 1H, 2H, 1Q to 4Q, OT: the bet counts only what happens in that whole half or quarter.
  - More: "X more from here", for the time that was left when he placed it. It opens one small box, "Time left", free
    text as he writes it in his parentheses today (e.g. "5 min left in 3Q"), optional.
- Typing stays fast: in the quick-add line and the bet form, ending the text with `@2h`, `@4q` or `@more 5 min left in
  3q` sets the field and is cut from the bet's text, so "Shai 12 pts @2h" is saved as "Shai 12 pts" + 2H.
- Shown as a small tag on the bet's muted line ("2H", "4Q", "More · 5 min left in 3Q"), never inside the bet text. The
  table's alignment does not change.
- Analytics: a "By part of game" table with the same columns as the other breakdowns (bets, record, wagered, net, ROI,
  break-even win rate), one row per value in use. Bets with no value count as Full game.
- Old bets: a one-time "Fix old bets" list that finds bets whose text has 2h / 4q / "more" with parentheses in it and
  offers the value for each (for More, the text inside the parentheses becomes "Time left"), accepted one by one or all
  at once. Nothing changes without a click, and one undo brings a change back.
- Not asked, so not built: any grouping of "More" bets by how much time was left. The time left is kept as he typed it.
**Tests:** unit for the `@` endings and for the old-bets finder (2h, 4q, "more ... (…)", texts that only look alike);
database test for the field; e2e: set each chip, the tag shows, the Analytics table has the row with the right numbers,
fix old bets one by one and all at once, undo.

## Held (needs the owner's "go"; never built from "build the backlog")
