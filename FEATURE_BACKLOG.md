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

### BT-97 — "Show total swing" button
**In short:** A button shows each bet's swing: the full distance between winning it and losing it, with a total for the day.
**Batch:** A
From the owner, 2026-12-13: "i need a show total swing button which is the total plus minus of a bet ... these are just for win or lose situations i think i cant see them working on cash outs and voids but maybe u can find a way to make them work".
Confirmed by the owner (2026-12-13: "yes thats what i meant by swing thats what i want"): swing = profit if it wins + stake if it loses. 1,000 at 1.89: +1,890 when won, −1,890 when lost (he is 1,000 down and missed 890).
- A "Show total swing" switch on the Bets page. On: every settled card / row shows its swing, and the day's and the filtered period's header show the summed swing next to the normal plus / minus. Off by default; not remembered.
- Void: no swing ("–"), not counted. Cash-out: only when it has the "would have won / would have lost" mark (BT-37): would have won → what he got minus the full payout (negative: money left behind); would have lost → what he got back (positive: money saved). A cash-out without the mark shows "?" and is left out of the total, with a count ("2 cash-outs not marked").
- Bonus bets: a loss costs no real stake, so the swing is the profit only. Each kind of money gets its own total.
**Tests:** unit: win, loss, void, both cash-out marks, unmarked cash-out, bonus bet; e2e: switch on → cards and the day total show it.

### BT-98 — Market suggestions only from bets of that sport
**In short:** When you type a market, the suggestions come only from your bets in the same sport as this bet.
**Batch:** A
From the owner, 2026-12-13 (picture: game "Man City x Chelsea", Market "BTTS", suggestions "BTTS" and "3GBTTS"): "suggestions here have to be according to the bets of that sport". He then said the picture was a bad example: the point is that those football markets would also show while he types a bet for an NBA game, "so they have to be dynamic".
- Market and Selection suggestions are narrowed to the bet's sport, always. Remove the fall-back to every sport when the sport has no match (`src/lib/autocomplete.ts`): show no suggestion instead. If the sport is not set yet, take it from the game typed when that game was used before; otherwise suggest nothing until it is set.
**Tests:** unit: a football bet never gets an NBA market, also when football has no match; sport taken from a known game.

## Held (needs the owner's "go"; never built from "build the backlog")
