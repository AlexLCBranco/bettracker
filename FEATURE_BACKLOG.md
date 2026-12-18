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

### BT-121 — A cash-out that only gives the stake back says "Even cash-out"
**In short:** When a cash-out returns exactly what was staked (no win, no loss), the bet says "Even cash-out" instead of "Cash-out".
**Batch:** D

From the owner, 2026-12-18 (screenshot of a result reading "Cash-out H$ 1.000,00 (60.24%)" on a bet whose stake was H$ 1.000,00): "even cash out like this should be displayed as even cash out or something among those lines".

What to build: wherever a cashed-out bet's result is written with the word "Cash-out" (the result pill, the row, the card, copied cards, the calendar's day drawer; `src/lib/cashout.ts` builds "Cash-out · R$ 140,00 (70%)"), a bet whose net is exactly 0,00 reads "Even cash-out" with the same amount and percentage after it, in the neutral colour (not green, not red). One cent off is a normal cash-out. Filters, Analytics and the Cash-outs tab still count it as a cash-out; nothing stored changes.

Tests (automatic): stake 1000, returned 1000 → "Even cash-out · H$ 1.000,00 (…%)" in the pill, row, card and copied card, neutral colour; returned 1000,01 or 999,99 → "Cash-out"; the Cash-outs tab's count is unchanged.
**Estimate:** build ~10–15 min · suite ~5 min

### BT-122 — Betting tool: "Copy picture" of the dutch on screen
**In short:** The Betting tool (Dutch and Target odds) gets a "Copy picture" button that puts what is on screen, the selections and the results, on the clipboard as one picture, so no screenshot is needed.
**Batch:** E

From the owner, 2026-12-18 (screenshot of the Betting tool, Dutch tab: selections with odds on the left; "Every selection returns", "Profit if 1 wins", "Combined odds", the stake table and "If this many win" on the right): "copy button on these screens cause i be screenshotting these hypothetically hypothetical dutches".

What to build (`src/app/(app)/betting-tool/page.tsx`): a "Copy picture" button beside "Clear all", in both Dutch and Target odds. It copies one PNG made with the existing `copyAsImage` (BT-75): the filled-in selections (name, odds as typed and in decimal, legs and shared legs if any) and the whole results side, on the app's dark background, without empty selection rows, buttons or dropdown arrows. Nothing is logged or saved. After the click: "Copied. Paste it anywhere." Greyed, with the reason on hover, while there is nothing to show (no selection with odds). Where the browser cannot copy pictures, the same fallback as BT-75.

Tests (automatic): with two selections the button writes one PNG to the clipboard (stand-in clipboard) and the picture's source holds both selections, the three top numbers, the stake table and "If this many win", and no empty row or button; greyed with nothing filled in; works in Target odds; no bet is created.
**Estimate:** build ~20–30 min · suite ~5 min

### BT-123 — "Copy card" right after a bet is logged
**In short:** Right after you log a bet, the "saved" message has a "Copy card" button that puts that bet's card on the clipboard as a picture.
**Batch:** E

From the owner, 2026-12-18: "copy button when a bet is made for the card version of the logged bet on bettracker".

What to build: after a bet is saved from New bet, quick add, Log dutch or the Betting tool's "Log as bets", the notice that confirms it reads "Bet saved." (or "N bets saved.") with a "Copy card" button, on screen for about 8 seconds. One click copies the same card "Copy cards" (BT-75, `CardsCopy.tsx`) makes for that bet; several bets saved together (a dutch) give one picture with all their cards. Then "Copied. Paste it anywhere." Editing a bet does not show it. Same fallback as BT-75 where pictures cannot be copied.

Tests (automatic): saving one bet shows the notice with the button, a click writes one PNG whose source is that bet's card; a 2-selection dutch gives one picture with 2 cards; the notice leaves after its time; Edit bet shows none.
**Estimate:** build ~15–25 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
