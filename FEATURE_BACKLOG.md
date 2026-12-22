# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1 and up: a new item takes the highest BT number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

## Ready

### BT-160 — Every bet row shows LIVE or PRE: checked, with a test
**In short:** Find out why a bet sometimes has no LIVE / PRE tag, fix it if it still happens, and add a test so it cannot come back.
**Batch:** A
Owner, 2026-12-22: "sometimes the live/pregame label doesnt appear this is an earlier version of the website maybe the problem went away just check it". His picture is a solo NBA row ("Jalen Green 4 4Q pts", Suns @ Jazz) that does show LIVE.
- Read by Claude chat in the code on 2026-12-22 (v at commit 6dd5bc8), not on the live site: `BetTable.tsx` draws the tag on every bet line, except a bet inside a dutch or a shot whose tag is the same as its group's (left out on purpose). Nothing else was found that hides it. Not checked: the cards (`src/betkit`), the Today tab's "Finishing today" rows, planned and skipped bets, rollover rows on one line (BT-148).
- Do: open every tab on a copy of the owner's data and list every bet row with no tag. If a kind of row has none by mistake, fix it. If every row has it (or its group does), change nothing and say so in the report.
- Tests: unit or e2e: every solo bet row on Today, All, Open and Settled has a LIVE or PRE tag; a dutch or shot shows it at least once.

### BT-161 — "Even" when a cash-out is exactly the stake, "Even-ish" when it is only close
**In short:** A cash-out for exactly the stake reads "Even cash-out"; within 20% but not exact stays "Even-ish cash-out".
**Batch:** A
Owner, 2026-12-22: "if its exactlu even its even but if its kinda even its evenish". His picture: a 1u bet cashed out for 1u (53.19% of the full payout) reads "Even-ish cash-out".
- `cashoutWord` (`src/lib/cashout.ts`, BT-125): amount equal to the stake (to the cent) = "Even cash-out"; within 20% either way and not equal = "Even-ish cash-out"; else "Cash-out". Everywhere the word is written follows: the table, the cards, the copied pictures, Analytics, the gauntlet rows (BT-144).
- Counting stays as BT-125 has it (an exact even is still inside the even-ish group in Analytics unless that reads wrong there: say which in the report).
- Tests: unit: stake 1000, cash-out 1000 = "Even cash-out"; 1000.01 and 800 = "Even-ish cash-out"; 799.99 = "Cash-out".

### BT-162 — Open tab: inside a day, the bet made last is on top
**In short:** On the Open tab, a new bet lands above the older bets of the same day instead of under them.
**Batch:** A
Owner, 2026-12-22: "the open tab should start with the latest bets made", then: "lets say i have 2 bets on monday and 9 bets on sunday and its sunday: as the day progresses i want to focus on the newer bets that i make so they appear above the older ones".
- Open tab (`tabDays` / `openParts` / `queueRows`, `src/lib/view.ts`): inside each day, in "Ready to settle" and in "Later", rows are ordered by when they were added, newest on top (`addedAt`, as the Today tab does; a dutch or rollover goes by its newest part).
- The order of the days and the two groups do not change.
- The selection and the arrows keep walking the rows in the order drawn.
- Tests: unit on `tabDays`: three bets of one day added at 10:00, 14:00 and 18:00 come 18:00, 14:00, 10:00; the days' order is as before.

### BT-163 — Back and forward arrows
**In short:** Two small arrows, ← and →, take you to the page you were on before and forward again, as in calendarkit.
**Batch:** B
Owner, 2026-12-22: "i need this feature on bettracker", with a picture of calendarkit's ← → pair (calendarkit: `src/App.tsx`).
- The pair sits in the top bar (`Shell.tsx`), same size and look as calendarkit's; an arrow with nowhere to go is greyed.
- It walks everything a click can change: page (Bets, Analytics, Ladders, ...), tab, an opened day, an opened bet or ladder, filters. Each of those must be in the address (or the app's own history) so Back returns to exactly that view; the browser's own back button does the same thing.
- It never undoes data (that is Undo's job) and never leaves the app.
- Tests: e2e: Bets › Open › Analytics › a day; ← three times returns each view in turn, → goes forward again; the arrows grey at both ends.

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
