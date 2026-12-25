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

### BT-218 — Biggest swings counts a team's result too
**In short:** A night where your bets hung on a team winning, like the Blazers losing to the Nets, shows in Biggest swings next to the players' nights.
**Batch:** M
**Why (owner, 2026-12-24, on Biggest swings):** "how is the portland loss to the nets not here on the biggest swings it killed the 2 no brainers and ladder".
**Read in the code (Claude chat):** by design, not a bug: `src/lib/bigSwings.ts` (BT-208) reads only a player's number. `readLeg` returns null "for a team, a result, or no line": a moneyline has no line (`partLine`), and a team is turned away (`teamOf`, `sides`). So "Nuggets ML + Blazers ML" on rung 2 of the ladder and the no brainers on the Blazers never reach the list. The section's own text says "one player's number".
**What:**
1. A leg on a team's result counts: moneyline in its spellings (`isMoneyline`), and a team's spread or team total when the leg has a line. The night is the team's ("Blazers · Blazers @ Nets · 21 Dec"), its pick reads "to win" (or "−4.5", "over 112.5 pts").
2. Same money rule as a player's night, nothing new: the bets are flipped one by one with `ownProfit`, a combination moves only when its other legs won, a rollover or ladder counts at the rung the pick was on, a cash-out is out, lost and won picks are never netted.
3. Both teams of one game are two nights, as two players are. A draw-able sport: a moneyline that lost to a draw flips to won like any other loss.
4. The section's text changes to say it: "The most money that hung on one player's number or one team's result in a game: …".
5. A team's night opens like a player's (its bets by kind); its name links to the team's page in Players & teams.

**Tests:** unit: a lost "Blazers ML" in a two-leg combination whose other leg won, on rung 2 of a ladder, plus two solo no brainers on the Blazers the same night: one night "Blazers" whose cost is the three added, the ladder counted at rung 2; a won ML; a spread with a line; a combination whose other leg lost gives no swing. e2e: the Blazers' night is in the list and opens.
**Estimate:** build ~60 min · suite ~5 min

### BT-219 — Ladders and Bets: the right panel stays put, with one scroll bar
**In short:** The panel at the right of the Ladders page and of the Bets page stays on screen while the list scrolls, and the second scroll bar beside the page's own is gone.
**Batch:** N
**Why (owner, 2026-12-24, on the Ladders page):** "im not feeling this double bar handle on this page and on the normal bet log page i think that right side menu should be stuck on screen what do u think". In his picture the ladder panel's own scroll bar stands right beside the page's, and the panel's chart is cut at the top.
**Read in the code (Claude chat, not seen on the live site: it is behind the password):** both panels already say `sticky top-16 … overflow-y-auto` with a measured height (`LadderRail` in `LadderLog.tsx`, BT-213; `DayRail.tsx`). So on paper the Bets panel is already stuck. If it does not stay on his screen, that is a bug to find first (an ancestor that scrolls or clips breaks `sticky`), not a new feature. The second bar is the panel's own `overflow-y-auto` next to the page's.
**What:**
1. On both pages the panel stays in view from the first pixel scrolled to the last row of the list, its top under the header, its bottom at the window's bottom. Find out why it does not on the Bets page today and say what it was in the report.
2. One visible scroll bar: the page's. A panel taller than the window scrolls with the wheel over it, with a thin bar (4 px, dark) drawn only while the pointer is on the panel; nothing is drawn when it fits.
3. The panel never opens scrolled part-way: it starts at its top when the page opens and when another ladder or bet is picked.
4. Nothing else moves: the panel's width, its cards, the list's columns.

Claude chat's answer to "what do u think", given in chat: yes to both; the two bars are one design slip, not two.
**Tests:** e2e at 1900 x 870 on a Ladders page and a Bets page long enough to scroll: scroll the page to the bottom, the panel's top has not moved; the panel shows no scroll bar away from the pointer; pick another ladder, the panel is at its top.
**Estimate:** build ~30 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
