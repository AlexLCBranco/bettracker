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

### BT-113 — The ramble feed lists every NBA game of the day
**In short:** SelfChat can ask bettracker for all of a day's NBA games, not only the ones with a bet, so every game can be rambled about.
**Batch:** K
From the owner, 2026-12-15 (screenshot of the game chips in SelfChat's Bets chat: Pelicans @ Lakers, Warriors @ Grizzlies, Knicks @ Rockets, Nets @ Pistons, 76ers @ Magic, Raptors @ Hornets, Hawks @ Suns): "there were more games this day s maybe pull these from the gauntlet maybe or calendarkit idk".
Today `/bets/api/ramble?date=` (BT-105) returns the games that have a bet. SelfChat's side is selfchat SC-43, which waits for this.
- The answer for a day also carries every NBA game of that day (the app's day, ends 05:00), each marked as having a bet or not, written the way bettracker writes games ("Raptors @ Hornets") so a game with a bet and the same game from the schedule are one entry, never two.
- Source: the schedule CalendarKit already publishes on the same site (gauntlet-home.vercel.app/calendar), read on the server and cached for the day; no new paid service, no extra request per page view of the Bets page. If that file cannot be read from here for free, stop and report.
- Schedule unreachable: the answer is what it is today (games with a bet) and says the schedule was missing; never an error.
- Football and other sports: unchanged, games with a bet only.
**Tests:** unit: merge of schedule games and bet games (same game typed "Hornets vs Raptors" is one entry); a day with no bets returns the full slate; schedule fetch failing returns the bet games; the 05:00 day line. e2e against a stubbed schedule.

## Held (needs the owner's "go"; never built from "build the backlog")
