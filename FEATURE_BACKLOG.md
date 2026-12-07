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

### BT-79 — "Place this bet" on the Odds box
**In short:** When you type odds in the small "Odds (O)" box in the top bar, a "Place this bet" button shows next to the answer; it opens "New bet" with those odds already filled in.

From the owner, 2026-12-07 (in a backlogkit session, with screenshots of the "Odds (O)" box and of What if's "Place
this leg" button): "add insert a place this bet option just like the place this leg option on the what if section
maybe the design should be a little different idk".
- Where: the top bar's Odds box (BT-77, `src/components/OddsBox.tsx`, shown on every page by `Shell.tsx`). Its
  readout under the box gets a "Place this bet" button when the text can be read (`oddsReadout(...).ok`). Nothing
  shows while the box is empty or says it cannot read the odds.
- What it does: the same idea as "Place this leg" (`WhatIfPanel`, `src/components/WhatIf.tsx`, which opens
  "+ Add leg" with the odd filled in): it opens the "New bet" form (`BetFormModal`, the one N opens) with the odds
  filled in as decimal odds. Several odds typed with ";" give their product (the number the readout shows after
  "="). Nothing is saved until the owner saves the form. After the form opens, the Odds box is cleared.
- Enter in the Odds box does the same as the button (as Enter does in What if). Esc keeps clearing the box.
- It works from every page: on a page that is not Bets, it goes to Bets and opens the form there.
- Look: the owner is not sure it should look the same as "Place this leg" ("maybe ... a little different idk"). Start
  from that button's look (small, sky-blue text, no border) inside the readout, so the top bar keeps its height, and
  say in the report what was chosen so he can ask for a change.
- The box's hover text and the "?" shortcut list on the Bets page say what Enter now does.
- Tests: unit test for the odds handed to the form (one odd, American odds, several with ";", unreadable → no
  button); e2e: type "-210" in the box, press the button, the New bet form is open with odds 1.48 and nothing is
  saved; the same with Enter; the same from another page.

**Estimate:** build ~15–25 min · suite ~5 min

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
