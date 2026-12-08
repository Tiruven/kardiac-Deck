import { expect, test } from '@playwright/test';

test.describe('Phase 3 Accounts & Rooms (Two-Browser)', () => {
  test('two browsers log in (guest + account), create & join room by code, ready up, and upgrade guest keeping user.id', async ({
    browser,
  }) => {
    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      // Browser A: Sign in as Guest & create a room
      await pageA.goto('/');
      await pageA.getByRole('button', { name: 'Multiplayer Lobby' }).click();
      await pageA.getByPlaceholder('Display Name').fill('GuestHost');
      await pageA.getByRole('button', { name: 'Play as Guest' }).click();

      await expect(pageA.getByRole('button', { name: 'Create Room' })).toBeVisible();
      await pageA.getByRole('button', { name: 'Create Room' }).click();

      const codeBadge = pageA.getByTestId('room-code-badge');
      await expect(codeBadge).toBeVisible();
      const roomCode = (await codeBadge.innerText()).trim();
      expect(roomCode).toHaveLength(6);

      // Browser B: Register an email account & join Browser A's room by 6-char code
      await pageB.goto('/');
      await pageB.getByRole('button', { name: 'Multiplayer Lobby' }).click();
      await pageB.getByRole('button', { name: 'Create Account' }).click();
      const uniqueEmail = `e2e-${Date.now()}@example.com`;
      await pageB.getByPlaceholder('Display Name').nth(1).fill('AccountGuest2');
      await pageB.getByPlaceholder('Email').fill(uniqueEmail);
      await pageB.getByPlaceholder('Password').fill('password123');
      await pageB.getByRole('button', { name: 'Register' }).click();

      await pageB.getByLabel('Join by 6-Character Code').fill(roomCode);
      await pageB.getByRole('button', { name: 'Join' }).first().click();

      // Both browsers see each other's seats and ready up
      await expect(pageA.getByTestId('seat-1')).toContainText('AccountGuest2');
      await expect(pageB.getByTestId('seat-0')).toContainText('GuestHost');

      await pageA.getByRole('button', { name: 'Ready Up' }).click();
      await pageB.getByRole('button', { name: 'Ready Up' }).click();

      await expect(pageA.getByTestId('seat-0')).toContainText('Ready');
      await expect(pageA.getByTestId('seat-1')).toContainText('Ready');

      // Browser A upgrades Guest to Full Account and verifies user.id stays identical
      await pageA.getByRole('button', { name: 'GuestHost' }).click();
      const originalId = (await pageA.getByTestId('profile-user-id').innerText()).trim();
      await pageA.getByPlaceholder('Email').fill(`upgraded-${Date.now()}@example.com`);
      await pageA.getByPlaceholder('Password').fill('password123');
      await pageA.getByRole('button', { name: 'Upgrade Account' }).click();
      await expect(pageA.getByText('Account upgraded! Your user ID was preserved.')).toBeVisible();
      const upgradedId = (await pageA.getByTestId('profile-user-id').innerText()).trim();
      expect(upgradedId).toBe(originalId);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
