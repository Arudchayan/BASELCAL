import { test, expect } from '@playwright/test';

test.describe('Chaos Monkey Tests', () => {
  test('rapid toggling of dark/light mode and views', async ({ page }) => {
    await page.goto('/');

    const themeToggle = page.getByRole('button', { name: /Toggle theme/i });
    const boardBtn = page.getByRole('button', { name: /Board/i });
    const timetableBtn = page.getByRole('button', { name: 'Timetable view' });

    for (let i = 0; i < 20; i++) {
      await themeToggle.click();
    }

    for (let i = 0; i < 20; i++) {
      if (i % 2 === 0) {
        await timetableBtn.click();
      } else {
        await boardBtn.click();
      }
    }

    await boardBtn.click();
    await expect(page.getByText('Curriculum Progress')).toBeVisible();
  });

  test('interact with UI elements during animations', async ({ page }) => {
    await page.goto('/');

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    const discoveryBtn = page.getByRole('button', { name: /Course Discovery/i });
    const loadPresetBtn = page.getByRole('button', { name: /Load example outline/i });
    const roadmap = page.getByRole('dialog', { name: 'Degree requirements roadmap' });

    // CourseExplorer is lazy-loaded with a null Suspense fallback: until its
    // chunk resolves nothing is rendered and no Escape handler exists, so an
    // Escape in that window is dropped and the explorer opens afterwards,
    // after the "closed" assertion below has already passed. Load it once up
    // front so the burst races click/Escape/theme, not the network.
    await discoveryBtn.click();
    await expect(roadmap).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(roadmap).toHaveCount(0);

    // The theme toggle is fired as a raw DOM click: once the explorer modal
    // is up it covers the button, and an actionability-checked click would
    // wait on it forever instead of racing it.
    await Promise.all([
      discoveryBtn.click(),
      page.keyboard.press('Escape'),
      page.getByRole('button', { name: /Toggle theme/i }).dispatchEvent('click'),
    ]);

    // The burst is intentionally racy: Escape may or may not have closed the
    // explorer. Force a deterministic state before continuing.
    await page.keyboard.press('Escape');
    await expect(roadmap).toHaveCount(0);

    // Phase 4: the preset action opens a custom confirm dialog — a real modal
    // layer that blocks hit-testing (unlike the old native confirm) — so it
    // runs outside the burst, then is dismissed to leave a clean board.
    await loadPresetBtn.click();
    const presetCancel = page.getByRole('dialog').getByRole('button', { name: 'Cancel' });
    if (await presetCancel.count()) await presetCancel.first().click();

    await page.waitForTimeout(500);
    // Phase 4: the preset click now opens a custom confirm dialog (not a
    // native one), which legitimately blocks later clicks — dismiss it if
    // the burst left it open so the chaos run continues on a clean board.
    const cancelPreset = page.getByRole('dialog').getByRole('button', { name: 'Cancel' });
    if (await cancelPreset.count()) await cancelPreset.first().click();
    await page.keyboard.press('Escape');

    const viewDetailsBtn = page.getByTitle('View Course Details').first();
    for (let i = 0; i < 5; i++) {
      await viewDetailsBtn.click();
      await page.keyboard.press('Escape');
    }

    await expect(page.locator('body')).toBeVisible();
  });

  test('simultaneous drag and drop with view switching', async ({ page }) => {
    await page.goto('/');

    const timetableBtn = page.getByRole('button', { name: 'Timetable view' });
    const firstCourseCard = page
      .locator('.glass-panel')
      .filter({ has: page.locator('a[href*="vorlesungsverzeichnis"], a[href*="unibas.ch"]') })
      .first();
    const destDroppable = page.locator('.semester-grid .glass-panel').filter({ hasText: 'Sem 1' }).locator('.semester-drop');

    const cardBox = await firstCourseCard.boundingBox();
    const destBox = await destDroppable.boundingBox();

    if (cardBox && destBox) {
      await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(cardBox.x + cardBox.width / 2 + 10, cardBox.y + cardBox.height / 2 + 10);
      await timetableBtn.click({ force: true });
      await page.mouse.move(destBox.x + destBox.width / 2, destBox.y + destBox.height / 2);
      await page.mouse.up();
    }

    await expect(page.getByText('Weekly Timetable Preview')).toBeVisible();
  });

  test('rapid text input in search while toggling wishlist and presets', async ({ page }) => {
    await page.goto('/');

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    const searchInput = page.getByRole('textbox', { name: /Search courses/i });
    const shortlistToggle = page.getByRole('checkbox', { name: 'Wishlist only' });
    const loadPresetBtn = page.getByRole('button', { name: /Load example outline/i });

    for (let i = 0; i < 15; i++) {
      await searchInput.fill(`search test ${i}`);
      await shortlistToggle.click({ force: true });
      if (i % 5 === 0) {
        await loadPresetBtn.click({ force: true });
      }
    }

    await searchInput.fill('');
    await expect(page.getByText('Curriculum Progress')).toBeVisible();
  });
});
