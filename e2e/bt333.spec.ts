// BT-333: a pick's "Spot": set in the form with a chip, on an old bet from its menu, on ticked rows; renamed and joined.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-333: a spot by a chip, from a row and a leg’s menu, on three ticked rows, and renamed', async ({ page, request, tag }) => {
  const [out, rest] = [`${tag} missing players`, `${tag} rested`];
  const leg = (selection: string, spot?: string) => ({ sport: 'NBA', game: 'Blazers @ Nets', market: 'Moneyline', selection: `${tag} ${selection}`, odds: 1.3, ...(spot ? { spot } : {}) });
  // twice, so it is one of the most used whatever else the database holds
  for (let i = 0; i < 2; i++) await createBet(request, { book: tag, betText: `${tag} first${i}`, legs: [leg(`first${i}`, out)] });
  await createBet(request, { book: tag, betText: `${tag} old`, legs: [leg('old')] });
  await createBet(request, { book: tag, betText: `${tag} combo`, type: 'combination', legs: [leg('Blazers ML'), leg('Rockets ML')] });
  const spots = async () => Object.fromEntries((await betsTagged(request, tag)).flatMap((b) => b.legs.map((l) => [l.selection.replace(`${tag} `, ''), l.spot ?? ''])));

  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Type', { exact: true }).selectOption('solo');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('1.5');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Selection', { exact: true }).fill(`${tag} new`);
  await form.getByTestId('spot-pick').filter({ hasText: out }).click();
  await expect(form.getByLabel('Spot', { exact: true })).toHaveValue(out);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-333-form.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await spots())['new']).toBe(out);

  // an old bet, from its row's menu: a new one typed
  await page.getByLabel('Search bets').fill(tag);
  const row = (text: string) => page.getByTestId('bet-row').filter({ hasText: `${tag} ${text}` });
  await row('old').getByTestId('bet-text').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Set spot…' }).click();
  const ask = page.getByTestId('spot-window');
  await ask.getByLabel('Spot', { exact: true }).fill(rest);
  await ask.getByRole('button', { name: 'Save' }).click();
  await expect(row('old').getByTestId('spot-chip')).toHaveText(rest);

  // one leg of a combination, from the leg's menu: its chip is on that leg
  const legRow = page.getByTestId('leg-row').filter({ hasText: 'Rockets ML' });
  if (!(await legRow.count())) await row('combo').getByRole('button', { name: /legs/i }).first().click();
  await legRow.getByTestId('bet-text').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Set spot…' }).click();
  await ask.getByTestId('spot-pick').filter({ hasText: out }).click();
  await ask.getByRole('button', { name: 'Save' }).click();
  await expect(legRow.getByTestId('spot-chip')).toHaveText(out);
  await expect(row('combo').getByTestId('spot-chip')).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-333-rows.png` });
  await saved(page);
  expect(await spots()).toMatchObject({ old: rest, 'Rockets ML': out, 'Blazers ML': '' });

  // three ticked rows, in one undo step
  await row('combo').locator('[data-col=profit]').click();
  for (const t of ['old', 'new']) await row(t).locator('[data-col=profit]').click({ modifiers: ['Control'] });
  const bar = page.getByTestId('bulk-bar');
  await expect(bar.getByTestId('bulk-count')).toHaveText('3 selected');
  await bar.getByRole('button', { name: 'Spot…' }).click();
  await bar.getByLabel('Bulk spot').fill(`${tag} third`);
  await bar.getByRole('button', { name: 'Apply' }).click();
  await expect(row('combo').getByTestId('spot-chip')).toHaveText(`${tag} third`);
  await saved(page);
  expect(await spots()).toMatchObject({ old: `${tag} third`, new: `${tag} third`, 'Rockets ML': `${tag} third`, 'Blazers ML': `${tag} third` });
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(row('old').getByTestId('spot-chip')).toHaveText(rest);
  await saved(page);
  expect(await spots()).toMatchObject({ old: rest, new: out, 'Rockets ML': out, 'Blazers ML': '' });

  // the list: one renamed to another's name joins it
  await page.goto('/settings');
  const list = page.getByTestId('spot-names');
  await list.getByRole('button', { name: `Rename ${rest}` }).click();
  await list.getByLabel(`New name for ${rest}`).fill(out.toUpperCase());
  await list.getByRole('button', { name: 'Join' }).click();
  await expect(list.getByRole('button', { name: `Rename ${rest}` })).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-333-settings.png`, fullPage: true });
  await saved(page);
  expect((await spots()).old).toBe(out);
});
