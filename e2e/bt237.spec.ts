// BT-237: a no brainer saved as the next bet of a rollover: one copy takes the banked win, and the site asks for the other.
import { betsTagged, createBet, expect, saved, test } from './helpers';
import type { Page } from '@playwright/test';

const rid = (tag: string, s: string) => `${tag}-${s}`.replace(/[^A-Za-z0-9_-]/g, '');
const question = (page: Page) => page.getByRole('dialog', { name: 'Where does the other copy go?' });

/** The no brainer on the shot banked as `a`, saved: the question is open. */
async function addNoBrainer(page: Page, tag: string) {
  await page.goto('/?tab=banked');
  await page.getByLabel('Search bets').fill(tag);
  await page.locator(`tr[data-key="rollover:${rid(tag, 'a')}"]`).getByTestId('add-leg').click();
  const form = page.getByRole('dialog', { name: 'Add rollover leg' });
  await form.getByLabel('Odds', { exact: true }).fill('1.27');
  await form.getByLabel('Bet text').fill(`${tag} Grizzlies ML`);
  await form.getByLabel('Placed date').fill('03/01/2000');
  await form.getByLabel('Game date').fill('03/01/2000');
  await form.getByLabel('No brainer').check();
  await expect(form.getByLabel('×2: log it twice')).toBeChecked();
  await expect(form.getByTestId('second-line')).toBeVisible();
  return form;
}
const banked = async (request: Parameters<typeof createBet>[0], tag: string) => {
  await createBet(request, { betText: `${tag} Shai 30 pts`, stake: 100, odds: 1.62, result: 'won', money: 'real', rolloverId: rid(tag, 'a'), banked: true });
  await createBet(request, { betText: `${tag} Jokic 25 pts`, stake: 50, odds: 1.4, result: 'won', money: 'real', rolloverId: rid(tag, 'b'), banked: true });
};

test('in another rollover: that shot gets the second copy, with its own money', async ({ page, request, tag }, info) => {
  await banked(request, tag);
  const form = await addNoBrainer(page, tag);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(question(page)).toBeVisible();
  await page.screenshot({ path: info.outputPath('question.png') });
  // a click outside does not answer it, and the win just used is not in the list
  await page.mouse.click(5, 5);
  await expect(question(page)).toBeVisible();
  await expect(page.locator(`[data-testid=second-shot][data-rollover-id="${rid(tag, 'a')}"]`)).toHaveCount(0);
  await page.locator(`[data-testid=second-shot][data-rollover-id="${rid(tag, 'b')}"]`).click();
  await expect(question(page)).toHaveCount(0);
  await saved(page);
  const made = (await betsTagged(request, tag)).filter((b) => b.betText.includes('Grizzlies'));
  expect(made.map((b) => [b.rolloverId, b.stake, b.noBrainer]).sort()).toEqual([[rid(tag, 'a'), 162, true], [rid(tag, 'b'), 70, true]].sort());
});

test('as a solo: the rollover is there once, the solo banks if it wins', async ({ page, request, tag }) => {
  await banked(request, tag);
  const form = await addNoBrainer(page, tag);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await question(page).getByLabel('Stake of the solo').fill('25');
  await question(page).getByRole('button', { name: 'Keep it as a solo, banked if it wins' }).click();
  await expect(question(page)).toHaveCount(0);
  await saved(page);
  const made = (await betsTagged(request, tag)).filter((b) => b.betText.includes('Grizzlies'));
  expect(made.map((b) => [b.rolloverId, b.stake, !!b.bankOnWin]).sort((x, y) => Number(x[1]) - Number(y[1]))).toEqual([[null, 25, true], [rid(tag, 'a'), 162, false]]);
  // the Bets log: one rollover with it, and the solo
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(`${tag} Grizzlies`);
  await expect(page.getByTestId('rollover-row')).toHaveCount(1);
  const solo = made.find((b) => !b.rolloverId)!;
  await expect(page.locator(`tr[data-key="bet:${solo.id}"]`)).toHaveCount(1);
});

test('closed: only the first copy is saved, and it says so; unticked: no question', async ({ page, request, tag }) => {
  await banked(request, tag);
  let form = await addNoBrainer(page, tag);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(question(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question(page)).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('The second copy was not saved');
  await saved(page);
  const grizzlies = async () => (await betsTagged(request, tag)).filter((b) => b.betText.includes('Grizzlies'));
  expect(await grizzlies()).toHaveLength(1);
  // one undo takes the rollover's next bet back
  await page.keyboard.press('Control+z');
  await saved(page);
  await expect.poll(async () => (await grizzlies()).length).toBe(0);

  form = await addNoBrainer(page, tag);
  await form.getByLabel('×2: log it twice').uncheck();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  await expect(question(page)).toHaveCount(0);
  expect(await grizzlies()).toHaveLength(1);
});
