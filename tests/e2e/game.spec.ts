import { expect, test } from '@playwright/test';
import { engineEval, startMatch, trackErrors } from './helpers';

test('main menu loads with title and play button', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await expect(page.getByTestId('title')).toBeVisible();
  await expect(page.getByTestId('play-now')).toBeVisible();
  expect(errors).toEqual([]);
});

test('language switch persists across reload', async ({ page }) => {
  await page.goto('/');
  const before = await page.getByTestId('title').textContent();
  await page.getByTestId('lang-toggle').click();
  const after = await page.getByTestId('title').textContent();
  expect(after).not.toBe(before);
  await page.reload();
  await expect(page.getByTestId('title')).toHaveText(after!);
});

test('play: countdown, HUD, timer runs, keyboard moves the player', async ({ page, isMobile }) => {
  const errors = trackErrors(page);
  await startMatch(page);
  await expect(page.getByTestId('hud-timer')).toBeVisible();
  const x0 = await engineEval(page, (e) => e.session.world.player.x);
  if (!isMobile) {
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyD');
    const x1 = await engineEval(page, (e) => e.session.world.player.x);
    expect(x1).toBeGreaterThan(x0 + 20);
  }
  const t = await engineEval(page, (e) => e.session.time);
  expect(t).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('touch joystick moves the player', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only');
  await startMatch(page);
  const box = (await page.getByTestId('game').boundingBox())!;
  const sx = box.x + box.width / 2;
  const sy = box.y + box.height * 0.7;
  const x0 = await engineEval(page, (e) => e.session.world.player.x);
  // pointer events (the joystick listens to pointer*, which touch also produces)
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 60, sy, { steps: 5 });
  await page.waitForTimeout(700);
  await page.mouse.up();
  const x1 = await engineEval(page, (e) => e.session.world.player.x);
  expect(x1).toBeGreaterThan(x0 + 20);
});

test('level-up modal: three choices, selecting resumes play', async ({ page }) => {
  await startMatch(page);
  await engineEval(page, (e) => void (e.session.world.pendingLevelUps = 1));
  await expect(page.getByTestId('levelup')).toBeVisible();
  await expect(page.getByTestId('upgrade-card-0')).toBeVisible();
  await expect(page.getByTestId('upgrade-card-2')).toBeVisible();
  await page.waitForTimeout(400); // accidental-tap guard
  await page.getByTestId('upgrade-card-1').click();
  await expect(page.getByTestId('levelup')).toBeHidden();
  await expect.poll(() => engineEval(page, (e) => e.session.phase)).toBe('playing');
});

test('pause / resume / quit to lobby', async ({ page }) => {
  await startMatch(page);
  await page.getByTestId('pause-btn').click();
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  const t = await engineEval(page, (e) => e.session.time);
  await page.waitForTimeout(500);
  expect(await engineEval(page, (e) => e.session.time)).toBe(t);
  await page.getByTestId('resume-btn').click();
  await expect(page.getByTestId('pause-menu')).toBeHidden();
  await page.getByTestId('pause-btn').click();
  await page.getByTestId('quit-btn').click(); // first click asks for confirmation
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await page.getByTestId('quit-btn').click();
  // quitting skips the result screen and returns to the lobby (the run still counts as a defeat)
  await expect(page.getByTestId('main-menu')).toBeVisible();
});

test('victory -> result screen -> rewards persist -> play again', async ({ page }) => {
  await startMatch(page);
  const coinsBefore = await page.evaluate(
    () => JSON.parse(localStorage.getItem('zr180.save') ?? '{"coins":0}').coins ?? 0,
  );
  await engineEval(page, (e) => e.session.end('victory'));
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-title')).toBeVisible();
  await page.getByTestId('to-lobby').click();
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await page.reload();
  const coinsAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('zr180.save')!).coins);
  expect(coinsAfter).toBeGreaterThan(coinsBefore);
  await startMatch(page);
  await engineEval(page, (e) => e.session.end('defeat'));
  await page.getByTestId('play-again').click();
  await expect(page.getByTestId('hud')).toBeVisible();
  await expect.poll(() => engineEval(page, (e) => e.session.time < 5)).toBe(true);
});

test('menus: characters, modes, collection, settings open and return', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  for (const [nav, screen] of [
    ['nav-characters', 'character-select'],
    ['nav-setup', 'match-setup'],
    ['nav-collection', 'collection'],
    ['nav-settings', 'settings'],
  ]) {
    await page.getByTestId(nav).click();
    await expect(page.getByTestId(screen)).toBeVisible();
    await page.getByTestId('back').click();
    await expect(page.getByTestId('main-menu')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('no horizontal overflow on the main menu', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('touch scrolling works inside modals but not on the play field', async ({ page }) => {
  await startMatch(page);
  await page.getByTestId('pause-btn').click();
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  const prevented = await page.evaluate(() => {
    const fire = (el: Element) => {
      const ev = new Event('touchmove', { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    return {
      modal: fire(document.querySelector('[data-testid=pause-menu]')!),
      field: fire(document.querySelector('[data-testid=game] canvas')!),
    };
  });
  expect(prevented).toEqual({ modal: false, field: true });
});

test('Space activates a focused button instead of being swallowed', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard only');
  await startMatch(page);
  await page.getByTestId('pause-btn').click();
  await page.getByTestId('resume-btn').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('pause-menu')).toBeHidden();
});
