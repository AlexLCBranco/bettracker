// BT-322: Minnesota is "Wolves": in the panel, in the forms' suggestions, and on old bets once "Fix old bets" is pressed.
import type { SkippedBet } from '../src/lib/skippedBets';
import { clearPlans, plan, plansOf } from './plans';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, away: string, home: string) => [`00226000${id}`, DAY, away, home, `${DAY}T23:30:00Z`, ''];
const schedule = { teams: [{ tricode: 'MIN', name: 'Timberwolves', city: 'Minnesota', slug: 'timberwolves' }], games: [at('05', 'MIN', 'DEN'), at('07', 'POR', 'MIN')] };
const KEY = `${DAY}|MIN vs POR`;

test('BT-322: the panel says Wolves; the button renames bets, legs, planned and skipped bets, the watched mark stays, Ctrl+Z undoes it all', async ({ page, request, tag }) => {
  // its button changes every bet listed
  test.skip(!!process.env.E2E_BASE_URL, 'never on the live site: it would change real bets');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1880, height: 900 });
  const game = 'Blazers vs Timberwolves';
  const old = await createBet(request, { book: tag, betText: `${tag} Timberwolves ML`, stake: 25, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game, market: 'Moneyline', selection: `${tag} Timberwolves ML`, odds: 2 }] });
  const other = await createBet(request, { book: tag, betText: `${tag} Suns ML`, placedDate: DAY, gameDate: DAY });
  const skip = (): Promise<SkippedBet | undefined> => request.get('/api/units').then((r) => r.json()).then((u: { skippedBets: SkippedBet[] }) => u.skippedBets.find((s) => s.id === `${tag}-s`));
  try {
    await plan(request, `${tag} Timberwolves -4.5`, DAY, tag);
    const put = await request.put('/api/skipped-bets', { data: { id: `${tag}-s`, why: 'Odds melted', result: 'pending', bet: { stake: 40, odds: 2, money: 'hypothetical', placedDate: DAY, gameDate: DAY, betText: `${tag} Timberwolves over`, legs: [{ sport: 'NBA', game, selection: `${tag} Timberwolves over`, odds: 2 }] } } });
    expect(put.ok(), await put.text()).toBe(true);
    await request.put('/api/watched', { data: { [KEY]: true } });

    await page.goto('/');
    // a game with no bet has the app's own name for the team
    const fresh = page.getByTestId('rail-game').filter({ hasText: 'Nuggets' });
    await expect(fresh).toContainText('Wolves');
    await expect(fresh).not.toContainText('Timberwolves');
    const row = page.locator(`tr[data-bet-id="${old.id}"]`);
    await expect(row).toContainText('Timberwolves');
    await expect(row.getByTestId('watched-mark')).toHaveCount(1);

    // a form offers the new name only
    await page.getByRole('button', { name: 'Full form' }).click();
    const form = page.getByRole('dialog', { name: 'New bet' });
    await form.getByLabel('Game', { exact: true }).fill('wolves');
    await expect(page.getByRole('option').filter({ hasText: 'Wolves' })).toHaveText(['Blazers @ Wolves']);
    await form.getByLabel('Game', { exact: true }).fill('');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();

    await page.goto('/analytics');
    await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
    const box = page.getByTestId('fix-wolves');
    await box.getByRole('button', { name: 'Fix old bets: Timberwolves (3)' }).click();
    await expect(box.getByTestId('fix-wolves-row')).toHaveCount(3);
    await expect(box.getByTestId('fix-wolves-row').first()).toContainText(`${tag} Wolves ML · Blazers vs Wolves`);
    if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}-322.png` });
    // nothing changed by looking
    expect((await betsTagged(request, tag)).find((b) => b.id === old.id)!.betText).toBe(`${tag} Timberwolves ML`);
    await box.getByRole('button', { name: 'Write Wolves in all 3' }).click();
    await expect(box).toHaveCount(0);
    await saved(page);
    const now = async (id: string) => (await betsTagged(request, tag)).find((b) => b.id === id)!;
    expect(await now(old.id)).toMatchObject({ betText: `${tag} Wolves ML`, stake: 25, legs: [{ game: 'Blazers vs Wolves', selection: `${tag} Wolves ML`, market: 'Moneyline' }] });
    expect((await now(other.id)).updatedAt).toBe(other.updatedAt);
    expect((await plansOf(request, tag))[0]!.selection).toBe(`${tag} Wolves -4.5`);
    expect((await skip())!.bet).toMatchObject({ betText: `${tag} Wolves over`, stake: 40, legs: [{ game: 'Blazers vs Wolves' }] });

    // one step takes it all back
    await page.keyboard.press('Control+z');
    await expect(box.getByRole('button', { name: 'Fix old bets: Timberwolves (3)' })).toBeVisible();
    await saved(page);
    expect((await now(old.id)).legs[0]!.game).toBe(game);
    expect((await plansOf(request, tag))[0]!.selection).toBe(`${tag} Timberwolves -4.5`);
    expect((await skip())!.bet.betText).toBe(`${tag} Timberwolves over`);
    if (!(await box.getByTestId('fix-wolves-row').count())) await box.getByRole('button', { name: /^Fix old bets/ }).click();
    await box.getByRole('button', { name: 'Write Wolves in all 3' }).click();
    await expect(box).toHaveCount(0);

    await page.goto('/');
    await expect(row).toContainText(/Wolves/);
    await expect(row).not.toContainText('Timberwolves');
    await expect(row.getByTestId('watched-mark')).toHaveCount(1);
  } finally {
    await saved(page);
    await clearPlans(request, tag);
    await request.put('/api/watched', { data: { [KEY]: null } });
  }
});
