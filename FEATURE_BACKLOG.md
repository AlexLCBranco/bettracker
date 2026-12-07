# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1, BT-2, ... (never reused; BT is this repo's prefix, unique across the owner's repos).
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

### BT-78 — Soccer games read "Home x Away", NBA stays "Away @ Home"
**In short:** A soccer game shows as "Flamengo x Palmeiras" (home first) instead of "Flamengo @ Palmeiras"; basketball keeps "Celtics @ Warriors" (away first).
**Batch:** A

From the owner, 2026-12-07: the pattern differs by sport. NBA is "away team @ home team", soccer is
"home team x away team". Today every game is shown with " @ " whatever the sport (`displayGame`,
`src/lib/table.ts`, saved as "A vs B"), so a soccer game reads as if the first team were away.
- The separator shown follows the leg's sport: football/soccer (`isFootball`, `src/lib/boxScore.ts`) → " x ";
  everything else → " @ " as today. The order of the teams is never swapped: it stays as typed.
- `displayGame` needs the sport: pass it at every call site (Bets rows, dutch splits, Games involved, PP legs and
  parts, hover text, copy as cards if it uses it). A game with no sport keeps " @ ".
- Saving does not change ("A vs B" from "@", "v", "x"), so no data migration; autocomplete suggestions show the
  game with its sport's separator.
- Home/away logic that reads the order must follow the same rule: in football the first team is home (the Google
  match link already does this), in basketball the second is. Check the box score / game links (BT-42, BT-74) do
  not assume one order for both.
- No change to row height or alignment.
- Tests: unit tests for `displayGame` per sport (football, basketball, empty sport, typed with "@", "x", "vs");
  e2e: one soccer bet and one NBA bet added, each row shows its own separator.

## Held (needs the owner's "go"; never built from "build the backlog")

### BT-46 — Day header opens that day's gauntlet whiteboard page
**In short:** Click a day in the Bets table and the gauntlet whiteboard opens on that day's page, when there is one.

From the owner, 2026-11-24. Held because it needs a gauntlet feature that does not exist yet (checked in the
gauntlet repo on 2026-11-24):
- The whiteboard lives in the browser's IndexedDB under gauntlet's own address (`gauntlet-home.vercel.app`), so
  bettracker, on another address, cannot read it: it cannot know whether a day has a page.
- A gauntlet page has no date: the "Today" stamp (GT-3) drops a plain text like "24/11", no year, nothing a program
  can rely on. And no address opens a given page.

Owner's stopgap (2026-11-24), until a better system: he names each daily gauntlet page with its day by hand
(renaming a page already exists there). So gauntlet only needs an address like `/?date=YYYY-MM-DD` that jumps to
the page whose name is that day, or says "No board for dd/mm" when there is none. That is gauntlet GT-23
(written 2026-11-24).
Blocked: waits for gauntlet GT-23

When gauntlet has it, this item is small:
- Each day header in the Bets table (`formatDayHeader`, `src/lib/dates.ts`) gets a small whiteboard mark that opens
  `https://gauntlet-home.vercel.app/?date=<that day>` in a new tab. The day is the header's own date (game date).
- The mark shows on every day: bettracker cannot tell which days have a page, gauntlet answers that after the
  click. No change to row height or alignment.
- Tests: unit test for the address built from a date; e2e that the header's mark has the right href.
