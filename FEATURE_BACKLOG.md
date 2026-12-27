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

### BT-247 — Results come in by themselves: the player's number from the box score
**In short:** A player bet fills in what the player really had ("34 pts") after the game, and settles like BT-246.
**Batch:** F
**Why (owner, 2026-12-26, in Claude chat):** "could it show the final score or final lines of players automatically"; "by lines i mean the final score like 24 points in the box score not betting lines of course".
**What:**
1. After BT-246. For a player bet or leg on an NBA game (pts, ass, reb and the other stats the form knows), once the game is final: "What happened" gets the player's number from the box score ("34 pts"), the row's "needed 30 · had 34" reading follows, and BT-246's settling and "Results are in" notice cover it.
2. Source: a free box score. gauntlet's Stats card reads ESPN's public data without a key; bettracker reads no box score today, it only links to them. Use the same source, from the server, cached per finished game.
3. Bets on a part of the game ("2h", "4q", "had 26 coming in"): fill them only if the source gives the player's numbers per quarter. Not checked whether it does: check first, and if it does not, leave those bets to him and say so in the report (no guess from the full-game number).
4. A player the site cannot match to the box score by name (BT-209's joined names help) is left alone and listed in the notice as "could not read".
5. One result typed for a pick still fills every bet on that pick (his rule of 2026-12-25).
**Tests:** unit from a saved box score: full-game pts / ass / reb; an unmatched name; a part-of-game bet with and without per-quarter numbers. e2e: the notice after a saved final.
**Estimate:** build ~90 min · suite ~5 min

### BT-248 — The climb: winning picks in green, losing picks in red
**In short:** On a ladder's climb, the name of a pick that won is green and one that lost is red, each part of a rung by itself.
**Batch:** G
**Why (owner, 2026-12-26, in Claude chat, with a picture of the climb):** "MAKE IT GREEN TEXT FOR THE WINNING SPLITS AND RED FOR THE LOSING SPLITS BUT LETS SAY ON THAT LAST ONE IF GRIZZLIES ML ENDS UP WINNING THAT TEXT WILL BE GREEN WITH THE BLAZERS ML TEXT BEING RED".
**What:**
1. In the climb (`src/components/LadderClimb.tsx`, names from `stepNames`, BT-230) every pick's name takes the colour of its own result: won green, lost red, still to play as now, void or cash-out as now.
2. A rung with more than one part (a dutch's splits, a combination's legs, "Blazers ML + Grizzlies ML") colours each part alone: Grizzlies ML won is green while Blazers ML lost is red, in the same step.
3. The game line under a name keeps its grey. The step's own colours (the red drop of a dead ladder, "Lost") do not change.
4. Results are read from the rung's own splits and legs (`chainSummary().rungs`), never worked out again.
**Tests:** unit: the tone of each part for a plain rung, a dutch rung with one side won, a combination with one leg lost, a pending rung. e2e: a dead ladder's last step shows one green and one red name.
**Estimate:** build ~40 min · suite ~3 min

### BT-249 — The climb says what started the ladder, and it can be clicked
**In short:** The climb has a line at its start that says what set the ladder off ("Double dutch win: …") and a click opens that bet.
**Batch:** G
**Why (owner, 2026-12-26, in Claude chat, about the climb):** "HERE SAY WHAT THE TRIGGER WAS LIKE DOUBLE DUTCH WIN TRIGGER AND CLICKABLE TO WHAT THAT WAS".
**What:**
1. At the foot of the climb's first step (or as one line under its title when there is no room, the rule `fitNames` already has) show what started the ladder, from `startedFrom` (`src/lib/ladderFrom.ts`, BT-170), the one place for it: never a second rule.
2. Words say the kind of start first: "Double dutch win: <dutch name>", "Won bet: <bet>", "Won PP: <PP>", "Won rollover: <name>", "Picked bets: <names>", "Any amount" (no link).
3. A click opens that bet, dutch, rollover or PP where `startedFrom`'s link already goes. No record or a deleted bet: no line, never a guess.
4. Both on the Ladders page and wherever else the climb is drawn.
**Tests:** unit: the words for each kind of start, and none when the bet is gone. e2e: a ladder from a double dutch win shows the line and the click opens the dutch.
**Estimate:** build ~40 min · suite ~3 min

### BT-250 — New ladder "From a win": a tick to put in only the winnings
**In short:** When a ladder starts from a won bet, a tick box lets it start with just what the bet won, and the stake stays out.
**Batch:** G
**Why (owner, 2026-12-26, in Claude chat, with a picture of the New ladder window):** "i should get the option of starting a ladder with just the winning of a bet as like a checkable box somehwere in here".
**What:**
1. In "New ladder" → "From a win" (`src/components/NewLadder.tsx`), under "Starts with": a tick box "Only the winnings (H$ 1.020,00)", off by default. On: "Starts with" becomes the bet's profit (2.020 paid on 1.000 → 1.020) and the line under reads "Only what this bet won goes on rung 2. Its H$ 1.000,00 stake stays yours."
2. With the tick on, the won bet does NOT become rung 1: it stays a plain won bet in every count, and the ladder only links to it (source `bet-win`, as a won rollover does today), waiting for its first bet with the winnings as its money.
3. The money rule must not count anything twice: the winnings move to the ladder the way a double dutch's extra win does (`src/lib/ladderMoney.ts`, BT-138). Build it on that rule; if it cannot hold this case without a new rule, stop and say so in the report instead of inventing one.
4. A typed "Starts with" still wins over both, as today. Bonus-money wins: the winnings are already all that rides (`ridesOn`), so the tick is hidden there.
**Tests:** unit: the amounts with the tick on and off, the bet's own counts unchanged with it on, no total moves twice. e2e: start a ladder with the tick on; the bet stays a plain won row and the ladder waits with the winnings.
**Estimate:** build ~75 min · suite ~4 min

### BT-251 — Ladders are out of the normal record: they have their own
**In short:** No ladder counts as a win or a loss in the normal record any more: a day says "1 ladder death" (or "1 ladder won") under its record, and ladders are counted only in the ladder record.
**Batch:** G
**Why (owner, 2026-12-26, in Claude chat, with a picture of a calendar day reading "-2u · 0W-3L · 2 banked"):** "if its a ladder death just say ladder death under that line it shouldnt count as a win or a loss"; asked about Analytics' win rate: "no ladders are their own thing"; "not in the normal record just on a separate ladder record".
**Seen on a local run (v0.299.0, 2026-12-26):** a won bet (1W, +1.020) made rung 1 of a ladder whose rung 2 lost turned the whole record into 0W / 1L, -1.000, on the Bets header, the day band, Analytics' Overview and the calendar.
**What:**
1. The normal record is W, L, win rate and the bet count, wherever they are shown outside the Ladders page: the Bets page header and day bands, the week line, the calendar's day box and day panel, Analytics' Overview and every breakdown. No ladder is in it, whatever its end: dead, won, cashed or still alive. (Analytics' Type breakdown keeps its Ladder row, marked "own record", so the page still adds up; it is in no total row.)
2. Beside each record that had a ladder, a quiet line says so: "1 ladder death", "1 ladder won", "1 ladder cashed", on the day the ladder ended, the death in the dead ladder's red. A click opens that ladder on the Ladders page.
3. The ladder record is the Ladders page's own (`src/lib/ladderLog.ts`), unchanged: there a dead ladder is a lost ladder. The Bets header's and Analytics' ladder box gets that record under its money ("Ladders: 3 won · 5 dead · 1 cashed").
4. A plain bet that a ladder was started from (BT's "From a win": the won bet made rung 1) was a normal bet when he won it: it stays ONE WIN in the normal record, on its own day, whatever the ladder does later. Only its record: see step 5 for the money. (Chosen in chat, not confirmed by the owner.)
5. Money does not change in this item: every net, ROI and wagered figure is what it is today, ladders included (BT-138's rule, `src/lib/ladderMoney.ts`, is not touched). Whether the ladders' money also leaves the main net was not decided.
6. One place for the rule (a function beside `countBets` that says whether a row is in the normal record), read by every count above: never a second rule per page.
**Tests:** unit: a day with two lost bets and one dead ladder reads 0W-2L plus "1 ladder death", net unchanged; a won ladder adds no W; a ladder from a won bet that died: the day reads 1W-0L plus "1 ladder death"; Analytics' overview win rate has no ladder; the Ladders page record is the same before and after. e2e: the calendar box, the Bets header and the day band show the line.
**Estimate:** build ~90 min · suite ~5 min

### BT-252 — A bet logged twice shows as two lines, not one "×2" line
**In short:** A no brainer logged twice is two rows in the Bets table again, one under the other, instead of one row marked ×2.
**Batch:** H
**Why (owner, 2026-12-26, in Claude chat, with a picture of a "×2" row):** "I WANT IT TO SHOW LIKE 2 BETS STILL LIKE 2 LINES OF BETS NOT 1 LINE SAYING 2X".
**What:**
1. The Bets table (every tab) and the Ladders page stop drawing twins as one row: `mergeTwins` (`src/lib/twice.ts`, BT-212) is no longer used for the table's rows. The two bets are two full rows, next to each other, each with its own stake, result and buttons.
2. They stay tied (`pair`): an edit on one is still written on both (`mirrorPatch`), and an action that could split them still asks through `useTwice`. Each row keeps a small "×2" chip so it is clear they are a pair; the chip's hover says "Logged twice: a change here is made on both".
3. Stake and profit cells show each bet's own amount, never "1u ×2".
4. Not changed: the whiteboard's and Copy cards' card (still one card with `times`), and split-shot halves (BT-149). (Chosen in chat, not confirmed: he showed the table only.)
**Tests:** unit: a day with a pair gives two rows. e2e: log a no brainer twice → two rows; mark one Won → both read Won.
**Estimate:** build ~50 min · suite ~4 min

### BT-253 — "By game" order: each game gets a small heading
**In short:** With a day sorted "By game", a small line with the game's name sits over that game's bets.
**Batch:** H
**Why (owner, 2026-12-26, in Claude chat, with a picture of the order menu):** "order could be by game and the game gets a mini header".
**What:**
1. With the day order on "By game" (`src/lib/dayOrder.ts`, BT-203), each game's block starts with a thin heading row: the game as the rows write it ("Blazers @ Wizards"), its start time and LIVE / final when known, and the number of bets under it. Lower and quieter than the day band; it does not stick.
2. Bets on more than one game (a combination, a rollover or ladder across games) go under a last heading "More than one game". Bets with no game: "No game".
3. Drawing only: counts, totals, the arrow keys and Copy cards skip the heading rows. Every other order has no headings.
4. The table's layer and width rules hold (BT-150, BT-151): the heading is one fixed height and is never cut.
**Tests:** unit: the blocks and headings for a day with two games, a two-game combination and a bet with no game. e2e: pick "By game" → headings appear; pick "As added" → none.
**Estimate:** build ~50 min · suite ~3 min

### BT-254 — A bet on a later part of the game can never be Pregame
**In short:** A "More", 2nd-half or later-quarter bet is always Live: the form will not save it as Pregame.
**Batch:** H
**Why (owner, 2026-12-26, in Claude chat):** "if its a more bet or a quarter bet or a 2h bet than it cant be a pregame bet man".
**What:**
1. Parts that only exist once the game is going: More, 2Q, 3Q, 4Q, 2H, OT. Picking one of them in the bet form, the dutch form or a leg row sets the bet to Live and greys out "Pregame" with the hover "A bet on this part of the game is placed during the game".
2. Full game, 1Q and 1H stay free to be either (a 1st-quarter or 1st-half bet can be placed before tip-off). (Owner, 2026-12-26: "yeah i meant quarters after the first one whenever i bet stuff live during the first quarter i will obviously use the more option". His picture of the bug: a row tagged "PRE" beside "More · 3ish left 3Q".)
3. Bets already saved as Pregame with one of those parts: listed once in "Fix old bets" (`src/components/FixOldBets.tsx`) with one button "Make these Live"; never changed silently.
4. The rule lives in one place beside `src/lib/situation.ts` and every way to make a bet reads it (quick add, copy from a bet, a ladder's rung, the whiteboard's picks).
**Tests:** unit: the rule for every part; a combination with one "More" leg is Live. e2e: pick 4Q → Pregame is off and the row says LIVE.
**Estimate:** build ~45 min · suite ~3 min

### BT-255 — Sport, Book and Market boxes open their list on a click
**In short:** Clicking the Sport or Book box opens its whole list at once, and the Market box opens your most used markets for that sport, without deleting what is typed.
**Batch:** H
**Why (owner, 2026-12-26, in Claude chat, with a picture of the Sport box holding "NBA"):** "this button should give me the autocomplete at any click here cause there aint that many sport options i shouldnt have to delete every letter". Asked whether it makes sense for other boxes, he took the suggestion ("ur suggestions fine"): Book the same as Sport, Market with its most used ones.
**What:**
1. Sport and Book: a click or focus on the box (bet form, dutch form, PP leg form, and the Book box wherever it is an `Autocomplete`) opens the full list he has used, whatever the box holds; the one in the box is marked. Typing narrows it as today.
2. Market: a click or focus opens his 8 most used markets for the sport picked in the form (the list `suggestFor('market', …)` already narrows by sport, BT-98), most used first, the current one marked. Typing narrows the FULL list as today, not only those 8. No sport picked: the 8 most used over all.
3. One click on an entry replaces the box's text. Esc closes the list and keeps the text.
4. Done as switches on `Autocomplete` ("show all on open", "show top N on open"), so other boxes can use them later. No other box changes in this item: Game, Selection and Bet text stay as they are, and Part of game is already buttons.
**Tests:** e2e: the Sport box holds "NBA", click it → every sport is listed; click "Football" → the box says Football. Same for Book. Market: with NBA picked and 10 markets used, a click lists the 8 most used in order; typing a letter of the 9th finds it.
**Estimate:** build ~40 min · suite ~3 min

### BT-256 — Pregame moneyline: an early lead wins the bet (NBA 20+ points, football 2 goals)
**In short:** A pregame moneyline whose team led by 20+ points (NBA) or by 2 goals (football) at any point is settled Won and says why, even when the team did not win.
**Batch:** I
**Why (owner, 2026-12-26, in Claude chat):** "pregame ml bets always have the 20+ points thing so if a team loses a game but they got a 20+ point lead at any point then the pregame bet hits DOESNT WORK FOR LIVE MLS"; "soccer has a rule for pregame mls too with where a 2 goal difference wins the bet early".
**What:**
1. The rule, one place in the code, a line per sport:
   - NBA: a PREGAME moneyline (solo, leg or dutch split) wins when its team wins, or when its team led by 20 points or more at any point.
   - Football: a PREGAME moneyline (the team to win) wins when its team wins, or when its team led by 2 goals or more at any point, whatever the final score (a draw or a loss after being 2-0 up is still a win).
   - A LIVE moneyline never gets either. Spreads, totals, double chance, draw-no-bet and every other market: unchanged. Other sports: unchanged.
2. By hand: such a bet's settle menu gets "Won by 20+ lead" (NBA) or "Won by 2-goal lead" (football). It settles Won at full odds and puts a "20+ lead" / "2-goal lead" chip on the row and its card.
3. Results that come in by themselves (BT-246), NBA: a pregame moneyline whose team lost is not marked Lost until the biggest lead is known. Source: the same free box score BT-247 reads; whether it gives a team's largest lead was not checked. Check first. If it does: 20 or more → Won with the chip, less → Lost. If it does not, or BT-247 is not built yet: leave the bet open and list it in the "Results are in" notice as "Lost the game. Did they lead by 20+?" with "Yes, it won" / "No, it lost".
4. Football: BT-246 reads final scores from the NBA schedule only (as built). If football results do not come in by themselves, nothing is automatic here: the menu item of step 2 is the way. If a later item brings football results in, a pregame moneyline whose team did not win is asked the same way ("Did they lead by 2 goals?") unless the source gives the goals in order, in which case it is worked out; a final score alone can prove a 2-goal lead only when the team won by 2 or more.
5. A team that won is settled as today.
6. Analytics counts it as a plain win; the chip is a filter word in the Bets search, nothing more.
**Tests:** unit: NBA pregame ML lost game + lead 22 → won; lead 19 → lost; live ML lost game + lead 25 → lost; lead unknown → stays open and is asked. Football pregame ML, 2-0 up then 2-2 → won by hand with the chip; live football ML → no menu item. e2e: both menu items show their chip.
**Estimate:** build ~90 min · suite ~4 min

### BT-257 — "What happened" says more: shots, percentage, turnovers, team numbers
**In short:** After a game, a bet's "What happened" also shows the numbers behind it: a scorer's shots and turnovers, and both teams' shooting for a moneyline.
**Batch:** I
Blocked: waits for bettracker BT-247
**Why (owner, 2026-12-26, in Claude chat, with a picture of the What happened box):** "on the what happened i want more information dynamically like points i wanna know attempts and percentage and turnovers - assists i wanna know potential assists(only manually i already know) mls i wanna know all the team stats like fgs and 3s and team turnovers for both sides".
**What:**
1. "What happened" keeps its short number ("24 pts"). Under it, on the row's second line, in the bet's panel at the right and on its card, a quieter line with the extras, read from the box score BT-247 already fetched (no new source, no new request per bet):
   - points bets: field goals made-tried and the percentage, threes made-tried, free throws made-tried, turnovers ("9-17 FG · 53% · 2-5 3P · 4-4 FT · 3 TO");
   - assists bets: turnovers and minutes, plus a box "Potential assists" he types by hand (never fetched, never guessed);
   - rebounds and other player bets: minutes and the stat's own split where the box score has one (offensive / defensive rebounds);
   - moneylines, spreads and totals: for BOTH teams, field goals, threes, free throws, turnovers and rebounds, one line per team.
2. Bets on part of a game get the extras only if the source gives them per quarter (the same check BT-247 asks for); else none, never the full game's.
3. The extras are kept with the leg once read (like `actual`), never written over what he typed, and in no total.
4. A number he typed that the box score disagrees with (owner, 2026-12-26: "what if typed a stat wrong will the app correct it or tell me somehow"): the app TELLS him and never corrects by itself.
   - The row shows a small amber mark beside "What happened": "You typed 24 pts · box score says 26", with two buttons: "Use 26" and "Keep 24". "Keep" is remembered for that pick, so it is not asked again.
   - When the two numbers would give a different result (typed 24 on a 25+ line = lost, box score 26 = won), it is also listed at the top of the "Results are in" notice as "Check this one", and the bet's result is not changed until he answers.
   - "Use 26" writes the number on every bet on the same pick that holds the typed one (the rule of BT-224) and re-settles through `src/lib/settle.ts`, one undo step.
   - Only for numbers the box score has (the stat's own number, full game; a part of the game only with per-quarter numbers). Never for "Potential assists" or anything else typed by hand that the source does not have.
**Tests:** unit: typed 24 vs box score 26 → a mismatch, flagged as result-changing on a 25+ line and not on a 20+ line; "Keep" silences it; "Use" updates every bet on the pick. Also, unit from a saved box score: the line for a points bet, an assists bet with a typed potential-assists number, a moneyline with both teams. e2e: a settled points bet shows the extras line.
**Estimate:** build ~90 min · suite ~4 min

### BT-258 — Betting tool "Copy picture": small, tight and clear
**In short:** The picture copied from the Betting tool is a compact card that reads well when pasted on the whiteboard or in SelfChat.
**Batch:** J
**Why (owner, 2026-12-26, in Claude chat, with the copied picture and the screenshot he pasted on the whiteboard instead):** "the copied dutch or bet or rung whatever this is sucks cause like most of the time im pasting this into either the gauntlet or selfchat i need this to be as clear as possible but with spacing in mind".
**What:**
1. Today "Copy picture" (BT-122, `src/app/(app)/betting-tool/page.tsx`) draws the selections at the left AND the results at the right, about 1900px wide with large empty areas; the selections are then written twice. He took his own screenshot of the right side instead.
2. New picture, one column, about 760px wide, no empty band:
   - one heading line: the dutch's name (or "Dutch"), total stake, combined odds, and "rung 2 of <ladder>" when it is for a ladder;
   - the three boxes (every selection returns · profit if 1 wins · combined odds) in one row, tight;
   - the table Selection · Odds · Stake · Share · Returns;
   - "If this many win" under it.
   No left column, no notes line ("Lower odds get more of the stake…"), padding of 12px.
3. Text never smaller than 14px at that width, so it stays readable when the whiteboard scales it down. Nothing is cut with "…".
4. The page on screen does not change; only the picture.
**Tests:** unit: the picture's content for a 2-selection dutch (no selection listed twice). e2e: Copy picture → the PNG is at most 800px wide.
**Estimate:** build ~50 min · suite ~3 min

### BT-259 — Bug: "If this many win" shows R$ when the dutch is in H$
**In short:** The last table of the Betting tool uses the same money sign as the rest of the page (H$ for hypothetical money).
**Batch:** J
**Why (owner, 2026-12-26, in Claude chat, with a picture):** "the last part of this should use hs not rs".
**What:**
1. Cause seen in the code: `src/components/OutcomeTable.tsx` formats with `formatBRL`, which always writes R$. Give it the tool's kind of money and format with `formatMoney`, like the rest of the page.
2. Same in the copied picture. Look for any other `formatBRL` on that page and fix it the same way.
**Tests:** unit / e2e: an H$ dutch shows no "R$" anywhere on the Betting tool page.
**Estimate:** build ~15 min · suite ~2 min

### BT-260 — One closer for several banked bets at once
**In short:** In "Add to a banked bet" several banked wins can be ticked, and the same closing bet is added to each of them in one go.
**Batch:** J
**Why (owner, 2026-12-26, in Claude chat, with a picture of the banked list under the odds box):** "i should be able to add the same closer for multiple banked bets here to complete or continue the rollover".
**What:**
1. The list under "Add to a banked bet" (BT-124) gets a tick box on each line. One click on a line still adds to that one, as today.
2. With lines ticked, a button at the foot: "Add to 3 banked bets". It opens the bet window once; saving makes one copy of the bet per ticked banked shot, each staking that shot's own banked money, each shown with its new total odds in a list before the save.
3. One undo step for all of them. Each copy is its own bet in every count (they are separate shots). The copies are NOT tied as a "×2" pair.
4. Planned picks, the "off plan" rule and the tick for banking again are applied per copy, through the usual save (`useRollover.ts`), never a second way to save.
**Tests:** unit: three banked shots + one closer → three bets with the right stakes and odds. e2e: tick two lines, save once → both rollovers have the new leg; Ctrl+Z takes both off.
**Estimate:** build ~70 min · suite ~4 min

### BT-261 — Tonight panel: a button for the NBA Slate and one for the football Slate
**In short:** The panel at the right has two clear buttons, "NBA Slate" and "Football Slate", that open today's games.
**Batch:** A
**Why (owner, 2026-12-26, in Claude chat, with a picture of the "Tonight · Nightly · Slate" line):** "i should get a button here for the nba slate and the soccer slate".
**What:**
1. Today that line has two grey words, "Nightly" and "Slate" (the second already opens calendarkit's NBA Slate, `nbaSlateUrl`), which read as labels, not buttons.
2. Make them buttons with a border and "↗": "NBA Slate" (calendarkit's Slate for today, the private one, BT-243), "Football Slate" (footykit's day for today, `footballDayUrl`), then "Nightly".
3. New tabs, as today. No new request: they are links.
**Tests:** e2e: both buttons are there with today's addresses.
**Estimate:** build ~15 min · suite ~2 min

### BT-262 — The Football link names its day in a way footykit will keep reading
**In short:** Nothing changes on screen: the Football button of a day keeps opening that day in footykit after footykit FK-148.
**Batch:** A
**Why (2026-12-26, Claude chat):** footykit FK-148 stops reading `date=` from an address on a fresh visit (a bookmark kept opening 14 Nov) and reads `day=` instead.
**What:**
1. `footballDayUrl` (`src/lib/dayLinks.ts`) writes both: `?day=<iso>&date=<iso>`. Before FK-148 footykit reads `date=`, after it reads `day=`, so this can ship in any order.
**Tests:** unit: the address has both.
**Estimate:** build ~10 min · suite ~1 min

### BT-263 — A ladder links to its board and to its SelfChat talk
**In short:** Every ladder has two buttons side by side, "Board" and "Chat": one opens its board on the whiteboard, the other its messages in SelfChat.
**Batch:** K
**Why (owner, 2026-12-26, in Claude chat, with a picture of his "ladders" chat in SelfChat):** "also figure out a way of linking ladders and the ladder boards and the ladder selchat thing".
**Owner, 2026-12-26, on this plan:** "the board is the main thing"; "the selchat part is just to complement the board for me to ramble on stuff live". So: the Board button is the main one (first, with the border of a main button); "Chat" is the smaller one after it, for rambling while the games are on.
**What:**
1. The ladder's id is the one key for all three places. Board: `ladderBoardUrl` (BT-245, gauntlet GT-137). Chat: `SELFCHAT_URL?ramble=ladder:<ladder id>` (selfchat SC-60 opens it).
2. A "Chat" button beside the "Board" button, wherever that one is (`src/components/LadderBoardLink.tsx`): the ladder's row, the Ladders page, its finished line. Never in the betkit's `Card`.
3. `GET /api/ramble?date=` (BT-105) also lists the ladders alive and the ones that ended that app day: `ladders: [{ id, name, status, rung, board }]`, name as the Ladders page writes it; no money, as that feed's rule says. SelfChat reads it for its ladder chips.
4. `GET /api/ladders?id=` (BT-147) adds `chat`, the same address, so the whiteboard's ladder board can show the link (gauntlet GT-142).
**Tests:** unit: the feed's `ladders` for an alive, a dead-today and an older ladder; the address. e2e: the Chat button is beside Board with the right address.
**Estimate:** build ~50 min · suite ~3 min

### BT-264 — "Cancel ladder": undo a ladder that never really got going
**In short:** A ladder with no bet placed on it yet, or whose first bet was cashed out about even, gets a "Cancel ladder" button that puts everything back as plain bets.
**Batch:** L
**Why (owner, 2026-12-26, in Claude chat):** "and what happens if i wanted to cancel this ladder"; "what would happen if i deleted the ladder would this morant bet also be deleted"; "i should be able to cancel a ladder that doesnt have a shot logged or if i get an even cash out in that first bet shit like that".
**What:**
1. Today (run on a local copy, v0.299.0, and read in the code): the only ways out are "Take" (ends it as cashed) and "Delete ladder", which deletes every bet of the ladder, also the won bet it was started from, because that bet is rung 1.
2. "Cancel ladder" is offered, in the ladder's menu and beside "Take" on the Ladders page, only in these two cases:
   - no bet has been placed for the ladder since it was started: it is still waiting for its first bet, or it was started from a won bet and has no rung after that one;
   - the first bet placed for the ladder ended in a cash-out that is "Even" or "Even-ish" (the rule of BT-125 / BT-161, within 20% of its stake), and nothing was placed after it.
   Once a rung placed for the ladder has won or lost, there is no Cancel: the ladder is real.
3. What Cancel does, in one undo step: the ladder is gone as a ladder. Its bets stay, as plain bets: the won bet it started from is a plain won bet again, in every count as before the ladder; the cashed-out bet is a plain cash-out bet with the stake it had. Nothing is deleted. The ladder is in no record of the Ladders page (not won, lost or cashed).
4. A ladder that came from a double dutch's win, a PP or a rollover: the win is free again and its "Ladder ready" line comes back. One started from "Any amount": the amount goes back as money never put in. Money added to it (BT-180) becomes a waiting line again, as when a ladder ends.
5. "Delete ladder" stays, and its question now names what it deletes in words: "This also deletes the won bet it started from (Morant 4 4q pts)."
6. The cancel leaves a trace, so he always knows where money (or missing money) came from (owner, 2026-12-26: "just make sure to log the evenish somewhere somehow so i know where the money or absense of money came from"):
   - every bet that was in the cancelled ladder keeps a small chip "Cancelled ladder" (kept on the bet, like `source`: it only links, no total reads it). Its hover and the bet's panel at the right say the whole story in one line, with the real amounts: "Was a ladder started from Morant 4 4q pts (won, paid R$ 2.020,00). Its first bet was cashed out Even-ish: R$ 2.020,00 in, R$ 1.800,00 back, -R$ 220,00. Cancelled 26/12/2026." A click on a name opens that bet.
   - the cashed-out bet keeps its "Even" / "Even-ish" word and its own +/- as today, so the -R$ 220,00 (or the +) is on its row and in the day's net, never hidden.
   - the Ladders page gets one quiet line under its record: "Cancelled: 1" that opens a list of them (date, what it started from, how it ended, the money in and back). Cancelled ladders are in no other figure there.
   - "Cancelled ladder" is a filter word in the Bets search.
7. No total may move by a cent other than through the bets' own results: a test adds up every figure before the ladder and after the cancel and they must be the same.
**Tests:** unit: who is offered Cancel (waiting; from a win with no rung 2; first bet cashed at 100%, at 85%, at 70% → not offered; rung 2 lost → not offered); the bets and totals after a cancel equal those before the ladder. e2e: start from a win → Cancel → the bet is a plain Won row and the Ladders page has no ladder; Ctrl+Z brings the ladder back.
**Estimate:** build ~75 min · suite ~4 min

## Held (needs the owner's "go"; never built from "build the backlog")
