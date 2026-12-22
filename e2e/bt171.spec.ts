// BT-171: a day's planned picks on the whiteboard: what became of each, and "Place", which opens the bet window here.
import { betsTagged, expect, saved, test } from './helpers';
import { HOST, hostPage } from './kitHost';
import { clearPlans, plan, plansOf } from './plans';

const DAY = '2099-01-10';
test.afterEach(async ({ request, tag }) => clearPlans(request, tag));

test('BT-171: placed and skipped here, drawn there in three states; "Place" opens the pick, and saving it says placed', async ({ page, request, tag }) => {
  for (const name of ['one', 'two', 'three']) await plan(request, `${tag} ${name}`, DAY);
  await plan(request, `${tag} missed`, '2000-01-02');
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  const save = async () => {
    await dialog.getByLabel('Stake').fill('10');
    await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await saved(page);
  };
  await page.goto('/?tab=planned');
  const row = (name: string) => page.getByTestId('planned-bet').filter({ hasText: `${tag} ${name}` });
  await row('one').getByRole('button', { name: 'Place', exact: true }).click();
  await save();
  await row('two').getByRole('button', { name: `Skip ${tag} two` }).click();
  await row('two').getByLabel('Why skipped').fill('Odds melted');
  await row('two').getByRole('button', { name: 'Skip it' }).click();
  await expect(row('two')).toHaveCount(0);
  await saved(page);

  await hostPage(page, `const a = await (await fetch(kit.plannedUrl(new URLSearchParams(location.search).get('date')))).json();
    show(jsxRuntime.jsx(kit.PlannedCard, { day: a }));`);
  await page.goto(`${HOST}?date=${DAY}`);
  const lines = page.getByTestId('planned-row').filter({ hasText: tag });
  await expect(lines).toHaveText([/one.*Placed$/, /two.*Odds melted.*Skipped$/, /three.*Planned.*Place$/]);
  expect(await lines.evaluateAll((els) => els.map((e) => [e.getAttribute('data-state'), Math.round(e.getBoundingClientRect().height)]))).toEqual([['placed', 44], ['skipped', 44], ['waiting', 44]]);
  const [bet] = await betsTagged(request, tag);
  await expect(lines.nth(0).getByTestId('planned-bet')).toHaveAttribute('href', `/bets?sel=${encodeURIComponent(`bet:${bet!.id}`)}`);
  const three = (await plansOf(request, tag)).find((p) => p.selection.endsWith('three'))!;
  const place = lines.nth(2).getByTestId('planned-place');
  await expect(place).toHaveAttribute('href', `/bets?place=${encodeURIComponent(three.id)}`);
  await expect(page.getByTestId('planned-place')).toHaveCount(await page.locator('[data-state=waiting]').count());
  if (process.env.SHOT) await page.getByTestId('planned-card').screenshot({ path: `${process.env.SHOT}-171.png` });

  // a day that is over: grey, nothing to place
  await page.goto(`${HOST}?date=2000-01-02`);
  await expect(lines).toHaveText([/missed.*Not placed$/]);
  expect(await lines.evaluate((e) => Number(getComputedStyle(e).opacity))).toBeLessThan(1);

  await page.goto(`/?place=${encodeURIComponent(three.id)}`);
  await expect(dialog.getByLabel('Selection')).toHaveValue(`${tag} three`);
  await expect(page).toHaveURL(/\/bets$/);
  await save();
  const states = async () => ((await (await request.get(`/api/planned?date=${DAY}`)).json()) as { picks: { text: string; state: string }[] }).picks.filter((p) => p.text.includes(tag)).map((p) => p.state);
  expect(await states()).toEqual(['placed', 'skipped', 'placed']);
  // undone: it waits again
  await page.keyboard.press('Control+z');
  await expect.poll(states).toEqual(['placed', 'skipped', 'waiting']);
  await saved(page);

  await page.goto(`/?place=${tag}-gone`);
  await expect(page.getByText('That pick is not on the plan any more').first()).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test('BT-171: a pick taken off by quick add is placed too', async ({ page, request, tag }) => {
  const word = `zion${tag.replace(/[^a-z]/g, '')}`;
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00-03:00'));
  await plan(request, `${word} pts`, '2026-12-15', tag);
  await page.goto('/?tab=planned');
  await expect(page.getByTestId('planned-bet').filter({ hasText: word })).toHaveCount(1);
  const quick = page.getByTestId('quick-add');
  await quick.fill(`10 @2.10 ${word} 25+`);
  await quick.press('Escape');
  await quick.press('Enter');
  await expect(page.getByTestId('planned-bet').filter({ hasText: word })).toHaveCount(0);
  await saved(page);
  const { picks } = (await (await request.get('/api/planned?date=2026-12-15')).json()) as { picks: { text: string; state: string }[] };
  expect(picks.filter((p) => p.text.toLowerCase().includes(word)).map((p) => p.state)).toEqual(['placed']);
});
