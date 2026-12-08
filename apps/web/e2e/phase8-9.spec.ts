import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Phase 8 & 9: Meta, i18n, PWA Offline & Axe Accessibility', () => {
  test('passes Axe WCAG 2.0 AA critical/serious checks across all main screens', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Solo Hub
    const soloScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(
      soloScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);

    // 2. Social & Leaderboards
    await page.getByRole('button', { name: 'Social & Ranks' }).click();
    await expect(page.getByRole('button', { name: 'Leaderboards' })).toBeVisible();
    const socialScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(
      socialScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);

    await page.getByRole('button', { name: 'Leaderboards' }).click();
    await expect(page.getByRole('button', { name: 'Global' })).toBeVisible();

    // 3. Lobby
    await page.getByRole('button', { name: 'Multiplayer Lobby' }).click();
    const lobbyScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(
      lobbyScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);

    // 4. Profile
    await page.getByRole('button', { name: 'Profile' }).click();
    const profileScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(
      profileScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);
  });

  test('switches language EN -> FR -> MFE and persists selection across reload', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const langSelect = page.getByRole('combobox').first();
    await langSelect.selectOption('fr');
    await expect(page.getByRole('heading', { name: 'Choisir un Jeu Solo' })).toBeVisible();

    await langSelect.selectOption('mfe');
    await expect(page.getByRole('heading', { name: 'Swazi enn Zwe Solo' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Swazi enn Zwe Solo' })).toBeVisible();
  });

  test('plays Solo Blackjack cleanly in offline airplane mode and exposes audio/haptics controls', async ({
    page,
    context,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Setup Blackjack and verify sound/haptics/volume/analytics controls
    const blackjackCard = page.locator('article').filter({ hasText: 'Blackjack' });
    await blackjackCard.getByRole('button', { name: 'Setup & Play' }).click();
    await page.getByRole('button', { name: 'Play Now' }).click();

    await expect(page.getByLabel('Sound effects')).toBeVisible();
    await expect(page.getByLabel('Volume')).toBeVisible();
    await expect(page.getByLabel('Haptic vibration')).toBeVisible();
    await expect(page.getByLabel('Opt out of anonymous analytics')).toBeVisible();

    // Wait for PWA Service Worker precache to finish, then switch browser to offline airplane mode
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Start Match' }).click();
    await expect(page.getByRole('button', { name: /Bet \$/ }).first()).toBeVisible();
    await page.getByRole('button', { name: /Bet \$/ }).first().click();

    await context.setOffline(false);
    expect(pageErrors).toHaveLength(0);
  });
});
