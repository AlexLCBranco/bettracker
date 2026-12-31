# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1 and up: a new item takes the highest BT number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

Dropped: BT-282 (2026-12-27, owner: his bets and whiteboard marks do not have to appear on Hoop Rotations too, so the site does not move to gauntlet-home.vercel.app/rotations), BT-283 (2026-12-27, owner: his bets and whiteboard marks do not have to appear on Hoop Rotations too, so the site does not move to gauntlet-home.vercel.app/rotations)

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

A batch from the owner (2026-12-27, Claude chat, 23 numbered notes with pictures of the live app). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

A batch from the owner (2026-12-28, Claude chat, 24 numbered notes with pictures of his live apps; the bettracker ones are below). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

A batch from the owner (2026-12-28, Claude chat): missions he described one by one, all hypothetical ("its all hypotheticals man let me just go through scenarios and u add dtuff to the backlog"), then a list of other kinds of missions books run, written by Claude from general knowledge and not checked against his books, to which he said "add all these in". His words are in quotes. Every new condition and target below is off / absent on the missions already saved, and the hand (bets put on or taken off a mission) still wins over every rule.

A batch from the owner (2026-12-29, Claude chat, 27 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner".

A batch from the owner (2026-12-31, Claude chat, 24 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner" in the item.

### BT-336 — Settling a pick settles the same pick everywhere
**In short:** W / L / V on a leg or a bet is also set on every other open bet or leg on that same pick, with one Undo.
**Batch:** A
**Why (owner, 2026-12-31, note 1, "i pressed w for that brighton g and the website didnt auto select w for the other brighton g wassup with that is that not built yet?"):** the picture showed two rollovers, "Brunson 6 4q pts + Brighton G" (Won) and "Morant 10 2h pts + Brighton G" (Pending): W on the first one's "Brighton G" leg left the second one's "Brighton G" pending. Today only a dutch's shared leg is set on every split (`BetTable.tsx`, the comment at "the same pick on the other splits of its dutch"); BT-224 copies the typed number, not the result.
**What:**
1. Same pick = same player or team, stat or market, game, part of game, line and side, the test BT-224 uses plus the line (a different line can end differently, so it is never touched).
2. Setting Won, Lost or Void on a bet or on a leg (rollover leg, dutch split, ladder rung, combination leg) sets the same result on every other bet and leg on that pick that is still pending. A row that already has a result keeps it.
3. A toast names them: "Also set on 1 more: Morant 10 2h pts + Brighton G", with Undo; one Ctrl+Z takes the whole set back. Each touched bet then follows its own rules (a rollover moves on or dies, a dutch counts its splits, BT-87 banks).
4. A cash-out is never copied: it belongs to one ticket.
**Chosen in Claude chat, not yet confirmed by the owner:** it is set by itself with an Undo, not asked first (he said "auto select").
**Tests:** unit: the same-pick finder with a different line, a different part of game and an already settled row. e2e: two rollovers sharing "Brighton G", W on one leg sets both and shows the toast; Undo clears both.
**Estimate:** build ~35 min · suite ~3 min

### BT-337 — Football bets on a half: the form speaks football, with the scoreline
**In short:** On a football bet the "Had coming in" and "What happened" boxes take a scoreline ("1-0") and their hints stop talking about points.
**Batch:** A
**Why (owner, 2026-12-31, note 3, "for soccer 2h goals it has to be dynamic i dont know if its planned to be built or already built by now anyway im thinking like scoreline makes sense here for 2h soccer shit"):** the picture showed the bet window on "Brighton 2h G" (Sport Soccer, Market "2h G", part of game 2H) with "Had coming in" showing 26, "What happened" showing "24 pts" and the hint "The number in the 2H; for the whole game write \"28 total\"". Not built and not planned before this item.
**What:**
1. Where: `BetFormModal.tsx` and the other places that draw these two boxes (BT-207, BT-257), when the bet's sport is football.
2. "Had coming in" becomes "Score coming in" and takes a scoreline, home first: "1-0". Its placeholder is "0-0".
3. "What happened" takes a scoreline too: its placeholder is "2-1" and its hint reads "The final score, home first".
4. The row reads the two together: "Brighton 2h G · was 0-1 → 1-2" and, for a team-goals market ("G", "2h G", "2G"), says what the team needed and got in that part ("needed 1 in the 2H · scored 1").
5. Part of game chips on a football bet are Full game · 1H · 2H · ET · More; the quarters and OT are not offered. Bets already saved keep what they have.
6. Where the app already reads a football final score by itself, it fills the box the same way it fills an NBA number; where it does not, nothing is fetched new in this item.
**Chosen in Claude chat, not yet confirmed by the owner:** the label "Score coming in", the placeholders and the hint text; "ET" for extra time.
**Tests:** unit: scoreline parser ("1-0", "1 - 0", "1x0"), needed/got for a team-goals market per part. e2e: a football 2H bet shows the football labels and the row line; an NBA bet is unchanged.
**Estimate:** build ~40 min · suite ~3 min

### BT-338 — Bet window: put this bet on a banked bet as its closer
**In short:** A button in the normal bet window opens the banked list and turns the bet being typed into a banked bet's closer, keeping what is typed.
**Batch:** A
**Why (owner, 2026-12-31, note 4, "i should be able to add this bet as closer to a banked bet form this screen"):** the picture showed the full bet window on "Chelsea G" at 1.10 (No brainer, ×2, "Bank it if it wins" ticked): nothing there sends the bet to a banked win. Today a closer starts from the Banked list ("Add to a banked bet", BT-260) or from the header's odds box (BT-124).
**What:**
1. Where: `BetFormModal.tsx`, a new bet only (not while editing, not when it was opened as a closer or a rung already).
2. A button "Add to a banked bet…" beside "Bank it if it wins". It opens the same list of banked wins as BT-260, with each one's total odds if this bet is added, and several can be ticked.
3. Picking one (or several) turns the window into the closer form it would have been from the Banked list: stake from the banked money, everything typed so far kept (selection, odds, game, market, part of game, labels, spot, notes). "×2" and "Bank it if it wins" are cleared, as they mean nothing on a closer; a line says so.
4. A small "× not a closer" takes it back to a normal bet with the stake it had.
**Tests:** e2e: type a bet, "Add to a banked bet…", pick one, save: the rollover has the new leg with the typed values and the banked win leaves the Banked list; two picked saves on both.
**Estimate:** build ~30 min · suite ~3 min

### BT-339 — Double no brainer and stacked no brainers: "Are you sure?" and a label
**In short:** Saving a no brainer on a pick that already has an open no brainer asks "Are you sure?" and labels the rows "DOUBLE NO BRAINER" (same line) or "STACKED" (another line).
**Batch:** B
**Why (owner, 2026-12-31, note 15, "double no brainer i gotta have a very compelling reason for it", then in the chat "just give me an are u sure box and a new double no brainer label" and, on another line of the same player, "i think those should get something cause im still involving myself more on maxey 2 pts cause if he doesnt get 2 then he doesnt get 4"):** the picture showed four identical rows "Maxey 2 4q pts · needs 2 · has 33 · ×2 · NO BRAINER" (a no brainer logged twice); another picture showed two "Maxey 4 4q pts" rows above four "Maxey 2 4q pts" rows, all no brainers.
**What:**
1. Trigger, on Save of a no brainer (bet window, quick add, dutch, rung): another no brainer on the same player or team, stat, game and part of game is still open. Same line too = a double; a different line = stacked.
2. A box before the save: "Are you sure?" with what is already on him, e.g. "You already have 2 no brainers on Maxey 2 4q pts (2u)." or, stacked, "You already have 2 no brainers on Maxey 4 4q pts. If he misses 2, both lose." Buttons "Save it" and "Cancel". No reason is asked.
3. Labels on the rows, their cards and the copied pictures, beside NO BRAINER: "DOUBLE NO BRAINER" on every row of a pick logged as a no brainer more than once at the same line; "STACKED" on the rows of every line when two lines of the same player, stat, game and part of game are open no brainers. A row can carry both (the four "Maxey 2" rows above: both; the two "Maxey 4" rows: STACKED).
4. Not a trigger: the earlier no brainer is already settled; or a "More" bet with a different starting point (another "had coming in" or time left), which is a new pick (BT-340 handles that case).
5. The labels are worked out from the bets, not stored by hand: removing one of the bets removes the label from the others.
**Chosen in Claude chat, not yet confirmed by the owner:** the word "STACKED"; that the labels show on cards and copied pictures as well as rows.
**Tests:** unit: the trigger with same line, other line, settled earlier bet, a "More" bet with another starting point. e2e: a second no brainer on the same pick shows the box, Save it gives four rows with DOUBLE NO BRAINER; Cancel saves nothing.
**Estimate:** build ~40 min · suite ~3 min

### BT-340 — "AGAIN": going back to a player you already won on tonight
**In short:** A bet on a player and stat you already won earlier in the same game gets an "AGAIN" label, a note with your record on going back, and a "Going back" line in Analytics.
**Batch:** B
**Why (owner, 2026-12-31, note 15, in the chat: "theres a not so similar situation that happened on the rockets game where i logged 2 points for sengun as a no brainer then he got the 2 points and later in the game i bet on another 2 points for sengun" and "there should be something here cause its an actual problem on these like knowing when to stop cause if what i bet on happens very early or earlier than i thot in general im gonna be inclioned to make that smae bet again in some situations"; "sure yeah" to this plan):** nothing in the app marks it today.
**What:**
1. Trigger, on Save of any bet (not only a no brainer): an earlier bet on the same player or team and stat, in the same game, is already Won. The line and the part of game may differ.
2. In the bet window, as soon as it applies, a note that never stops the save: "You already won Sengun 2 pts tonight. Going back: 3 won, 5 lost, −2,1u." It turns red when the record on going back is a losing one, the way the spot warning does (BT-335).
3. On the row, its card and the copied picture: an "AGAIN" label; "AGAIN ×2" on the third bet of the chain, and so on.
4. Analytics: a "Going back" line (with the other records by label): the record and net of first bets, the record and net of the bets he went back for, and "gave it back": how many chains ended with the later bets losing at least what the first one won. Every number opens its bets.
5. Only after a win. Going back after a loss is not marked by this item.
**Chosen in Claude chat, not yet confirmed by the owner:** the word "AGAIN"; that it applies to any bet, not only no brainers; the exact "gave it back" rule.
**Tests:** unit: the chain finder (same game, same player and stat, earlier bet won; a pending or lost earlier bet does not count), the gave-it-back count. e2e: a second Sengun bet after a won one shows the note and the AGAIN label.
**Estimate:** build ~45 min · suite ~3 min

### BT-341 — Swing list label: every line of the pick gets it
**In short:** "would rank #10 on the swing list" shows on every open bet that counts toward that swing, whatever its line.
**Batch:** B
**Why (owner, 2026-12-31, note 17, "the nfirst 2 should also get a label about the swing list right?"):** the picture showed six open rows on Maxey's 4th quarter points: two "Maxey 4 4q pts" without the label and four "Maxey 2 4q pts" with "would rank #10 on the swing list". The swing list is one line per player per game (BT-208), so the first two are part of the same swing.
**What:**
1. Where: the label of BT-221. A bet gets it when it is one of the bets the Swing list counts on that line (same player, game and stat, as BT-208 groups them), not only when its own line matches.
2. The rank is the rank of the whole swing, the same number on every row of it. If the Swing list really does leave those two bets out of the swing, that is the bug: they join it.
**Tests:** unit: two lines of the same player, game and stat share one swing and one rank. e2e: the six rows of the picture all carry the label.
**Estimate:** build ~20 min · suite ~3 min

### BT-342 — "WRONG INFO": a bet placed on a number that was not true
**In short:** The app checks "had coming in" against the box score when a live bet is saved, keeps both numbers, marks the bet WRONG INFO and keeps such bets in their own Analytics section.
**Batch:** C
**Why (owner, 2026-12-31, note 18, "there are situations where i place a bet WITH WRONG INFORMATION MAXEY HAD 30 NOT 33 we gotta talk how to handle those", then "i made the bet thinking that he had 33 and once i saw that he had 30 initially i cashed out there will be a lot of variations of this case" and "yeah those should go into a separate analytics section"):** a picture showed the book's line "Tyrese Maxey 33 · O 36.5 · U 36.5" while he really had 30, so "Maxey 4 4q pts · needs 4 · has 33" really needed 7. Today the app only compares a typed number with the box score after the game, for "what happened" (BT-257).
**What:**
1. The check at save: when a live NBA bet with a "had coming in" is saved and the box score can be read, and the two differ: "You typed had 33 · box score says 30" with "Use 30" and "Keep 33". Either way the bet stores both: what he believed (33) and what the box score said at that moment (30). When they agree, the box score's number is stored too (BT-343 needs it).
2. A red "WRONG INFO" chip on the row, card and copied picture when the two differ, and the line reads "needs 7 · had 30 (thought 33)". Everything the app works out uses the true number.
3. By hand: "Wrong info…" in the row's ⋯ menu sets or clears the chip and takes a short text ("book showed 33", "wrong line", "he was ruled out"), for what the app cannot check, such as a "More" bet in the middle of a quarter.
4. How it ended is read from the result already entered, nothing new to type: cashed out (with woulda won / lost), rode it and won, rode it and lost.
5. Money always counts: net, bankroll, the day's total and the calendar do not change.
6. Out of the judgment numbers by default: the records by market, by spot, on no brainers, by player and team, and the Swing list skip WRONG INFO bets. One switch in Analytics, "Count bad-information bets", puts them back.
7. Analytics, a new section "Bad information" with a line "Wrong info": how many, net, the split by how it ended, and by book. Every number opens its bets.
**Chosen in Claude chat, not yet confirmed by the owner:** which numbers count as "judgment numbers"; the switch's name; the section's name "Bad information".
**Tests:** unit: the mismatch rule, the three endings, the judgment numbers with and without the switch. e2e: saving "had 33" where the fixture box score says 30 shows the line and both buttons, the row shows the chip, and the market record leaves the bet out.
**Estimate:** build ~60 min · suite ~3 min

### BT-343 — "STAT CHANGED": the scorer corrected a number after the bet
**In short:** A bet whose starting number was true when it was placed and was corrected later gets a STAT CHANGED chip, the corrected need, and its own line in "Bad information".
**Batch:** C
**Why (owner, 2026-12-31, note 18, in the chat: "another situation that will happoen eventually is stats being changed mid game or post game so lets say sengun has 6 assists at halftime and i bet on 3 more assists b ut then i check in the beginning of the 3rd and he has 5 this should be logged somehow cause im logging the bet as 3 more ass when in reality he needs 4 ass now"):** nothing marks it today.
**What:**
1. Needs BT-342, which stores what the box score said when the bet was saved.
2. When that stored number agreed with what he typed, and the box score later gives another number for the same point of the game: the app sets a "STAT CHANGED" chip by itself and the line reads "had 6, corrected to 5 · needs 4 now". The bet's text stays as he logged it ("3 more ass"); the result follows the corrected number, which is what the book pays on.
3. When nothing was stored (the bet was logged late) the app cannot tell this from wrong info: "Stat changed…" in the ⋯ menu sets it by hand, with the old and the new number.
4. After the game: when a correction would flip a bet that is already settled, the row says "A stat correction changes this: box score now says 9" with "Use it" and "Keep", the way BT-257 offers a number. Nothing is changed silently.
5. Analytics, "Bad information": a second line "Stat changed" with the same numbers as "Wrong info". These bets are out of the judgment numbers under the same switch.
**Tests:** unit: stored number equal then different = stat changed, stored number already different = wrong info, nothing stored = neither. e2e: a fixture whose box score changes from 6 to 5 after the save puts the chip and the corrected need on the row.
**Estimate:** build ~45 min · suite ~3 min

### BT-344 — Cash-outs: one above the stake is banked, one below is covered from a banked win
**In short:** A cash-out for more than the stake goes to Banked like a win; one for less can take the missing part from a banked win, which then reads even.
**Batch:** C
**Why (owner, 2026-12-31, note 19, "positive cash outs should be banked like this one and i need ideas on how to handle negative cash outs that go below 1 unit", then "when i had situations like that i discounted that amount from a banked win so lets say i have a banked win of 1,5 and i had a cash out at 0,9 so i transfer that 0,1 from the banked thing to the cash outed thing and now i have just a banked thing at 1,4"):** the picture showed six Maxey rows cashed out at 1,15u on 1u ("Even-ish cash-out · 1,15u"), none of them banked.
**What:**
1. Above the stake: a cash-out that returns more than the stake follows the bet's bank rules exactly like a win (its "Bank it if it wins" tick, the Settings rule for bets under 1.80): the cash-out money sits in Banked at its real figure ("1.15") and waits for a closer. The row keeps its Even-ish wording and woulda won / lost.
2. Below the stake: the cash-out row has a button "Cover from banked". It lists the banked wins; he picks one; that banked win drops by the missing part (1,50 → 1,40) and the cash-out reads "Even · covered 0,1u".
3. Both rows keep the trail: the banked win says "1.50 → 1.40 · covered Maxey 2 4q pts cash-out" and the cash-out names the banked win it took from. One Undo reverses both.
4. The record: a covered cash-out counts as even, not as a loss. The banked win stays a banked win at its new figure, and that figure is what the conversion numbers and "needs" use.
5. Money: nothing is created or lost. The day of the cash-out no longer shows the −0,1u, and the banked win is 0,1u smaller.
**Chosen in Claude chat, not yet confirmed by the owner:** a banked win cannot be taken below 1u (such a banked win is not offered, or only for the part that leaves it at 1u); when nothing can cover it, the cash-out stays a small loss as today.
**Tests:** unit: the transfer and its undo, the floor, the day totals before and after. e2e: a 0,9u cash-out covered from a 1,50 banked win gives "Even · covered 0,1u" and a banked win at 1.40.
**Estimate:** build ~50 min · suite ~3 min

### BT-345 — Day panel: final scores on a day that is over
**In short:** On a past day, each game in the day panel's list shows its final score, and the score opens the game on Hoops Junkie or Sofascore.
**Batch:** D
**Why (owner, 2026-12-31, note 8, "put scores for finished game here only finished games when the days over no live stuff with clickable scores directing to either hoopsjunkie or sofascore"):** the picture showed the day panel for Mon 28 Dec (NBA Slate ↗, Football Slate ↗, "So far −3u", then Pelicans @ Raptors, Cavaliers @ Celtics, Warriors @ Suns, Timberwolves @ Nuggets with their chips and "1 bet" / "3 bets"), with no score anywhere.
**What:**
1. Where: the games list of the day panel (`DayRail.tsx`, lines drawn by `RailTeams.tsx`).
2. Only when the app's day is over (after its 5h turn, BT-43) and the game is final: each team's line ends with its points or goals, the winner's in the brighter colour. No score, no clock and no "LIVE" on today's panel: nothing live is added by this item.
3. The two scores are one link: an NBA game opens its Hoops Junkie page, a football match its Sofascore page (the links BT-42 and BT-153 already build), in a new tab.
4. The chips and the "n bets" mark keep their columns: the score takes a fixed column of its own before "n bets", so nothing moves between a day with scores and a day without.
**Tests:** e2e: a past day with a final NBA game and a final football match shows both scores with the right links; today's panel shows none.
**Estimate:** build ~30 min · suite ~3 min

### BT-346 — Day panel: where the TV tag sits
**In short:** The TV tag moves up beside the game's time when that keeps every column where it is; if it cannot, the game gets a green left edge and the tag goes to the right.
**Batch:** D
**Why (owner, 2026-12-31, note 24, "the tv placement is weird here gimme some different options for that label"; shown three drawings, he said "if u can find a way of making the A option not insanely disaligned with everything go with A if not go with B+C"):** the picture showed "22:00 · Heat [2d]" over "[TV] [G2/2] @ Mavericks [3d] · 5 bets": the tag sits under the time beside "G2/2", on the home team's line, where it reads as the Mavericks' own.
**What:**
1. A, the one to try first: the tag sits on the first line, right after the time ("22:00 TV"), in a slot of fixed width that every game has, empty when the game is not on TV. "G2/2" stays alone under the time.
2. A is kept only if all of this holds at the panel's narrowest width: every time starts at the same x, every team name starts at the same x as today, no line wraps, and no game's height changes.
3. If A fails any of those: B + C together. B: a 3 px green line down the left edge of the game's two lines, no tag at the left. C: the "TV" tag at the right end of the first line, above the "n bets" mark.
4. Hovering the tag (or the edge) keeps today's text with the channels. The report says which of the two was built and shows a picture of it.
**Tests:** e2e: with A, the x of the time and of the team names is equal on a TV game and a non-TV game and equal to the stored values; the fallback has its own check.
**Estimate:** build ~25 min · suite ~3 min

### BT-347 — Games list: a football match says the competition, the places and each club's three windows
**In short:** Each club's line in the games list gets its league place and three squares (past window, this one, next), and the competition stands where the "x" was.
**Batch:** D
**Why (owner, 2026-12-31, note 11, "the soccer games should get information besides the game too lets talk about it"; he picked drawing C ("C and i wanna know about their past window and their next window so 3 squares"), then "knowing the team here is very important", then "yeah" to the last drawing):** the picture showed the games list with seven football matches as bare names (Coventry x Brentford … Aston Villa x Liverpool) above NBA games carrying B2B, 4in6 and 3d chips.
**What:**
1. Where: a football match in the Tonight / day panel list (`RailTeams.tsx`, BT-192), two lines per match as today.
2. After each club's name: its place in the league table, small and grey ("4th").
3. Then three squares per club, left to right: the past window, this window, the next window. Windows are FootyKit's: midweek (Tue to Thu) and weekend (Fri to Mon).
4. Past and next squares hold the opponent's three-letter name, with "@" before it when away ("@PSG", "LEE"). The border colour says the competition, with FootyKit's own colours (grey for a league match, one colour per cup or European competition, FK-86). A window with no match is an empty dashed square.
5. The middle square is today's match: it holds the competition's short name ("PL", "UCL"), not the opponent, who is already on the line.
6. A played past-window match has a green, grey or red tab along the square's bottom (won, drawn, lost), as FootyKit's squares have.
7. Hover on a square: competition and round, opponent, day and time, and the score if played. A click opens that match (the link the list already uses for a match).
8. Data: the clubs' matches in every competition come from FootyKit, the way `src/lib/footballMatch.ts` already reads it. If the other competitions or the table cannot be read from here, stop and say what FootyKit would have to give: do not build it on a second source.
9. A club FootyKit does not follow shows its place and squares only where the data exists; otherwise the line stays as today.
**Chosen in Claude chat, not yet confirmed by the owner:** three-letter names (not badges); the middle square holding the competition; the result tab on the past square (he said "yeah" to the drawing and to these two details together).
**Tests:** unit: the three windows around a date (midweek / weekend borders, a club with two matches in one window shows the nearer one and a "+1" on hover). e2e: a fixture match shows places, three squares per club with the right names, borders and result tab.
**Estimate:** build ~70 min · suite ~3 min

### BT-348 — A day's list: the part of a rollover that is played that day comes first, highlighted
**In short:** On a day's list of bets, a rollover shows the bet that is actually on that day first and bright, and its other bets after it, muted.
**Batch:** E
**Why (owner, 2026-12-31, note 10, "actual bets happening that day on rollovers should be highlighted and placed first"):** the picture showed the day list of Tue 29 Dec ("Open in Bets"): "Brunson 6 4q pts + Brighton G ×2 · ROLLOVER · Knicks @ Wizards · Tottenham x Brighton · Tue 29 Dec" and "Flemings 2 4q pts + Man City 2h G", each written first bet first, though only one of the two was played that day (the Brunson bet was from 18 Dec).
**What:**
1. Where: the day's list in `DayPanel.tsx` (the one with "Open in Bets") and the day cards that show the same rows.
2. In a rollover's title, the bets whose game is on that day come first, in the normal bright text; the bets from other days follow, muted, each with its date ("+ Brunson 6 4q pts · 18 Dec").
3. The game line under it lists that day's game first, in the same way.
4. The rollover's odds, stake and result do not change, and the Bets page keeps its own order (BT-89).
**Chosen in Claude chat, not yet confirmed by the owner:** that "placed first" means first inside the rollover's own line (not rollover rows moved to the top of the day); the muted look and the date on the other bets.
**Tests:** e2e: on the fixture day the rollover reads "Brighton G + Brunson 6 4q pts · 18 Dec" with the second part muted; on the Bets page it still reads in its saved order.
**Estimate:** build ~25 min · suite ~3 min

### BT-349 — A "More" bet shows when in the game it was placed
**In short:** Where a game's bets are listed, a "More" bet also says the time left it was placed at, when that was saved.
**Batch:** E
**Why (owner, 2026-12-31, note 13, "imma need to know the time of the more bets if its available"):** the picture showed a game's bets pop-up: "Meeting 2 of 2 this season · Wed 23 Dec · UTA @ NYK 127–114 · Brunson 4 more pts · LIVE · @ 1.94 · 1u · Won", with nothing saying when in the game the bet was made.
**What:**
1. Where: the list of a game's bets (`GameBets.tsx`, and `MarkPopups.tsx` where it shows the same lines).
2. A "More" bet with a time left saved on it (the optional time of the More chip, "@more 5 min left in 3q") shows it after the bet's text: "Brunson 4 more pts · 5 min left in 3q".
3. With no time left but a "Min coming in" or a save time during the game, it shows the point of the game the app already works out for its "played 9 min after the bet" line (a "More" bet's "Min coming in" box, or the time the bet was saved), in the same place, marked "about".
4. With none of those, nothing is added and nothing is guessed.
**Tests:** e2e: a More bet saved with "5 min left in 3q" shows it in the game's bets pop-up; one with no time shows nothing extra.
**Estimate:** build ~20 min · suite ~3 min

### BT-350 — Spot note: loud for any record, not only a losing one
**In short:** The note about the open bet's spot is as loud when the spot is winning or even as when it is losing.
**Batch:** E
**Why (owner, 2026-12-31, note 6, "not just if im losing but any record really like from 0-10 5-5 and 10-0"):** the picture was the backlog line "BT-335: loud warning on a spot you keep losing". BT-335 turns the note red with "You fall for it every time. STOP." only when the spot wins less than its odds need.
**What:**
1. Where: the spot note of BT-335, in the right-hand panel and in the bet window.
2. Three loud states from the same start as today (5 settled picks in the last 30 days), each with the record in big figures: red when the spot wins less than its odds need ("0–10 · You fall for it every time. STOP."); green when it wins more ("10–0 · This spot pays."); amber when it is about level ("5–5 · Coin flip.").
3. Under 5 settled picks the record still shows, quietly, as today.
4. It never stops a save.
**Chosen in Claude chat, not yet confirmed by the owner:** the green and amber wording; "about level" = within 5 points of the win rate the odds need.
**Tests:** unit: the three states at 0–10, 5–5 and 10–0 for given odds, and "about level". e2e: a winning spot shows the green note in the bet window.
**Estimate:** build ~20 min · suite ~3 min

### BT-351 — Narrow windows and split screen
**In short:** Every page of bettracker stays usable in a half-screen window.
**Batch:** F
**Why (owner, 2026-12-31, notes 21 and 22, "we gotta fix the view of all our websites on smaller screens and split screens man its fucking terrible", "focus on calendarkit for those cause smaller screens really fuck with it we gotta find the right balance"):** CalendarKit goes first (CK-201) and writes the rules down; this item is the same pass here.
**What:**
1. Blocked until CalendarKit's CK-201 is built: read its `docs/NARROW.md` on that repo's `main` and follow the same rules and sizes (this site is private: the owner's screens only, by his standing rule written in that file).
2. Every page at those sizes: no sideways scroll of the page, no text over other text, no control out of reach. The Bets table keeps its alignment (owner's rule): columns drop in a set order, they do not wrap.
3. A Playwright check walks every page at those widths and fails on sideways overflow or overlapping boxes, so it is not tested by hand.
4. The report lists, page by page, what was hidden or moved at each width, for the owner to disagree with.
**Tests:** e2e: the overflow walk at the three widths, in the full check.
**Estimate:** build ~90 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BT-294 — A mission's target and reward in units
**In short:** The Target and Reward boxes of a mission take "1u" as well as "1000", like a bet's stake.
**Why (Claude chat, 2026-12-28, found while reading the Missions form to walk the owner through it; he asked to "add stuff to the backlog" but has not seen this item):** the form's boxes go through `parseNumber` (`src/lib/money.ts`), which refuses "1u"; a bet's stake has taken units since BT-38.
**What:**
1. Where: `MissionForm` in `src/app/(app)/missions/page.tsx`. The Target box (only while the type is "Amount staked") and the Reward box read their text the way the bet form's stake box does (BT-38).
2. The mission still stores R$ (`target`, `rewardAmount`): nothing changes in `src/lib/missions.ts`, the card or the claim.
3. "Number of bets" stays a whole number; "2u" there is an error.
**Tests:** e2e: a mission with target "1u" saves with the unit's value in R$ and shows it on the card.
**Estimate:** build ~20 min · suite ~3 min

### BT-295 — "Again" on a mission
**In short:** A button on a mission's card opens the New mission form already filled with that mission, on the next dates.
**Why (Claude chat, 2026-12-28, same reading; Claude's guess that a book sets the same mission again each week, which the owner never said):** today a repeated mission is typed whole again, eleven boxes.
**What:**
1. Where: `MissionCard` and `MissionForm` in `src/app/(app)/missions/page.tsx`. A small "Again" beside the pencil, in every state.
2. It opens the New mission form with the book, the words, the target, the conditions and the reward of that mission. Start: the day after its end, or today if that is later. End: as many days after the start as the old one ran.
3. Saving makes a new mission. The bets put on or taken off by hand and the claim are not copied; the old mission is not touched.
**Tests:** e2e: "Again" on a 7-day mission that ended yesterday opens the form on today to today + 6 with the same boxes; Save gives two missions.
**Estimate:** build ~20 min · suite ~3 min
