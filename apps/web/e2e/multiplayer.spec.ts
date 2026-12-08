import { expect, test } from '@playwright/test';

test.describe('Phase 4 Two-Browser Online Match', () => {
  test('two browsers start an online Blackjack match, send emotes, and place bets', async ({
    browser,
  }) => {
    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      // Host A logs in as guest and creates a Blackjack room
      await pageA.goto('/');
      await pageA.getByRole('button', { name: 'Multiplayer Lobby' }).click();
      await pageA.getByPlaceholder('Display Name').fill('MPHost');
      await pageA.getByRole('button', { name: 'Play as Guest' }).click();
      await pageA.getByRole('button', { name: 'Create Room' }).click();

      const codeBadge = pageA.getByTestId('room-code-badge');
      await expect(codeBadge).toBeVisible();
      const roomCode = (await codeBadge.innerText()).trim();

      // Player B logs in as guest and joins by code
      await pageB.goto('/');
      await pageB.getByRole('button', { name: 'Multiplayer Lobby' }).click();
      await pageB.getByPlaceholder('Display Name').fill('MPPlayer2');
      await pageB.getByRole('button', { name: 'Play as Guest' }).click();
      await pageB.getByLabel('Join by 6-Character Code').fill(roomCode);
      await pageB.getByRole('button', { name: 'Join' }).first().click();

      await pageA.getByRole('button', { name: 'Ready Up' }).click();
      await pageB.getByRole('button', { name: 'Ready Up' }).click();
      await expect(pageA.getByTestId('seat-1')).toContainText('Ready');

      // Host starts match -> both transition to OnlineGameView
      await pageA.getByRole('button', { name: 'Start Match' }).click();

      await expect(pageA.getByTestId('connection-status')).toHaveText('Connected');
      await expect(pageB.getByTestId('connection-status')).toHaveText('Connected');

      // Send a quick phrase emote from A -> visible on B
      await pageA.getByRole('button', { name: 'Good luck!' }).click();
      await expect(pageB.getByText('MPHost: Good luck!')).toBeVisible();

      // Both players place bets online
      await pageA.getByRole('button', { name: /Bet \$/ }).first().click();
      await pageB.getByRole('button', { name: /Bet \$/ }).first().click();

      // Verify dealer & player cards or round progression appeared
      await expect(pageA.getByText(/Round 1/)).toBeVisible();
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
