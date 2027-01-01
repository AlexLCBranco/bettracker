// BT-369: in the panel's list the "2 bets" chip has its own column after the scores, at every width of the panel.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const schedule = { teams: [], games: [['0022600005', DAY, 'POR', 'MIN', `${DAY}T23:30:00Z`, 'ESPN', '118-110']] };
const teams = { 0: { name: 'Ipswich Town', short: 'Ipswich', abbr: 'IPS' }, 1: { name: 'Chelsea', short: 'Chelsea', abbr: 'CHE' } };
const snapshot = { teams, clubs: [{ id: '0' }, { id: '1' }], comps: { 'eng.1': { name: 'Premier League', code: 'PL', kind: 'league' } }, matches: [{ id: '900', t: `${DAY}T18:00Z`, h: '0', a: '1', c: 'eng.1', st: 'post', hs: 0, as: 4 }] };

for (const [width, words] of [[1815, false], [1920, true]] as const)
  test(`BT-369: score, chip and eyes meet nowhere at ${width}`, async ({ page, request, tag }) => {
    test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
    await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
    await page.route('**/football/data/snapshot.json', (r) => r.fulfill({ json: snapshot }));
    await page.clock.setFixedTime(new Date('2026-10-23T15:00:00-03:00'));
    await page.setViewportSize({ width, height: 870 });
    for (const [sport, game, n] of [['Football', 'Ipswich x Chelsea', 2], ['NBA', 'Trail Blazers @ Wolves', 12]] as const)
      for (let i = 0; i < n; i++) await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport, game, selection: `${tag} ${sport} ${i}`, odds: 2 }] });
    await page.goto('/');
    await page.getByTestId('day-rail').getByLabel('Day before').click();
    await expect(page.getByTestId('rail-score')).toHaveCount(2);
    if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-369-${width}.png` });
    for (const n of [2, 12]) {
      const chip = page.getByTestId('rail-game-bets').filter({ hasText: `${n} bets` }).filter({ hasNotText: n === 2 ? '12' : 'x' });
      const row = page.getByTestId('rail-games').locator('li').filter({ has: chip });
      const boxes: { id: string; x: number; width: number }[] = [];
      for (const id of ['rail-time', 'rail-team', 'club-squares', 'rail-score', 'rail-game-bets', 'watch-buttons']) {
        const at = row.getByTestId(id).first();
        if (await at.count()) boxes.push({ id, ...(await at.boundingBox())! });
      }
      expect(boxes.length).toBe(n === 2 ? 6 : 5);
      boxes.forEach((b, i) => i && expect(boxes[i - 1]!.x + boxes[i - 1]!.width, `${boxes[i - 1]!.id} and ${b.id}`).toBeLessThanOrEqual(b.x));
      expect((await chip.innerText()).trim()).toBe(words ? `${n} bets` : String(n));
      expect(await chip.locator('i').isVisible()).toBe(!words);
      await expect(chip.locator('i')).toHaveAttribute('title', `${n} bets`);
    }
  });
