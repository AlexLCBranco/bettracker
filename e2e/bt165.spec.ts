// BT-165: saving a bet offers to take the planned picks it looks like off the plan; one never placed goes under "Earlier".
import { createBet, expect, saved, test } from './helpers';
import { clearPlans, plan, plansOf } from './plans';

const DAY = '2026-12-15';
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`)));
test.afterEach(async ({ page, request, tag }) => {
  await saved(page);
  await clearPlans(request, tag);
});
/** A word of this test only: two of them share nothing. */
const word = (name: string, tag: string) => name + tag.replace(/[^a-z]/g, '');

test('the bet form: a ticked line per matching pick; unticked, it stays; one undo brings both back', async ({ page, request, tag }) => {
  const [zion, trae] = [word('zion', tag), word('trae', tag)];
  await plan(request, `${zion} pts`, DAY, tag);
  await plan(request, `${trae} ass`, DAY, tag);
  await plan(request, `${zion} tomorrow`, '2026-12-16', tag);
  const left = async () => (await plansOf(request, tag)).map((p) => p.selection).sort();
  const all = await left();
  await page.goto('/?tab=planned');
  const rows = page.getByTestId('planned-bet').filter({ hasText: tag.replace(/[^a-z]/g, '') });
  await expect(rows).toHaveCount(3);

  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  const lines = dialog.getByTestId('off-plan');
  await expect(lines).toHaveCount(0);
  await dialog.getByLabel('Stake').fill('10');
  await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
  await dialog.getByLabel('Book').fill(tag);
  await dialog.getByLabel('Selection').fill(`${zion.toUpperCase()} and ${trae} 25+`);
  await expect(lines.getByRole('checkbox')).toHaveCount(2);
  const zionBox = lines.getByLabel(`Takes '${zion} pts' off the plan`);
  await expect(zionBox).toBeChecked();
  await lines.getByLabel(`Takes '${trae} ass' off the plan`).uncheck();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-165-form.png`, fullPage: true });
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(`Bet added · '${zion} pts' off the plan`).first()).toBeVisible();
  await expect(rows).toHaveCount(2);
  await saved(page);
  expect(await left()).toEqual(all.filter((s) => s !== `${zion} pts`));

  await page.keyboard.press('Control+z');
  await expect(rows).toHaveCount(3);
  await saved(page);
  expect(await left()).toEqual(all);
  await page.getByRole('tab', { name: 'All' }).click();
  await expect(page.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('bet-row').filter({ hasText: zion.toUpperCase() })).toHaveCount(0);

  // "Place" asks nothing, a skipped bet neither
  await page.getByRole('tab', { name: /^Planned/ }).click();
  await rows.filter({ hasText: 'ass' }).getByRole('button', { name: 'Place', exact: true }).click();
  await expect(dialog.getByLabel('Selection')).toHaveValue(`${trae} ass`);
  await expect(lines).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('quick add takes it off and says so; undo restores it', async ({ page, request, tag }) => {
  const zion = word('zion', tag);
  await plan(request, `${zion} pts`, DAY, tag);
  await page.goto('/?tab=planned');
  const row = page.getByTestId('planned-bet').filter({ hasText: zion });
  await expect(row).toHaveCount(1);
  const quick = page.getByTestId('quick-add');
  await quick.fill(`10 @2.10 ${zion} 25+`);
  await quick.press('Escape');
  await quick.press('Enter');
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('undo-last')).toContainText(`Bet added · '${zion} pts' off the plan`);
  await expect(page.locator('[role=status].fixed')).toContainText(`Bet added · '${zion} pts' off the plan`);
  await quick.press('Control+z');
  await expect(row).toHaveCount(1);
  await saved(page);
  expect(await plansOf(request, tag)).toHaveLength(1);
  await page.getByRole('tab', { name: 'All' }).click();
  await expect(page.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('bet-row').filter({ hasText: zion })).toHaveCount(0);
});

test('a dutch, a rollover leg and a leg on a ladder offer it too', async ({ page, request, tag }) => {
  const [zion, jokic, trae] = [word('zion', tag), word('jokic', tag), word('trae', tag)];
  await plan(request, `${zion} pts`, DAY, tag);
  await plan(request, `${jokic} reb`, DAY, tag);
  await plan(request, `${trae} ass`, DAY, tag);
  await createBet(request, { betText: `${tag} won`, stake: 100, result: 'won', rolloverId: `${tag}-r`, banked: true });
  await createBet(request, { betText: `${tag} rung`, stake: 50, gameDate: DAY, legs: [{ sport: 'NBA', selection: `${tag} rung`, odds: 2 }], rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: null, taken: false } });

  // the dutch: its second split
  await page.goto('/betting-tool');
  await page.getByLabel('Selection 1 name').fill('Nobody');
  await page.getByLabel('Selection 2 name').fill(`${zion} 30+`);
  await page.getByLabel('Selection 1 odds').fill('2.1');
  await page.getByLabel('Selection 2 odds').fill('2.2');
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dutch = page.getByRole('dialog', { name: 'Log dutch' });
  await expect(dutch.getByLabel(`Takes '${zion} pts' off the plan`)).toBeChecked();
  await dutch.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(dutch).toHaveCount(0);
  await expect(page.locator('[role=status].fixed')).toContainText(`Dutch added · '${zion} pts' off the plan`);
  await saved(page);
  expect((await plansOf(request, tag)).map((p) => p.selection).sort()).toEqual([`${jokic} reb`, `${trae} ass`]);

  // the rollover: its next leg
  await page.goto('/?tab=banked');
  await page.locator(`[data-rollover-id="${tag}-r"]`).first().getByRole('button', { name: '+ Leg' }).click();
  const leg = page.getByRole('dialog', { name: 'Add rollover leg' });
  await leg.getByLabel('Odds', { exact: true }).fill('1.5');
  await leg.getByLabel('Selection').fill(`${jokic} 10+`);
  await expect(leg.getByLabel(`Takes '${jokic} reb' off the plan`)).toBeChecked();
  await leg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(leg).toHaveCount(0);
  await expect(page.locator('[role=status].fixed')).toContainText(`Leg added · '${jokic} reb' off the plan`);
  await saved(page);
  expect((await plansOf(request, tag)).map((p) => p.selection)).toEqual([`${trae} ass`]);
  // one step back: the leg is gone and the pick waits again
  await page.keyboard.press('Control+z');
  await saved(page);
  await expect.poll(async () => (await plansOf(request, tag)).length).toBe(2);

  // the ladder: a leg on the rung being played
  await page.goto('/ladders');
  await page.locator(`[data-rollover-id="${tag}-l"]`).getByTestId('ladder-add-leg').click();
  const box = page.getByTestId('add-leg-form');
  await box.getByLabel('New leg', { exact: true }).fill(`${trae} 8+`);
  await box.getByLabel('New leg odds').fill('1.6');
  await expect(box.getByLabel(`Takes '${trae} ass' off the plan`)).toBeChecked();
  await box.getByRole('button', { name: 'Add leg' }).click();
  await expect(page.locator('[role=status].fixed')).toContainText(`'${trae} ass' off the plan`);
  await saved(page);
  expect((await plansOf(request, tag)).map((p) => p.selection)).toEqual([`${jokic} reb`]);
});

test('a pick of yesterday: "Not placed" under "Earlier", out of the badge; Skip says why and what it would have done', async ({ page, request, tag }) => {
  await plan(request, `${tag} waits`, DAY);
  await plan(request, `${tag} missed`, '2026-12-14');
  await page.goto('/?tab=planned');
  const rows = page.getByTestId('planned-bet').filter({ hasText: tag });
  await expect(rows).toHaveText([/Planned.*waits/, /Not placed.*missed/]);
  const badge = page.getByTestId('planned-tab-count');
  const n = Number(await badge.innerText());
  expect(n).toBe(await page.locator('[data-testid=planned-bet]:not([data-over])').count());
  const top = (l: ReturnType<typeof page.locator>) => l.evaluate((e) => e.getBoundingClientRect().top);
  const line = page.getByTestId('planned-earlier');
  await expect(line).toHaveText('Earlier');
  expect(await top(rows.nth(0))).toBeLessThan(await top(line));
  expect(await top(line)).toBeLessThan(await top(rows.nth(1)));
  const missed = rows.nth(1);
  await expect(missed.getByRole('button', { name: 'Place', exact: true })).toHaveCount(0);
  await expect(missed.getByRole('button', { name: /Remove planned/ })).toBeVisible();
  await missed.getByRole('button', { name: `Skip ${tag} missed` }).click();
  await missed.getByLabel('Why skipped').fill('Forgot');
  await missed.getByTestId('skip-ask').getByRole('button', { name: /won$/ }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-165.png` });
  await missed.getByRole('button', { name: 'Skip it' }).click();
  await expect(rows).toHaveCount(1);
  await expect(badge).toHaveText(String(n));
  await page.getByRole('tab', { name: 'Settled' }).click();
  await expect(page.getByTestId('skipped-bet').filter({ hasText: `${tag} missed` })).toHaveAttribute('data-result', 'won');

  // 4:59 the next day it still waits, at 5 it does not
  await saved(page);
  await page.clock.setFixedTime(new Date('2026-12-16T04:59:00-03:00'));
  await page.goto('/?tab=planned');
  await expect(rows).toHaveText([/Planned.*waits/]);
  await page.clock.setFixedTime(new Date('2026-12-16T05:00:00-03:00'));
  await page.reload();
  await expect(rows).toHaveText([/Not placed.*waits/]);
});
