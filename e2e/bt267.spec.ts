// BT-267: the whole bet's "Part of game" comes from its legs; Analytics counts a mixed bet's legs; old bets are fixed with one button.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-267: the row under Bet text follows the legs and is not clicked', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  for (const [i, s] of [`${tag} Shai 12`, 'Jokic 5 ast'].entries()) {
    await form.getByLabel(`Leg ${i + 1} selection`).fill(s);
    await form.getByLabel(`Leg ${i + 1} odds`).fill('1.5');
  }
  const whole = form.getByRole('group', { name: 'Part of game', exact: true });
  const leg = (n: number, part: string) => form.getByRole('group', { name: `Leg ${n} part of game` }).getByRole('button', { name: part, exact: true }).click();
  await expect(whole).toContainText('from the legs');
  await expect(whole.getByRole('button', { name: 'Full game' })).toHaveAttribute('aria-pressed', 'true');
  await expect(whole.getByRole('button', { name: '4Q' })).toBeDisabled();
  await leg(2, '4Q');
  await expect(whole).toContainText('Mixed: Full game · 4Q');
  await expect(whole.getByRole('button')).toHaveCount(0);
  if (process.env.SHOT) await (await whole.elementHandle())!.scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${process.env.SHOT}-267.png` }));
  await leg(1, '4Q');
  await expect(whole.getByRole('button', { name: '4Q' })).toHaveAttribute('aria-pressed', 'true');
  await expect(form.getByTestId('ot-from-legs')).toContainText('No OT');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ part: '4q', situation: 'live', legs: [{ part: '4q' }, { part: '4q' }] });
});

test('BT-267: "Use the legs\' part" fixes the old bets in one undo step', async ({ page, request, tag }) => {
  // its button changes every bet listed
  test.skip(!!process.env.E2E_BASE_URL, 'never on the live site: it would change real bets');
  await createBet(request, { type: 'combination', betText: `${tag} old`, odds: 4, part: '2h', situation: 'live', legs: [{ selection: 'a', part: '4q' }, { selection: 'b', part: '4q' }] });
  await createBet(request, { type: 'combination', betText: `${tag} mixed`, odds: 4, legs: [{ selection: 'a', part: '4q' }, { selection: 'b' }] });
  await page.goto('/analytics');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
  await expect(page.getByTestId('mixed-note')).toBeVisible();
  const box = page.getByTestId('fix-legs');
  await box.getByRole('button', { name: /^Fix old bets: legs/ }).click();
  await expect(box.getByTestId('fix-legs-row').filter({ hasText: tag })).toHaveText([/2H → 4Q/]);
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}-267b.png` });
  const now = async () => (await betsTagged(request, tag)).find((b) => b.betText.includes('old'))!.part;
  await box.getByRole('button', { name: "Use the legs' part" }).click();
  await expect(box).toHaveCount(0);
  await saved(page);
  expect(await now()).toBe('4q');
  await page.keyboard.press('Control+z');
  await expect(box.getByTestId('fix-legs-row').filter({ hasText: tag })).toHaveCount(1);
  await saved(page);
  expect(await now()).toBe('2h');
});
