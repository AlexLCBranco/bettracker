// BT-110: "OBJECTIVELY HORRIBLE COACHING DECISION" is always offered; picking it puts the cursor in its why box, and
// hovering the chip shows the why. A label without a why has no mark.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-110: add the coaching label with a why, hover the chip, the why shows; no why, no mark', async ({ page, request, tag }) => {
  const s = await createBet(request, { betText: `${tag} why`, legs: [{ sport: 'Tennis', market: 'Sets', selection: `${tag} why`, odds: 2 }] });
  const plain = await createBet(request, { betText: `${tag} plain`, label: 'OBJECTIVELY HORRIBLE COACHING DECISION', legs: [{ selection: `${tag} plain`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-bet-id="${s.id}"]`);

  // a label with no why: no mark
  const plainRow = page.locator(`[data-bet-id="${plain.id}"]`);
  await expect(plainRow.getByTestId('label-chip')).toHaveText('OBJECTIVELY HORRIBLE COACHING DECISION');
  await expect(plainRow.getByTestId('label-why-mark')).toHaveCount(0);

  // the T editor: type "#" and pick the label (offered on a tennis bet too); the cursor goes to the why box
  await row.hover();
  await row.getByRole('button', { name: 'Label and actual result' }).click();
  const line = page.getByLabel('Actual result and label');
  await line.fill('#coach');
  const option = page.getByRole('option', { name: '#OBJECTIVELY HORRIBLE COACHING DECISION', exact: true });
  await expect(option).toBeVisible();
  await line.press('ArrowDown');
  await line.press('Enter');
  const why = page.getByLabel('Label why');
  await expect(why).toBeFocused();
  await why.fill('pulled the starters up 4 with 2 min left');
  await why.press('Enter');
  await expect(page.getByTestId('annotator')).toHaveCount(0);
  await saved(page);
  await expect.poll(async () => (await betsTagged(request, tag)).find((b) => b.id === s.id)?.labelWhy).toBe('pulled the starters up 4 with 2 min left');

  // the chip: red, with a mark; hovering it shows the why
  const chip = row.getByTestId('label-chip');
  await expect(chip).toHaveText('OBJECTIVELY HORRIBLE COACHING DECISION');
  await expect(chip).toHaveAttribute('data-tone', 'negative');
  await expect(row.getByTestId('label-why-mark')).toBeVisible();
  // the mark and the hidden why change no row's height: same label, with and without a why
  expect((await row.boundingBox())!.height).toBe((await plainRow.boundingBox())!.height);
  const tip = row.getByTestId('label-why-text');
  await expect(tip).toBeHidden();
  await chip.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText('pulled the starters up 4 with 2 min left');
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  // keyboard focus shows it too
  await chip.focus();
  await expect(tip).toBeVisible();
});
