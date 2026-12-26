// BT-109: the Label box offers labels made for the bet's sport and market; an NBA moneyline gets "buzzer beater",
// which comes green.
import { betsTagged, expect, saved, test } from './helpers';

test('BT-109: a new NBA moneyline is offered "buzzer beater" in the Label box, and its chip is green', async ({ page, request, tag }) => {
  await page.goto('/');
  await expect(page.getByTestId('site-version')).toBeVisible();
  await page.keyboard.press('n');
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Stake').fill('10');
  await dialog.getByLabel('Odds', { exact: true }).fill('2');
  await dialog.getByLabel('Book').fill(`${tag} Book`);
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByLabel('Sport').fill('NBA');
  await dialog.getByLabel('Market').fill('ML');
  await dialog.getByLabel('Selection').fill(`${tag} Lakers`);
  const label = dialog.getByLabel('Label', { exact: true });
  await label.focus();
  const list = dialog.getByRole('listbox');
  await expect(list.getByRole('option', { name: 'buzzer beater', exact: true })).toBeVisible();
  await expect(list.getByRole('option', { name: 'lost in injury time', exact: true })).toHaveCount(0);
  await list.getByRole('option', { name: 'buzzer beater', exact: true }).click();
  await expect(label).toHaveValue('buzzer beater');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await saved(page);

  const [b] = await betsTagged(request, tag);
  expect(b!.label).toBe('buzzer beater');
  await page.getByLabel('Search bets').fill(tag);
  const chip = page.locator(`[data-bet-id="${b!.id}"]`).getByTestId('label-chip');
  await expect(chip).toHaveText('buzzer beater');
  await expect(chip).toHaveAttribute('data-tone', 'positive');
});
