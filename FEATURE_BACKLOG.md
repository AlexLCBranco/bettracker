# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1, BT-2, ... (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

## Ready

### BT-69 — Analytics: Calendar tab (net per day in a month grid)
**In short:** A new Calendar tab on Analytics shows one month as a grid, each day green or red with what was made or lost.
**Batch:** A

From the owner, 2026-12-05: he saw screenshots of a desktop tracker with "the amount made or lost in a little
calendar view" and wants that in Analytics, "in a smooth way". Everything below the first bullet is the session's
proposal, not confirmed line by line by the owner: he judges it live.

- New tab `calendar` in `TABS` (`src/app/(app)/analytics/page.tsx`), after Overview, kept in the address like the
  others (`/analytics?tab=calendar`).
- One month at a time, weeks Monday to Sunday (same weeks as the Bets table's weekly subtotals, BT-58). Seven equal
  columns plus a narrower "Week" column on the right with that week's net. Fixed cell size: the grid never jumps
  when numbers change.
- A day belongs to the same day the Bets table puts it under (game day, the 05:00 day end of BT-43, local
  "YYYY-MM-DD" strings from `src/lib/dates.ts`, never `Date` maths in UTC).
- Each day cell: day number small in a corner; the day's net as the main figure (green above 0, red below 0, plain at
  exactly 0); under it the W-L record, small, counted with the dutch rule (a dutch is one bet). The fill gets
  stronger with the size of the win or loss relative to the biggest day in the shown month (4 steps is enough).
  A day with only pending bets shows a grey dot and no figure; a settled day that also has pending bets shows the
  dot beside the figure. Days with no bets are empty. Today has an outline.
- Header: `‹ December 2026 ›` with the month's net, W-L record and count of green / red days beside it. `←` / `→`
  change month when no input has focus; a "This month" button appears when another month is shown. The month is in
  the address (`&month=2026-12`) so a reload keeps it.
- The Calendar tab has its own month navigation, so the Today / 7d / 30d / Month / All switch is hidden on this tab
  only (it would fight the month arrows). The Real / Hypothetical / Both switch and the `$ | u` switch apply as
  everywhere else; PP batches stay out (CLAUDE.md rule); bonus money follows `src/lib/money.ts`.
- Click a day: opens the Bets page filtered to that day with a chip saying so, the same way a breakdown row does
  (BT-66). Click a Week cell: the Bets page filtered to that week. Hover a day: a small tip with wagered, net, ROI
  and bets.
- Net per day comes from one pure function in `src/lib/` (e.g. `calendarMonth(bets, month, today)`) built on the
  existing profit and dutch helpers, so the figures cannot drift from the Bets table's day headers.
- Tests: unit tests for the month function (a month starting mid-week, a bet at 03:00 counted on the day before, a
  dutch counted as one bet with money bet by bet, pending-only day, bonus loss, empty month → no NaN), run in the 3
  time zones like the other date tests; e2e: throwaway bets on two days show the right net and colour, clicking a day
  lands on the Bets page with only that day's bets, month arrows and the address stay in step.

### BT-71 — Analytics: "Needs" column (break-even win rate) in the breakdowns
**In short:** Each breakdown row shows the win rate it needs to break even next to the win rate it has.
**Batch:** A

From the session, 2026-12-05, owner: "ok". Why: net and ROI on a few dozen bets are mostly luck; "I win 49% where
the odds need 53%" is readable at once, most of all on the Odds breakdown with the shot bands (BT-61).

- New column "Needs" right after Win rate on every Overview breakdown: the average of 1 / odds over the same bets
  the row's win rate counts (won + lost only; a dutch is one bet at its combined odds, as in the Dutches tab), as a
  percentage. Example: odds 1.90 → needs 52.6%.
- The Win rate cell is green when above Needs, red when below, with the gap on hover ("3.4 points under").
  Small-sample rows (BT-65) stay faded with no colour. No settled bets → "-".
- Sortable like the other columns; table alignment unchanged (owner rule: alignment always holds).
- Tests: unit (single bet, mixed odds, a dutch, voids and cash-outs left out, empty row → "-"); e2e that the column
  shows and colours a known set of throwaway bets.

### BT-72 — Analytics: drawdown on the profit chart
**In short:** The profit chart on Analytics also shows the worst drop from a peak and how far below the peak things are now.
**Batch:** A

From the session, 2026-12-05, owner: "ok". The cumulative profit chart already exists (`ProfitChart`,
`cumulativeProfit` in `src/lib/stats`): this only adds the drawdown reading to it.

- A pure function beside `cumulativeProfit`: max drawdown (amount, from which day to which day) and current
  drawdown (amount under the last peak, 0 at a new high).
- On the chart: the max-drawdown stretch shaded faintly, and one line under the chart, e.g.
  "Worst drop: −R$ 840,00 (12/11 → 19/11) · Now: R$ 120,00 under the peak" or "Now: at a new high".
  Follows the period switch and the money scope like the chart does; units when `$ | u` is on u.
- Tests: unit (always rising → no drawdown, one dip, two dips picks the deeper, ends in a dip, empty); e2e that the
  line shows for throwaway bets.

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

### BT-70 — Automatic nightly backup of the database
**In short:** Every night the whole database is copied by itself to a private place, and a test proves a copy can be restored.
**Batch:** B

From the session, 2026-12-05, owner: "great idea". Why: all data is one free Turso database, the only copy
besides a manual export (BT-3), and a bug already damaged data once (the unit rescale, v0.88–v0.90).
Checked 2026-12-05: this repo is **public**, so a backup must never be committed here or uploaded as an artifact of
this repo. CI has no Turso secrets today (only `E2E_PASSWORD`).

- `scripts/backup.ts` (in this repo, so it is tested): reads every table that exists (ask the database for its table
  list, do not hard-code: today `bets`, `legs`, `meta`, `money_entries`, `pp_batches`, `pp_legs`, `pp_tickets`,
  `game_links`) through `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` and writes one `backup.json` (schema + rows, rows in
  a stable order so an unchanged database gives an identical file). Read-only: it never writes to the database.
- `scripts/restore.ts`: loads a `backup.json` into an EMPTY database only (refuses when any table has rows, no
  force flag).
- Where the copies live: a new **private** repo `bettracker-backups`, holding one small workflow that runs nightly
  (and on demand), checks out this public repo, runs `scripts/backup.ts`, and commits `backup.json` to itself when
  it changed. Git history is the archive: every past night can be brought back. Give the owner the workflow file
  ready to paste.
- GitHub switches scheduled workflows off after about 60 days without repo activity (verify the current rule): the
  workflow also commits a `last-run.txt` once a week so it never goes quiet, and the workflow failing sends
  GitHub's normal failure e-mail.
- Tests (all automatic, local, no Vercel requests): fill a throwaway SQLite database with every kind of row (solo,
  combo with legs, dutch, ladder, cash-out, bonus and hypothetical money, a PP batch) → backup → restore into a
  fresh database → backup again → the two files are identical; restore refuses a non-empty database; a table added
  later is picked up without touching the script.
- Manual, because only the owner can do it (one step at a time, say why): create the private repo, add the two
  Turso secrets to it, paste the workflow. Then trigger it once and check the first commit appears.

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
