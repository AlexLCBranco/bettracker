// BT-301: a League box on a pick, filled in from My Slate when sure, and a mission that counts one league only.
import { betsTagged, createBet, expect, newMission, saved, test } from './helpers';

const DAY = '2026-10-22';
const team = (name: string) => ({ name: `${name} FC`, short: name, abbr: name.slice(0, 3).toUpperCase() });
const snapshot = { teams: { 1: team('Arsenal'), 2: team('Chelsea') }, comps: { 'eng.1': { name: 'Premier League' } }, matches: [{ id: '900001', t: `${DAY}T18:00Z`, h: '1', a: '2', c: 'eng.1' }] };

test('BT-301: a Premier League mission counts the bets with that league only', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'its stars and its day are not the live ones');
  await page.route('**/football/data/snapshot.json', (r) => r.fulfill({ json: snapshot }));
  await page.addInitScript(() => localStorage.setItem('fk:picks:v1', '["900001"]'));
  await page.clock.setFixedTime(new Date(`${DAY}T12:00:00-03:00`));
  const m = await newMission(page, tag, '50', async (form) => {
    await form.getByLabel('League').fill('Premier League');
    await form.getByLabel('What to do').click();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-301.png` });
  });
  await expect(m).toContainText('Only: Premier League');
  await createBet(request, { betText: `${tag} no league`, book: tag, legs: [{ sport: 'Football', game: 'Arsenal x Chelsea', selection: 'Arsenal', odds: 2 }] });

  // a Solo: the league comes with the game
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Stake', { exact: true }).fill('20');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Sport', { exact: true }).fill('Football');
  await form.getByLabel('Game', { exact: true }).fill('Chelsea x Arsenal');
  await form.getByLabel('Bet text').fill(`${tag} solo`);
  await expect(form.getByLabel('League')).toHaveValue('Premier League');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-301-solo.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);

  // a combination: typed on each leg
  await page.getByRole('button', { name: 'Full form' }).click();
  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  await form.getByLabel('Stake', { exact: true }).fill('15');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  for (const n of [1, 2]) {
    await form.getByLabel(`Leg ${n} sport`).fill('Football');
    await form.getByLabel(`Leg ${n} selection`).fill(`${tag} pick ${n}`);
    await form.getByLabel(`Leg ${n} odds`).fill('2');
    await form.getByLabel(`Leg ${n} league`).fill('Premier League');
  }
  await form.getByLabel('Leg 2 odds').click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-301-legs.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.legs.map((l) => l.league ?? '').join()).sort()).toEqual(['', 'Premier League', 'Premier League,Premier League']);

  await page.goto('/missions');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s35,00 of R\$\s50,00/);
});

test('BT-301: one League box for a dutch', async ({ page, request, tag }) => {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  for (const n of [1, 2]) {
    await page.getByLabel(`Selection ${n} name`).fill(`${tag} side ${n}`);
    await page.getByLabel(`Selection ${n} odds`).fill('3');
  }
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const log = page.getByRole('dialog', { name: 'Log dutch' });
  await log.getByLabel('Placed date').fill('01/01/2000');
  await log.getByLabel('Game date').fill('01/01/2000');
  await log.getByLabel('League').fill('LaLiga');
  await log.getByLabel('Placed date').click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-301-dutch.png` });
  await log.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(log).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.legs[0]!.league)).toEqual(['LaLiga', 'LaLiga']);
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByTestId('dutch-row').getByRole('button', { name: 'Edit dutch' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit dutch' }).getByLabel('League')).toHaveValue('LaLiga');
});
