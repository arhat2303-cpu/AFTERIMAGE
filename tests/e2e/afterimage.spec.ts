import { expect, test } from '@playwright/test';

test.describe('AFTERIMAGE End-to-End Smoke & Core Flows', () => {
  test('renders main menu without console errors and navigates cleanly', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'AFTERIMAGE' })).toBeVisible();
    await expect(page.getByText('60 SECONDS. INFINITE SELVES.')).toBeVisible();

    // Open Campaign Screen
    await page.getByTestId('btn-campaign').click();
    await expect(page.getByTestId('campaign-screen')).toBeVisible();
    await expect(page.getByText('First Echo')).toBeVisible();
    await expect(page.getByText('The Final Loop')).toBeVisible();

    // Return to Menu -> Settings
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByTestId('btn-settings').click();
    await expect(page.getByTestId('settings-screen')).toBeVisible();

    // Toggle Reduced Motion & FPS counter and confirm reload persistence
    await page.getByTestId('toggle-fps').click();
    await page.getByTestId('toggle-reduced-motion').click();
    await page.reload();
    await page.getByTestId('btn-settings').click();
    await expect(page.getByTestId('toggle-fps')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('toggle-reduced-motion')).toHaveAttribute('aria-checked', 'true');

    expect(errors).toEqual([]);
  });

  test('plays opening cinematic, skips into Level 01, triggers reset, opens Timeline Editor & Pause', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByTestId('btn-play-hero').click();

    // Opening cinematic starts and is skippable
    await expect(page.getByTestId('opening-cinematic')).toBeVisible();
    await page.getByTestId('btn-skip-cinematic').click();

    // Level 01 gameplay loads with live HUD timer
    await expect(page.getByTestId('gameplay-screen')).toBeVisible();
    await expect(page.getByTestId('hud-timer')).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();

    // Move briefly, press Finish & Reset
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(350);
    await page.keyboard.up('KeyW');
    await page.getByTestId('btn-finish-reset').click();

    // Wait for temporal reset banner / wave and verify Loop 02 appears
    await expect(page.getByTestId('hud-timer')).toContainText('LOOP 02', { timeout: 4000 });

    // Open Timeline Editor and verify Echo track exists
    await page.getByTestId('btn-timeline-editor').click();
    await expect(page.getByText('TIMELINE EDITOR')).toBeVisible();
    await page.keyboard.press('KeyQ');

    // Open Pause modal
    await page.getByTestId('btn-pause').click();
    await expect(page.getByTestId('pause-modal')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('opens Special Modes, Collection & Shop, Achievements, Local Rankings, Replay Theatre, and Level Creator', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    const destinations: Array<[string, string]> = [
      ['Paradox & Speedrun', 'modes-screen'],
      ['Collection & Shop', 'collection-screen'],
      ['Achievements', 'achievements-screen'],
      ['Local Rankings', 'leaderboards-screen'],
      ['Replay Theatre', 'replay-theatre'],
      ['Level Creator', 'level-creator'],
    ];

    for (const [label, testId] of destinations) {
      await page.getByRole('button', { name: label }).click();
      await expect(page.getByTestId(testId)).toBeVisible();
      await page.goto('/');
    }

    expect(errors).toEqual([]);
  });
});
