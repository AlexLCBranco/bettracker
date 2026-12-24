// BT-184: a bet placed from an Angle card shows whether the reason held, and it can be changed there.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('the detail shows "Reason held", a click answers for both bets of the card, a plain bet has none', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  const angle = (pick: string) => ({ pick: `${tag}-${pick}`, reason: `${tag} Suns on a B2B`, choice: 'Both', board: 'https://gauntlet-home.vercel.app/?game=1' });
  const ml = await createBet(request, { betText: `${tag} Lakers ML`, angle: angle('ml') });
  await createBet(request, { betText: `${tag} Suns tired`, angle: angle('edge') });
  const plain = await createBet(request, { betText: `${tag} plain` });
  const answers = async () => (await betsTagged(request, tag)).filter((b) => b.angle).map((b) => b.angle!.held ?? null);
  const open = async (id: string) => {
    await page.goto(`/?tab=open&sel=${encodeURIComponent(`bet:${id}`)}`);
    await page.locator(`tr[data-key="bet:${id}"]`).locator('[data-col=profit]').click();
    return page.getByTestId('rail-bet');
  };
  // the whiteboard's answer is there
  const res = await request.put('/api/planned', { data: { picks: [`${tag}-ml`, `${tag}-edge`], held: true } });
  expect(((await res.json()) as { bets: string[] }).bets).toHaveLength(2);
  const line = (await open(ml.id)).getByTestId('reason-held');
  const yes = line.getByRole('button', { name: 'Yes' });
  const no = line.getByRole('button', { name: 'No', exact: true });
  await expect(yes).toHaveAttribute('aria-pressed', 'true');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-184.png` });

  await no.click();
  await expect(no).toHaveAttribute('aria-pressed', 'true');
  await expect(yes).toHaveAttribute('aria-pressed', 'false');
  await saved(page);
  expect(await answers()).toEqual([false, false]);
  // one undo step for the two
  await page.keyboard.press('Control+z');
  await expect(yes).toHaveAttribute('aria-pressed', 'true');
  await saved(page);
  expect(await answers()).toEqual([true, true]);
  await yes.click();
  await expect(yes).toHaveAttribute('aria-pressed', 'false');
  await saved(page);
  expect(await answers()).toEqual([null, null]);

  await expect((await open(plain.id)).getByTestId('rail-name')).toContainText('plain');
  await expect(page.getByTestId('reason-held')).toHaveCount(0);
});
