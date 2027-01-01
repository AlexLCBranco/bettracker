// BT-366: a closed rollover that started from a dutch split says what it made, and that its money is counted in the dutch.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

const DAY = '2000-01-09';

test('BT-366: the rollover from a dutch has its own net and "in its dutch", as a row and as a card', async ({ page, request, tag }) => {
  const day = { placedDate: DAY, gameDate: DAY, stake: 100, book: tag };
  await createBet(request, { ...day, betText: `${tag} split a`, dutchId: `${tag}-d`, odds: 3, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} split b`, dutchId: `${tag}-d`, odds: 3, result: 'won', rolloverId: `${tag}-r`, banked: true });
  await createBet(request, { ...day, stake: 300, betText: `${tag} closer`, odds: 1.5, result: 'won', rolloverId: `${tag}-r` });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  const open = async () => {
    await page.goto('/analytics?tab=calendar&month=2000-01');
    await page.locator(`[data-testid=cal-day][data-date="${DAY}"]`).click();
  };
  const says = async (of: string) => {
    const shot = page.locator(`[data-testid=${of}][data-key="rollover:${tag}-r"]`);
    await expect(shot.getByTestId('card-net')).toHaveText(/^\+R\$\s350,00$/);
    await expect(shot.getByTestId('card-net')).toHaveClass(/emerald/);
    await expect(shot.getByTestId('card-net-note')).toHaveText('in its dutch');
    await expect(shot.getByTestId('card-net-note')).toHaveAttribute('title', 'Counted in the dutch it started from');
    // the money is in the dutch, whose row has no note
    const dutch = page.locator(`[data-testid=${of}][data-key="dutch:${tag}-d"]`);
    await expect(dutch.getByTestId('card-net')).toHaveText(/^\+R\$\s250,00$/);
    await expect(dutch.getByTestId('card-net-note')).toHaveCount(0);
  };
  await open();
  await says('panel-row');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-366-rows.png` });
  await panelAsCards(page);
  await open();
  await says('panel-card');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-366-cards.png` });
});
