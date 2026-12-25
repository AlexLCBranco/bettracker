// BT-216: UNDENIABLE BULLSHIT opens a box of reasons; they are saved with the bet and shown on hovering the chip.
// "Blowout" is a label like any other, on a dutch as a whole too.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-216: pick UNDENIABLE BULLSHIT, tick two reasons and type one, reload: they are there', async ({ page, request, tag }) => {
  const s = await createBet(request, { betText: `${tag} bs`, result: 'lost', legs: [{ sport: 'Tennis', market: 'Sets', selection: `${tag} bs`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-bet-id="${s.id}"]`);
  const open = async () => {
    await row.hover();
    await row.getByRole('button', { name: 'Label and actual result' }).click();
  };
  await open();
  await expect(page.getByTestId('label-reasons')).toHaveCount(0);
  await page.getByLabel('Actual result and label').fill('#undeni');
  await page.getByRole('option', { name: '#UNDENIABLE BULLSHIT', exact: true }).click();
  const box = page.getByTestId('label-reasons');
  await expect(box.getByRole('checkbox')).toHaveCount(3);
  await box.getByLabel('Foul trouble').check();
  await box.getByLabel('Unexpected blowout').check();
  await box.getByLabel('Another reason').fill(`${tag} rim`);
  await box.getByLabel('Another reason').press('Enter');
  await expect(box.getByLabel(`${tag} rim`)).toBeChecked();
  await page.getByTestId('annotator').getByRole('button', { name: 'Save' }).click();
  await saved(page);
  await expect.poll(async () => (await betsTagged(request, tag)).find((b) => b.id === s.id)?.labelReasons).toEqual(['Foul trouble', 'Unexpected blowout', `${tag} rim`]);

  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  const chip = row.getByTestId('label-chip');
  await expect(chip).toHaveText('UNDENIABLE BULLSHIT');
  await expect(chip).toHaveAttribute('data-tone', 'negative');
  await chip.hover();
  await expect(row.getByTestId('label-why-text')).toHaveText(`Foul trouble · Unexpected blowout · ${tag} rim`);
  await open();
  await expect(box.getByLabel('Foul trouble')).toBeChecked();
  await expect(box.getByLabel('Unexpected blowout')).toBeChecked();
  await expect(box.getByLabel('Shockingly bad field goal percentage')).not.toBeChecked();
});

test('BT-216: "Blowout", then UNDENIABLE BULLSHIT with a reason, on a dutch as a whole', async ({ page, request, tag }) => {
  const dutchId = `${tag}-d`;
  for (const n of ['A', 'B']) await createBet(request, { dutchId, result: 'lost', betText: `${tag} ${n}`, legs: [{ sport: 'NBA', market: 'pts', selection: `${tag} ${n}`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-dutch-id="${dutchId}"]`).first();
  const pick = async (label: string, reason?: string) => {
    await row.hover();
    await row.getByRole('button', { name: 'Label and actual result' }).first().click();
    const form = page.getByTestId('annotator');
    await form.getByLabel('Label', { exact: true }).fill(label.slice(0, 5));
    await form.getByRole('option', { name: label, exact: true }).click();
    if (reason) await form.getByLabel(reason).check();
    await form.getByRole('button', { name: 'Save' }).click();
    await saved(page);
  };
  await pick('Blowout');
  await expect(row.getByTestId('label-chip')).toHaveText('Blowout');
  await pick('UNDENIABLE BULLSHIT', 'Foul trouble');
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(row.getByTestId('label-chip')).toHaveText('UNDENIABLE BULLSHIT');
  await row.getByTestId('label-chip').hover();
  await expect(row.getByTestId('label-why-text')).toHaveText('Foul trouble');
  // the splits' own labels are not touched
  expect((await betsTagged(request, tag)).map((b) => b.label)).toEqual(['', '']);
});
