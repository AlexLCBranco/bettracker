// BT-260: several banked bets ticked in the odds box's list get the same next bet with one save, and one Ctrl+Z.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const rid = (tag: string, s: string) => `${tag}-${s}`.replace(/[^A-Za-z0-9_-]/g, '');

test('BT-260: two banked bets ticked, one save adds the leg to both, Ctrl+Z takes both off', async ({ page, request, tag }) => {
  const shot = (s: string, over: object) => createBet(request, { betText: `${tag} ${s}`, result: 'won', rolloverId: rid(tag, s), banked: true, placedDate: '2000-01-02', gameDate: '2000-01-02', ...over });
  const a = await shot('a', { stake: 100, odds: 1.55, money: 'real' });
  const b = await shot('b', { stake: 50, odds: 1.3, money: 'hypothetical' });
  const c = await shot('c', { stake: 80, odds: 1.4, money: 'real' });
  await page.goto('/');
  await page.getByTestId('odds-box').fill('1.2');
  await page.getByTestId('odds-bank').click();
  const list = page.getByTestId('odds-bank-list');
  await expect(list.getByTestId('odds-bank-many')).toHaveCount(0);
  await list.getByLabel(`Tick ${tag} a`).check();
  await expect(list.getByTestId('odds-bank-many')).toHaveText('Add to 1 banked bet');
  // BT-320: a click on the line's name ticks it too, and opens nothing
  await list.getByText(`${tag} b`, { exact: true }).click();
  await expect(list.getByLabel(`Tick ${tag} b`)).toBeChecked();
  await expect(page.getByRole('dialog', { name: /^Add (rollover|to)/ }).filter({ has: page.getByLabel('Bet text') })).toHaveCount(0);
  await list.getByLabel(`Tick ${tag} c`).check();
  await list.getByLabel(`Tick ${tag} c`).uncheck();
  await page.screenshot({ path: 'test-results/bt260-list.png' });
  await list.getByTestId('odds-bank-many').click();

  const form = page.getByRole('dialog', { name: 'Add to 2 banked bets' });
  await expect(form).toBeVisible();
  const line = (x: typeof a) => form.locator(`[data-testid=many-shot][data-rollover-id="${x.rolloverId}"]`);
  await expect(form.getByTestId('many-shot')).toHaveCount(2);
  await expect(line(a).getByTestId('many-stake')).toHaveText(/^R\$\s155,00$/);
  await expect(line(a).getByTestId('whatif-odds')).toHaveText('1.86');
  await expect(line(b).getByTestId('many-stake')).toHaveText(/^H\$\s65,00$/);
  await expect(line(b).getByTestId('whatif-odds')).toHaveText('1.56');
  // the list follows the odds
  await form.getByLabel('Odds', { exact: true }).fill('1.3');
  await expect(line(b).getByTestId('whatif-odds')).toHaveText('1.69');
  await form.getByLabel('Bet text').fill(`${tag} closer`);
  // a no brainer: it is said already where every copy goes
  await form.getByLabel('No brainer', { exact: true }).check();
  await expect(form.getByTestId('second-line')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/bt260-form.png' });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Added to 2 banked bets').first()).toBeVisible();
  await expect(page.getByTestId('second-copy')).toHaveCount(0);
  await saved(page);
  const made = (await betsTagged(request, tag)).filter((x) => x.betText === `${tag} closer`);
  expect(made).toHaveLength(2);
  expect(made.find((x) => x.rolloverId === a.rolloverId)).toMatchObject({ stake: 155, odds: 1.3, money: 'real', result: 'pending' });
  expect(made.find((x) => x.rolloverId === b.rolloverId)).toMatchObject({ stake: 65, odds: 1.3, money: 'hypothetical', result: 'pending' });
  expect(made.every((x) => !x.pair)).toBe(true);

  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await betsTagged(request, tag)).map((x) => x.id).sort()).toEqual([a.id, b.id, c.id].sort());
});
