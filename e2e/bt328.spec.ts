// BT-328: a solo's bet text follows its selection, and League is filled in by the game.
import { betsTagged, expect, saved, test } from './helpers';

const DAY = '2026-12-29';
const schedule = { teams: [], games: [['0022600005', DAY, 'IND', 'LAC', `${DAY}T23:30:00Z`]] };
const team = (name: string) => ({ name: `${name} FC`, short: name, abbr: name.slice(0, 3).toUpperCase() });
const football = { teams: { 1: team('Arsenal'), 2: team('Chelsea') }, comps: { 'eng.1': { name: 'Premier League' } }, matches: [{ id: '900001', t: `${DAY}T18:00Z`, h: '1', a: '2', c: 'eng.1' }] };

test('BT-328: both boxes fill for an NBA solo; an unknown game leaves League empty; a football match needs no star', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  let asked = 0;
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.route('**/football/data/snapshot.json', (r) => (asked++, r.fulfill({ json: football })));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  const box = (name: string) => form.getByLabel(name, { exact: true });
  const text = form.getByRole('combobox', { name: 'Bet text' });
  await box('Stake').fill('10');
  await box('Odds').fill('2');
  await box('Sport').fill('NBA');
  await box('Game').fill('Pacers @ Lakers');
  await box('Selection').fill(`${tag} Siakam 4 4q pts`);
  await expect(text).toHaveValue(`${tag} Siakam 4 4q pts`);
  await expect(form.getByText('Bet text (from the selection, until you type your own)')).toBeVisible();
  await expect(box('League')).toHaveValue('');
  await box('Game').fill('Pacers @ Clippers');
  await expect(box('League')).toHaveValue('NBA');
  await box('Selection').fill(`${tag} Siakam 5 4q pts`);
  await expect(text).toHaveValue(`${tag} Siakam 5 4q pts`);
  await box('Stake').click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-328.png` });
  expect(asked).toBe(0);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => [b.betText, b.legs[0]!.league])).toEqual([[`${tag} Siakam 5 4q pts`, 'NBA']]);

  await page.getByRole('button', { name: 'Full form' }).click();
  await box('Sport').fill('Football');
  await box('Game').fill('Chelsea x Arsenal');
  await expect(box('League')).toHaveValue('Premier League');
  await box('Selection').fill('Chelsea');
  await text.fill('my own');
  await box('Selection').fill('Arsenal');
  await expect(text).toHaveValue('my own');
  // emptied by hand it stays empty
  await box('League').fill('');
  await box('Game').fill('Arsenal x Chelsea');
  await expect(box('League')).toHaveValue('');
  expect(asked).toBe(1);
});
