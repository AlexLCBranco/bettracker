// BT-310: a mission with an hour: the card counts down to it, it is over from the hour on, and a bet of the last day counts
// by when it was saved.
import { createBet, expect, openFinishedMissions, saved, test } from './helpers';

/** A moment some minutes from now on the owner's clock, as the form's two boxes take it. */
const moment = (minutes: number) => {
  const [date, time] = new Date(Date.now() + minutes * 60_000).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).split(' ') as [string, string];
  return { iso: date, date: date.split('-').reverse().join('/'), time: time.slice(0, 5) };
};

test('BT-310: a mission due in two hours counts down; due an hour ago it is Expired today', async ({ page, request, tag }) => {
  const soon = moment(150);
  const ago = moment(-60);
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  const form = page.getByRole('dialog', { name: 'New mission' });
  await form.getByLabel('Book').fill(tag);
  await form.getByLabel('What to do').fill(`${tag} due soon`);
  await form.getByLabel('Target', { exact: true }).fill('100');
  await form.getByLabel('Reward', { exact: true }).fill('20');
  await form.getByLabel('Start').fill('01/01/2000');
  await form.getByLabel('Opening hour').fill('9h30');
  await form.getByLabel('End').fill(soon.date);
  await form.getByLabel('Due hour').fill('soon');
  await expect(form.getByLabel('Opening hour')).toHaveValue('09:30');
  // both dates are whole beside their hours
  for (const label of ['Start', 'End']) expect(await form.getByLabel(label).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('18:00');
  await form.getByLabel('Due hour').fill(soon.time);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-310-form.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);

  const m = page.getByTestId('mission').filter({ hasText: tag });
  const [state, progress] = [m.getByTestId('mission-state'), m.getByTestId('mission-progress')];
  await expect(state).toHaveText('Active');
  await expect(progress).toContainText('· 2 h left');
  await expect(m.getByTestId('mission-dates')).toHaveText(new RegExp(`^01/01/2000 09:30 · due \\w{3} \\d{2} \\w{3}( \\d{4})? · ${soon.time}$`));
  await expect(page.getByTestId('missions-ending')).toHaveAttribute('title', new RegExp(`${tag} due soon \\(.*, 2 h left, due .* · ${soon.time}\\)`));
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-310.png` });

  // saved now, before the hour: it counts
  const b = await createBet(request, { betText: `${tag} now`, book: tag, placedDate: appDayOf(), gameDate: appDayOf(), stake: 100, odds: 2 });
  await page.reload();
  await expect(state).toHaveText('Done');

  // the hour was an hour ago: the same bet, of the same day, came too late
  await m.getByRole('button', { name: 'Edit mission' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit mission' });
  await expect(edit.getByLabel('Due hour')).toHaveValue(soon.time);
  await edit.getByLabel('End').fill(ago.date);
  await edit.getByLabel('Due hour').fill(ago.time);
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await saved(page);
  await openFinishedMissions(page);
  await expect(state).toHaveText('Expired');
  await expect(progress).toContainText('ended today');
  const id = (await m.getAttribute('data-mission-id'))!;
  expect((await request.post(`/api/missions/${id}/claim`, { data: { date: appDayOf() } })).status()).toBe(400);

  // by hand it still counts
  expect((await request.patch(`/api/missions/${id}`, { data: { added: [b.id] } })).ok()).toBe(true);
  await page.reload();
  await expect(state).toHaveText('Done');
});

/** The app's today, which ends at 05:00. */
const appDayOf = () => moment(-5 * 60).iso;
