// BT-234: Combination opens with two empty leg rows; back on Solo they are gone, a typed one is kept.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-234: two rows on Combination, gone on Solo, a typed leg is kept, empty rows are not saved', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const d = page.getByRole('dialog', { name: 'New bet' });
  const type = d.getByLabel('Type', { exact: true });
  await type.selectOption('solo');
  await expect(d.getByTestId('leg-row')).toHaveCount(0);
  await type.selectOption('combination');
  await expect(d.getByTestId('leg-row')).toHaveCount(2);
  await expect(d.getByTestId('no-legs-solo')).toBeVisible();
  await type.selectOption('solo');
  await expect(d.getByTestId('solo-has-legs')).toHaveCount(0);
  await type.selectOption('combination');
  await expect(d.getByTestId('leg-row')).toHaveCount(2);

  await d.getByLabel('Leg 2 selection').fill(`${tag} Lakers ML`);
  await expect(d.getByTestId('one-leg')).toBeVisible();
  await type.selectOption('solo');
  await expect(d.getByTestId('solo-has-legs')).toContainText(`${tag} Lakers ML`);
  await type.selectOption('combination');
  await expect(d.getByTestId('leg-row')).toHaveCount(2);
  await expect(d.getByLabel('Leg 1 selection')).toHaveValue(`${tag} Lakers ML`);

  // a third row left empty does not stop the odds, and is not saved
  await d.getByRole('button', { name: '+ Add leg' }).click();
  await d.getByLabel('Leg 1 odds').fill('1.5');
  await d.getByLabel('Leg 2 selection').fill(`${tag} Celtics ML`);
  await d.getByLabel('Leg 2 odds').fill('2');
  await expect(d.getByLabel('Odds', { exact: true })).toHaveValue('3');
  await d.getByLabel('Stake').fill('10');
  await d.getByLabel('Placed date').fill('01/01/2000');
  await d.getByLabel('Game date').fill('01/01/2000');
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toHaveCount(0);
  await saved(page);
  const [b] = await betsTagged(request, tag);
  expect(b).toMatchObject({ type: 'combination', odds: 3 });
  expect(b!.legs.map((l) => l.selection)).toEqual([`${tag} Lakers ML`, `${tag} Celtics ML`]);
});

test('BT-234: Add ladder rung has the two rows too', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} first`, result: 'won', rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.goto('/ladders');
  await page.locator(`tr[data-key="rollover:${tag}-l"]`).getByTestId('next-rung').click();
  const d = page.getByRole('dialog', { name: 'Add ladder rung' });
  await d.getByLabel('Type', { exact: true }).selectOption('solo');
  await d.getByLabel('Type', { exact: true }).selectOption('combination');
  await expect(d.getByTestId('leg-row')).toHaveCount(2);
});
