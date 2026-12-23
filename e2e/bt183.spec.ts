// BT-183: a pick from the whiteboard's Angle card on the Planned tab, and the bet placed from it.
import { betsTagged, expect, saved, test } from './helpers';
import { clearPlans } from './plans';

const board = 'https://gauntlet-home.vercel.app/?game=0022600400';
test.afterEach(async ({ request, tag }) => clearPlans(request, tag));

test('the pick shows its reason and BOARD link, "Place" fills game and confidence, the bet keeps the angle', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  const res = await request.post('/api/planned', { data: { date: '2099-01-10', selection: `${tag} Lakers ML`, game: 'Suns @ Lakers', reason: 'Suns on a B2B', choice: 'Both', confidence: 4, board } });
  expect(res.status(), await res.text()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  await page.goto('/?tab=planned');
  const row = page.getByTestId('planned-bet').filter({ hasText: tag });
  await expect(row.getByTestId('planned-reason')).toHaveText('Suns @ Lakers · Both · Suns on a B2B');
  await expect(row.getByRole('link')).toHaveAttribute('href', board);
  await expect(row.getByRole('link')).toHaveText('BOARD');
  await expect(row.getByTestId('confidence')).toHaveText('4/5');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-183a.png` });

  await row.getByRole('button', { name: 'Place', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await expect(dialog.getByLabel('Game', { exact: true })).toHaveValue('Suns @ Lakers');
  await expect(dialog.getByRole('button', { name: 'Confidence 4' })).toHaveAttribute('aria-pressed', 'true');
  // as a combination, the pick is its first leg
  await dialog.getByLabel('Type').selectOption('combination');
  await expect(dialog.getByLabel('Leg 1 selection')).toHaveValue(`${tag} Lakers ML`);
  await expect(dialog.getByLabel('Leg 1 game')).toHaveValue('Suns @ Lakers');
  await dialog.getByLabel('Type').selectOption('solo');
  await dialog.getByLabel('Stake').fill('10');
  await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await saved(page);
  const [bet] = await betsTagged(request, tag);
  expect(bet).toMatchObject({ type: 'solo', confidence: 4, angle: { pick: id, reason: 'Suns on a B2B', choice: 'Both', board } });
  expect(await (await request.get(`/api/planned?pick=${id}`)).json()).toMatchObject({ state: 'placed', bets: [{ id: bet!.id, result: 'pending' }] });

  await page.goto(`/?tab=open&sel=${encodeURIComponent(`bet:${bet!.id}`)}`);
  await page.locator(`tr[data-key="bet:${bet!.id}"]`).locator('[data-col=profit]').click();
  const angle = page.getByTestId('rail-bet').getByTestId('bet-angle');
  await expect(angle).toContainText('Angle · Both · Suns on a B2B');
  await expect(angle.getByRole('link')).toHaveAttribute('href', board);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-183b.png` });
});
