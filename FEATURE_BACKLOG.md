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

### BT-115 — A dutch starts with a total stake of 1 unit
**In short:** "Log dutch as bets" opens with the total stake already at 1 unit, split across the selections; you only type a stake when you want another one.
**Batch:** A
**What:** from the owner 2026-12-17, with a screenshot of "Log dutch as bets" (total stake typed by hand as 100, shown "H$ 100,00 = 0,1u"): "dutches have to have the default total stake of one unit". Wherever a dutch is started (the Betting Tool, "Log dutch as bets", a dutch from the quick-add, a dutch inside a rollover or ladder only when no stake comes from the step before), the total stake box starts at 1u of the chosen Money (BT-38's unit for that money), shown the same way a typed "1u" shows, and the splits are worked out at once. Changing Money re-reads the unit while the box is untouched; once the owner types a stake it is never overwritten. Edit dutch keeps the saved stake.
**Tests:** unit: the starting stake for each kind of money, with a unit set and with none (then empty, as today). e2e: open Log dutch with two selections: the total reads 1u, both splits have stakes that add up to it, and saving without touching the stake logs them; type 100, switch Money, the 100 stays.

### BT-116 — A dutch below shot level: "Bank it if only one wins"
**In short:** A dutch whose combined odds are below shot level gets a tick box "Bank it if only one wins": when exactly one selection wins, its return goes to Banked by itself, ready to roll into the next bet.
**Batch:** A
**What:** from the owner 2026-12-17, with a screenshot of "Edit dutch" (Avdija 30 pts @2.96 + Morant 25 pts @3.30, combined 1.56): "for non solo level dutches there should be the option of auto banking if it only one leg wins". "Solo level" is his word for a dutch whose combined odds are a shot on their own (he wrote "a 1,94 dutch solo level"); use the same line BT-112 uses for dutch levels, and write the number in the report. This is BT-87 ("Bank it if it wins") for dutches.
- The box shows in Log dutch and Edit dutch, next to "No brainer", only while the combined odds are below that line; above it the box is hidden and the setting is off.
- When the dutch is settled with exactly one selection won and the rest lost: the dutch's return is banked exactly as BT-87 banks a single bet (same Banked entry, same next steps, one entry for the dutch, not one per split).
- Two or more won: nothing is banked by itself (that return is already more than a shot); the usual manual Bank stays possible. None won, a void or a cash-out among the splits: nothing is banked.
- Changing a result afterwards undoes or redoes the banking the same way BT-87 does. A dutch inside a rollover or ladder does not show the box.
**Tests:** unit: banked on exactly one win; not on 0, on 2, on a void, on a cash-out; hidden at and above the line; a result changed from W to L removes the banked entry. e2e: log a 2-selection dutch at combined 1.56 with the box ticked, settle one W one L, the Banked tab shows one entry with the dutch's return.

### BT-117 — A cashed-out card says what the cash-out paid
**In short:** A card marked "Cash-out" shows the amount cashed out and what that made or lost, plus "woulda won" / "woulda lost" when that is set.
**Batch:** B
**What:** from the owner 2026-12-17, with a screenshot of a card (KPJ 12 pts · 76ers @ Magic · @1.88 · H$ 1.000,00 · "Cash-out"): "these cash out cards have to give me the cash outed value maybe also the woulda won/loss if its available". On every place this bet card is drawn (the Analytics calendar's day panel, the Today tab's cards if they are the same card, the card copied for the whiteboard and the feed the gauntlet Bets widget reads): under the stake line a cashed-out bet shows "Cashed out H$ 850,00 · −H$ 150,00" (the amount, then the net in the win or loss colour, with the percentage of the stake on hover, as BT-34 stores both). When BT-37's mark is set it adds "woulda won" or "woulda lost" and, for "woulda won", what it would have paid on hover. A cashed-out split of a dutch or leg of a rollover shows the same on its line. Nothing is cut with "…": the card gets taller if needed, and all cards in a row keep the same alignment.
**Tests:** unit: the line for a cash-out above the stake, below it, equal to it, with each woulda mark and with none. e2e: a cashed-out bet's card in the day panel shows the amount and the net; with "woulda lost" set the words show. The gauntlet feed carries the two new fields (contract test).

### BT-118 — A dead rollover still shows its total odds
**In short:** A lost rollover's card shows the total odds it was going for and what it would have paid, never "@ 0.00".
**Batch:** B
**What:** from the owner 2026-12-17, with a screenshot of a lost rollover card ("ROLLOVER Wemby 6 more pts + Maxey 3 2h ass or 15 2h pts ×2 · @ 0.00 · H$ 1.000,00", legs @1.51 Won, then a dutch @2.40 and @2.94 both Lost): "i still wanna see the rollover total value if it dies this @0.00 thing makes no sense". Find first why 0.00 is shown (likely the total is read from the return, which is 0 after a loss). The total odds of a rollover are its legs' odds multiplied, a dutch step counting as its combined odds; they do not depend on the result. Lost, won, cashed out or still open, the card and the Bets table row show that number (the example: 1.51 × the dutch's combined odds). A lost one adds on hover "would have paid H$ ..." from the first stake. Check the same for a dead ladder and fix it there too if it shows 0.00. Analytics numbers must not move: this is display only, say so in the report after checking a total before and after.
**Tests:** unit: total odds of a rollover with a single leg then a dutch step, lost at the first step, lost at the second, won, cashed out; never 0 while it has a leg with odds. e2e: the screenshot's case shows the multiplied odds and no "0.00"; Analytics' profit for that day is unchanged.

### BT-119 — Analytics calendar: the day's bets laid out so nothing hides
**In short:** Clicking a day shows its bets in a tall panel with no sideways scroll and no holes: cards in even columns, in the order placed, each with what it made or lost.
**Batch:** B
**What:** from the owner 2026-12-17, with a screenshot of the day panel (Mon 14 Dec, 13 bets): "is this really the best way of displaying the bets of the clicked day of the calendar tab in analytics". Claude chat's answer: no. In the screenshot the panel is a small window with both a sideways and an up-down scrollbar, the right column's cards are cut off, cards of different heights leave big empty holes, and a card does not say what it made or lost. Build this (the owner checks it live and may change it):
- The panel is as tall as the window allows (never a small box inside the page) and as wide as its cards need; it never scrolls sideways at any window width from 1366 px. Only one up-down scroll, the panel's.
- Columns of equal width, as many as fit (2 or 3); cards are packed so no column has a hole bigger than one card (columns filled top to bottom, order kept reading down then across), in the order the bets were placed, open bets first.
- Every settled card shows its net at the right of the stake line ("+H$ 560,00" / "−H$ 1.000,00") in the win or loss colour; BT-117 and BT-118 give the cash-out and rollover lines.
- The header (net, record, wagered, count, the sport chips, "Open in Bets →", the note) stays pinned while the cards scroll.
- Esc and a click outside close it; ‹ › still walk the days.
**Tests:** e2e on a day with 13 bets including a dutch, a rollover and a cash-out, at 1366x768 and 1920x1080: the panel's scrollWidth is not larger than its clientWidth; no card is cut by the panel's edge; the cards are in placed order; each settled card shows a net; the header stays in view after scrolling to the last card.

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
