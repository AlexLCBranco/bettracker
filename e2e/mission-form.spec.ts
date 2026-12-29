// The mission window: what was typed is not lost by a click beside it.
import { createBet, expect, saved, test } from './helpers';

test('the mission window keeps what was typed on a click outside, and asks on Esc and Cancel', async ({ page, tag }) => {
  const form = page.getByRole('dialog', { name: 'New mission' });
  const outside = () => page.mouse.click(5, 450);
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  // nothing typed: it just closes
  await outside();
  await expect(form).toBeHidden();

  await page.getByRole('button', { name: 'New mission' }).click();
  await form.getByLabel('What to do').fill(`${tag} mine`);
  await outside();
  await expect(form.getByLabel('What to do')).toHaveValue(`${tag} mine`);

  const asked: string[] = [];
  let answer = false;
  page.on('dialog', (d) => {
    asked.push(d.message());
    void (answer ? d.accept() : d.dismiss());
  });
  await page.keyboard.press('Escape');
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form.getByLabel('What to do')).toHaveValue(`${tag} mine`);
  expect(asked).toEqual(['Throw away what you typed?', 'Throw away what you typed?']);
  answer = true;
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toBeHidden();
});

test('"What to do" writes itself from the boxes, and what is typed in it fills them', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} b`, book: tag, legs: [{ sport: 'NBA', game: '', market: '', selection: `${tag} b`, odds: 2 }] });
  const form = page.getByRole('dialog', { name: 'New mission' });
  const [task, target, reward] = [form.getByLabel('What to do'), form.getByLabel('Target', { exact: true }), form.getByLabel('Reward', { exact: true })];
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  await form.getByLabel('Book').fill(tag);

  // boxes → text
  await form.getByLabel('Bets that count').selectOption('hypothetical');
  await reward.fill('1000');
  await target.fill('2000');
  await expect(task).toHaveValue('bet H$ 2000 on any sport for a H$ 1000 bonus');
  await form.getByLabel('Minimum total odds').fill('1,8');
  await expect(task).toHaveValue('bet H$ 2000 on any sport, odds 1.80+, for a H$ 1000 bonus');

  // text → boxes, from a phrasing
  await form.getByRole('button', { name: 'Phrasings' }).click();
  await form.getByTestId('mission-phrasings').getByRole('button', { name: /^win 3 bets/ }).click();
  await expect(form.getByLabel('Target type')).toHaveValue('won');
  await expect(target).toHaveValue('3');
  await expect(reward).toHaveValue('1000');
  await page.keyboard.press('Escape');
  await expect(form.getByTestId('mission-phrasings')).toHaveCount(0);

  // typed whole, with a word it does not know
  await task.fill('bet R$ 150 on NBA, odds 1.60+, on ice, for a R$ 30 bonus');
  await expect(target).toHaveValue('150');
  await expect(form.getByLabel('Target type')).toHaveValue('stake');
  await expect(form.getByLabel('Bets that count')).toHaveValue('real');
  await expect(form.getByLabel('Sport')).toHaveValue('NBA');
  await expect(form.getByLabel('Minimum total odds')).toHaveValue('1.6');
  await expect(reward).toHaveValue('30');
  await expect(form.getByTestId('mission-read')).toContainText('Not understood: ice');
  if (process.env.SHOT) {
    await form.getByRole('button', { name: 'Phrasings' }).click();
    await page.screenshot({ path: `${process.env.SHOT}-text.png` });
  }

  // emptied and left: it writes itself again, and is saved like that
  await task.fill('');
  await form.getByLabel('Book').click();
  await reward.fill('20');
  await target.fill('50');
  await expect(task).toHaveValue(/^bet R\$ 50 on .* for a R\$ 20 bonus$/);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const m = page.getByTestId('mission').filter({ hasText: tag });
  await expect(m).toContainText(/bet R\$ 50 on .* for a R\$ 20 bonus/);
  await m.getByRole('button', { name: 'Edit mission' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit mission' });
  await edit.getByLabel('Target', { exact: true }).fill('70');
  await expect(edit.getByLabel('What to do')).toHaveValue(/^bet R\$ 70 on /);
});

test('an empty condition says that anything counts, never a number that looks typed', async ({ page }) => {
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  const boxes = page.getByRole('dialog', { name: 'New mission' }).getByRole('group', { name: 'Conditions' }).locator('input:not([type=checkbox])');
  expect(await boxes.evaluateAll((all) => all.map((x) => (x as HTMLInputElement).placeholder))).toEqual(['Any sport', 'Any league', 'Any market', 'Any game', 'Any date', 'No minimum', 'Any stake', 'No minimum', 'No minimum']);
  // whole, not cut
  for (const box of await boxes.all()) expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});
