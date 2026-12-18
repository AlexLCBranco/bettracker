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

### BT-124 — Odds box: put these odds on a banked bet
**In short:** Next to "Place this bet" in the top bar's odds box there is "Add to a banked bet": it lists your banked bets with the total odds each would reach, and picking one starts its next leg with the odds filled in.
**Batch:** A
Owner, 2026-12-18 (screenshot: "-500" typed, readout "1.20 Mini", button "Place this bet"): "on the odds(0) on the haeader add a 'place inside a rollover' option with better wording if u come up with something better and it opens the banked list for me to pick which one i want to combine it from with the total odds displayed".
Wording chosen in Claude chat: "Add to a banked bet". What to build:
- The button shows when the box has valid odds and at least one bet is banked; with none banked it is not shown.
- It opens a small list of the banked bets, newest first: what the bet is, its banked amount, its odds, and the total odds with the typed odds (banked odds × typed odds) with the tier that total lands in (Mini, Semi, Pepsi, Shot), the same numbers Banked's "what if" gives.
- Picking a line opens the same form Banked opens for a bet's next leg, with the typed odds filled in; from there everything is as today (the result is a Rollover, BT-29, BT-89). Esc or a click outside closes the list and changes nothing.
- Any odds format the box reads (American, decimal, fraction) works, as "Place this bet" does.
**Tests:** unit: totals and tiers for the list. e2e: no button with nothing banked; list shows totals; a pick opens the next-leg form with the odds; saving makes a rollover; Esc changes nothing.

### BT-125 — "Even-ish" cash-out: within 20% of the stake
**In short:** A cash-out that gives back the stake give or take 20% is called "Even-ish cash-out" instead of counting as a plain cash-out.
**Batch:** A
Owner, 2026-12-18 (screenshot: "Even cash-out H$ 1.000,00 (60.24%)"): "20% plus or minus and call it even ish something i suck at wording things 20% loss is better than committing everything to a stupid decision either way thats the point".
Today (BT-121) only a cash-out equal to the stake to the cent is "Even cash-out". Change: a cash-out between 80% and 120% of the stake (both ends included) is "Even-ish cash-out"; exactly the stake is inside that and takes the same word, so there is one word, not two. Everything BT-121 does for an even cash-out (the word on cards, lists, the calendar, the whiteboard's Bets widget data, how Analytics groups it) now goes by this range. Money is never rounded: the real amount, profit or loss and the percentage of full payout show as today. Outside the range: "Cash-out" as today. The 20% is one named number in the code.
**Tests:** unit: 79.99%, 80%, 100%, 120%, 120.01% of the stake. e2e: a cash-out at 85% of the stake shows "Even-ish cash-out" with its real loss.

### BT-126 — A calendar link on every NBA bet's game
**In short:** Next to BOX and HJ on an NBA bet there is a new button that opens calendarkit's page with both teams' schedules for that game.
**Batch:** A
Owner, 2026-12-18 (screenshots: a dutch card with "Kings @ Pelicans [BOX] [HJ]", and calendarkit's SAC @ NOP both-schedules page): "gimme a button for calendarkits private version and that link directs me to this kind of tab of calendarkit".
A third mark, "CAL", after BOX and HJ, wherever those two show (cards, lists, the day's cards, the data the whiteboard's Bets widget reads). It opens, in a new tab, the private calendarkit (`gauntlet-home.vercel.app/calendar`) on its matchup page for that game (CK-62: `view=matchup` with the game's id; read the exact address from calendarkit's own code, do not guess it). Hover text: "Open both teams' schedules in calendarkit". Only for bets matched to an NBA game (the same match BOX uses); a bet with two games gets one per game, as BOX does. Football bets: nothing yet.
**Tests:** unit: the address for a matched game; none without a match. e2e: the mark shows after HJ and opens the right address.

## Held (needs the owner's "go"; never built from "build the backlog")
