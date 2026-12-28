// BT-266: "Bet text" writes itself from the legs until another text is typed.
import { betsTagged, expect, saved, test } from './helpers';

test('BT-266: three legs write the text; typed over it stays; emptied it is back; an edit follows the legs', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  await form.getByRole('button', { name: '+ Add leg' }).click();
  for (const [i, s] of [`${tag} Chelsea G`, 'Rockets ML', 'Grizzlies ML'].entries()) {
    await form.getByLabel(`Leg ${i + 1} selection`).fill(s);
    await form.getByLabel(`Leg ${i + 1} odds`).fill('1.5');
  }
  const text = form.getByRole('combobox', { name: 'Bet text' });
  await expect(text).toHaveValue(`${tag} Chelsea G + Rockets ML + Grizzlies ML`);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-266.png` });
  await text.fill('my own');
  await form.getByLabel('Leg 3 selection').fill('Suns ML');
  await expect(text).toHaveValue('my own');
  // emptied: nothing jumps in while he may be typing another
  await text.fill('');
  await expect(text).toHaveValue('');
  await text.blur();
  await expect(text).toHaveValue(`${tag} Chelsea G + Rockets ML + Suns ML`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.betText)).toEqual([`${tag} Chelsea G + Rockets ML + Suns ML`]);

  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.getByTestId('bet-row').filter({ hasText: tag });
  await row.hover();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit bet' });
  await edit.getByLabel('Leg 3 selection').fill('Kings ML');
  await expect(edit.getByRole('combobox', { name: 'Bet text' })).toHaveValue(`${tag} Chelsea G + Rockets ML + Kings ML`);
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.betText).toBe(`${tag} Chelsea G + Rockets ML + Kings ML`);
});
