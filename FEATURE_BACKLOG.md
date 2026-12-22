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

### BT-164 — A "Planned" tab for planned bets
**In short:** Planned picks get their own tab with a count, and stop showing on Open and Today.
**Batch:** A
**Why (owner, 2026-12-22):** "shouldnt there be a planned tab for planned bets"; "i dont wanna see planned bets every time im checking the bets i have".
**What:**
- The tabs become Today · All · Open · Planned · Settled · Banked. "Planned" shows the number of planned picks in the same kind of badge as Open's.
- The dashed planned rows (BT-142) are drawn only on the Planned tab, newest day first, with Place, Skip and × as today. They no longer sit on top of Open or Today. "+ Plan a bet" stays where it is and works from every tab.
- The search finds planned picks only on the Planned tab. Back and forward (BT-163) walk this tab like the others.
**Tests:** unit and e2e: a planned pick shows on Planned and on no other tab; the badge counts them and goes away at zero; Place, Skip and × work from the tab; the table's columns stay aligned with the other tabs.
**Estimate:** build ~20–30 min · suite ~5 min

### BT-165 — A planned pick comes off the plan when its bet is made
**In short:** Saving a bet offers to take the matching planned pick off the plan, and picks never placed go grey as "Not placed".
**Batch:** A
**Why (owner, 2026-12-22):** "planned bets gotta disappear or something on bettracker once a similar bet is made how will that work we gotta get a system down". He said "ok" to this system the same day.
**What:**
- "Place" on a planned pick keeps working as it does (BT-142).
- A bet saved any other way (quick add, full form, a dutch, a rollover, a ladder rung): when a planned pick of the same day (the app's day, to 5 a.m.) shares a word of at least 3 letters with the bet's selection, any split or any leg, ignoring case, accents and the words "pts", "ass", "reb", "ml", "the", "more", "over", "under", the form shows one line above Save: "Takes 'zion pts' off the plan", with a ticked box. One line per matching pick. Unticked, the pick stays. Quick add has no form: there the pick comes off and the undo line says "Bet added · 'zion pts' off the plan".
- Nothing is ever taken off silently, and one Ctrl+Z brings back both the bet's absence and the pick.
- A planned pick whose day is over (past 5 a.m.) and was neither placed nor skipped turns grey with the words "Not placed", moves under a thin "Earlier" line at the bottom of the Planned tab, keeps Skip (to say why and mark Woulda won / Woulda lost) and ×, and no longer counts in the tab's badge.
**Tests:** unit: the word match (accents, case, ignored words, a leg of a dutch, no match on a 2-letter word); the day edge at 5 a.m. e2e: the line shows and unticking keeps the pick; quick add takes it off and undo restores it; a pick of yesterday shows "Not placed" under "Earlier" and is out of the badge.
**Estimate:** build ~40–60 min · suite ~5 min

### BT-166 — Quick add: no "Skipped" box
**In short:** The "Skipped" tick box leaves the quick-add row.
**Batch:** A
**Why (owner, 2026-12-22):** "why is skipped here"; then "remove the skipped button from there".
**What:** Remove the "Skipped" box from the quick-add row only. The row keeps "Bank if it wins", "TV game" and "Special game". Skipping stays everywhere else BT-146 put it: the full form's box, "+ Skipped" on a ladder, "Skip" on a planned pick.
**Tests:** e2e: the quick-add row has no "Skipped" box; a skipped bet can still be made from the full form.
**Estimate:** build ~10 min · suite ~5 min

### BT-167 — "Woulda won" / "Woulda lost"
**In short:** Every "Would have won" and "Would have lost" on screen reads "Woulda won" and "Woulda lost".
**Batch:** A
**Why (owner, 2026-12-22):** "woulda won / woulda lost fuck the 'have'".
**What:** Change the words everywhere they are shown: bet rows and cards, skipped rows, ladder cards (the one the whiteboard draws too), the copied pictures, Analytics headings, menus, undo lines and tooltips. Stored values and test ids do not change.
**Tests:** a test that fails if "Would have won" or "Would have lost" is left in any text shown on screen; the existing cash-out and skipped tests pass with the new words.
**Estimate:** build ~10–15 min · suite ~5 min

### BT-168 — Fold a dutch or a rollover to its main line
**In short:** A small arrow on a dutch, a rollover or any bet with several lines folds it to its first line, and one box folds them all.
**Batch:** B
**Why (owner, 2026-12-22):** "i should be able to hide the splits on dutches and rollovers anything that has multiple legs like this so essentially instead of always showing 3+ lines i would just display the first main line".
**What:**
- Every row with lines under it (a dutch's splits, a rollover's bets, a combination's legs, a ladder's rungs) gets a small arrow at the left of its main line. A click folds it to the main line alone, another opens it. The main line keeps everything it shows today (name, tags, stake, odds, result, the "If … wins" line of a dutch).
- A "Hide legs" box next to "Descriptions" and "Show total swing" folds every such row on the page at once; with it ticked, a row's own arrow still opens that one row.
- Both are remembered after a reload. A folded row still settles from its main line and its right-click menu.
- The table's columns do not move when rows fold.
**Tests:** unit: which rows can fold. e2e: fold one dutch, reload, still folded; "Hide legs" folds all and one arrow opens one; W on a folded solo-level dutch's main line still settles; column positions equal before and after.
**Estimate:** build ~30–45 min · suite ~5 min

### BT-169 — Bets page: the empty right side becomes a day rail, and a clicked bet's detail
**In short:** The empty strip at the right of the bets table shows the day (at stake, to win, the games, today's planned picks), and a clicked bet's notes and links.
**Batch:** B
Blocked: waits for bettracker BT-164
**Why (owner, 2026-12-22):** "i need ideas for the dead space on the right side here"; "its very important to get that page right". He was shown three sketches (A day rail, B bet detail, C wider table) and said "im fine with ur suggestion": A, with B shown while a bet is clicked.
**What:**
- On a window wide enough to leave at least 320 px at the right of the table (his is about 1900 px wide, the table ends near 1420), a rail fills that space, from the tabs' line down, staying in view while the table scrolls. On a narrower window there is no rail and nothing else changes. The table itself keeps its width and columns.
- **Day rail** (what it shows by default), for the app's day (to 5 a.m.), on every tab:
  - "Tonight": At stake (units and money), If all win, and the day's result so far once something is settled. One line per kind of money in use, as the Bets widget's day result does.
  - "Games": every game of the day from the day's games row (BT-113), in start order: teams, start time, the live or final score when the app already has it, and the number of bets on it. A click on a game filters the table to it; a second click clears.
  - "Planned": today's planned picks only, each with "Place". The Planned tab keeps the full list.
  - The day's note, if there is one.
- **Bet detail**: one click on a bet's row (not on a link, a button or a text box) shows that bet in the rail instead: name, game and start time, to win, its Pre and Post notes at full size and editable there (saved on click-away), its labels and its links (box score, HJ, HR, calendar, game board). A click on the same row, on empty space or Esc goes back to the day rail.
- No new fetches: the rail reads what the page already loaded.
**Not in it:** changing the table's columns; a rail on Analytics.
**Tests:** unit: the day's sums per kind of money; bets per game. e2e at 1900 × 870: the rail sits right of the table with no horizontal scroll bar and the table's column positions are unchanged; a click on a row shows its notes, typing and clicking away saves; Esc returns to the day; at 1280 wide there is no rail.
**Estimate:** build ~60–90 min · suite ~5 min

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
