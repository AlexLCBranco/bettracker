// BT-338: a bet being typed in the normal bet window goes on a banked bet as its closer, with everything typed kept.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const rid = (tag: string, s: string) => `${tag}-${s}`.replace(/[^A-Za-z0-9_-]/g, '');

test('BT-338: a typed bet is put on a banked win, taken back, and put on two', async ({ page, request, tag }) => {
  const shot = (s: string, over: object) => createBet(request, { betText: `${tag} ${s}`, result: 'won', rolloverId: rid(tag, s), banked: true, placedDate: '2000-01-02', gameDate: '2000-01-02', ...over });
  const a = await shot('a', { stake: 100, odds: 1.55, money: 'real', book: `${tag} book` });
  const b = await shot('b', { stake: 50, odds: 1.3, money: 'hypothetical' });
  const c = await shot('c', { stake: 80, odds: 1.4, money: 'real' });

  const typeBet = async (name: string) => {
    await page.goto('/');
    await expect(page.getByTestId('odds-box')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.keyboard.press('n');
    const form = page.getByRole('dialog', { name: 'New bet' });
    await form.getByLabel('Bet text').fill(`${tag} ${name}`);
    await form.getByLabel('Selection').fill('Chelsea G');
    await form.getByLabel('Odds', { exact: true }).fill('1.2');
    await form.getByLabel('Stake', { exact: false }).first().fill('33');
    await form.getByLabel('Market', { exact: false }).first().fill('Goals');
    await form.getByLabel('No brainer', { exact: true }).check();
    return form;
  };
  const pick = async (form: Awaited<ReturnType<typeof typeBet>>, names: string[]) => {
    await form.getByTestId('add-to-banked').click();
    for (const n of names) await form.getByLabel(`Tick ${tag} ${n}`).check();
    await form.getByTestId('odds-bank-many').click();
  };

  // one
  let form = await typeBet('one');
  await form.getByTestId('add-to-banked').click();
  await expect(form.locator(`[data-rollover-id="${a.rolloverId}"]`).getByTestId('odds-bank-total')).toContainText('1.86');
  await page.screenshot({ path: 'test-results/bt338-list.png' });
  // Esc closes the list only
  await form.getByLabel(`Tick ${tag} a`).focus();
  await page.keyboard.press('Escape');
  await expect(form.getByTestId('form-bank-list')).toHaveCount(0);
  await pick(form, ['a']);
  const closer = page.getByRole('dialog', { name: 'Add rollover leg' });
  await expect(closer.getByTestId('rollover-note')).toBeVisible();
  await expect(closer.getByTestId('closer-line')).toContainText('are off');
  await expect(closer.getByLabel('Stake', { exact: false }).first()).toHaveValue('155');
  await expect(closer.getByLabel('Selection')).toHaveValue('Chelsea G');
  await expect(closer.getByTestId('add-to-banked')).toHaveCount(0);
  await expect(closer.getByTestId('second-line')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/bt338-closer.png' });
  // and back: the stake it had
  await closer.getByTestId('not-closer').click();
  form = page.getByRole('dialog', { name: 'New bet' });
  await expect(form.getByLabel('Stake', { exact: false }).first()).toHaveValue('33');
  await expect(form.getByLabel('Selection')).toHaveValue('Chelsea G');
  await pick(form, ['a']);
  await closer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(closer).toBeHidden();
  await saved(page);
  const one = (await betsTagged(request, tag)).filter((x) => x.betText === `${tag} one`);
  expect(one).toHaveLength(1);
  expect(one[0]).toMatchObject({ rolloverId: a.rolloverId, stake: 155, odds: 1.2, money: 'real', book: `${tag} book`, legs: [{ selection: 'Chelsea G', market: 'Goals' }], noBrainer: true, result: 'pending' });
  expect(one[0]!.bankOnWin ?? false).toBe(false);
  expect(one[0]!.pair ?? null).toBeNull();

  // two at once; the first one is banked no more
  form = await typeBet('two');
  await form.getByTestId('add-to-banked').click();
  await expect(form.getByLabel(`Tick ${tag} b`)).toBeVisible();
  await expect(form.getByLabel(`Tick ${tag} a`)).toHaveCount(0);
  await form.getByTestId('add-to-banked').click();
  await pick(form, ['b', 'c']);
  const many = page.getByRole('dialog', { name: 'Add to 2 banked bets' });
  await expect(many.getByTestId('many-shot')).toHaveCount(2);
  await many.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(many).toBeHidden();
  await saved(page);
  const two = (await betsTagged(request, tag)).filter((x) => x.betText === `${tag} two`);
  expect(two).toHaveLength(2);
  expect(two.find((x) => x.rolloverId === b.rolloverId)).toMatchObject({ stake: 65, money: 'hypothetical', legs: [{ selection: 'Chelsea G' }] });
  expect(two.find((x) => x.rolloverId === c.rolloverId)).toMatchObject({ stake: 112, money: 'real', legs: [{ selection: 'Chelsea G' }] });

  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await betsTagged(request, tag)).filter((x) => x.betText === `${tag} two`).length).toBe(0);
});
