import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { clearPlanStorage, loadExampleOutline } from './helpers';

test.describe('BASELCAL App Main Functionality', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('clamps stale disabled programme id from localStorage on boot', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('basel-active-programme-v1', 'computer-science');
    });
    await page.goto('/');

    const switcher = page.getByRole('combobox', { name: /programme|degree/i });
    await expect(switcher).toHaveValue('data-science');

    const stored = await page.evaluate(() =>
      localStorage.getItem('basel-active-programme-v1'),
    );
    expect(stored).toBe('data-science');
  });

  test('active DS pack still shows 120 CP rules in progress UI', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.brand-sub')).toContainText('MSc Data Science');
    await expect(page.getByText('Curriculum Progress')).toBeVisible();
    await expect(page.getByText(/MSc ECTS:/i)).toContainText('120');
  });

  test('programme switcher shows DS selected and stubs disabled', async ({ page }) => {
    const switcher = page.getByRole('combobox', { name: /programme|degree/i });
    await expect(switcher).toBeVisible();
    await expect(switcher).toHaveValue('data-science');

    const computerScience = switcher.locator('option[value="computer-science"]');
    const mathematics = switcher.locator('option[value="mathematics"]');
    await expect(computerScience).toBeDisabled();
    await expect(computerScience).toHaveAttribute('title', 'Coming soon');
    await expect(mathematics).toBeDisabled();
    await expect(mathematics).toHaveAttribute('title', 'Coming soon');
  });

  test('should open the Course Explorer', async ({ page }) => {
    // Look for the "Course Discovery" button and click it
    const discoveryBtn = page.getByRole('button', { name: /Course Discovery/i });
    await expect(discoveryBtn).toBeVisible();
    await discoveryBtn.click();
    
    // The explorer should show "Master Thesis Block" text
    const thesisBlock = page.getByText('Master Thesis Block');
    await expect(thesisBlock).toBeVisible();
  });

  test('keeps the nested explorer dialog lifecycle predictable', async ({ page }) => {
    await page.getByRole('button', { name: /Course Discovery/i }).click();

    const explorerDialog = page.getByRole('dialog', { name: 'Degree requirements roadmap' });
    await expect(explorerDialog).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);

    await explorerDialog.getByRole('button', { name: /Read Details/i }).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(2);
    await expect(page.getByRole('dialog').last()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(explorerDialog).toBeVisible();

    await explorerDialog.getByRole('button', { name: 'Return to Planner' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'UniBasel DS Planner' })).toBeVisible();
  });

  test('Course Explorer uses the shared details modal for wishlist actions', async ({ page }) => {
    await page.getByRole('button', { name: /Course Discovery/i }).click();

    const detailsButton = page.getByRole('button', { name: /Read Details/i }).first();
    await expect(detailsButton).toBeVisible();
    await detailsButton.click();

    const courseDialog = page.getByRole('dialog').last();
    await expect(courseDialog).toBeVisible();
    await courseDialog.getByRole('button', { name: /Add to Wishlist/i }).click();
    const roadmap = page.getByRole('dialog', { name: 'Degree requirements roadmap' });
    await expect(roadmap.getByRole('button', { name: /^Wishlist: /, pressed: true })).toHaveCount(1);
  });

  test('should open Course Details modal', async ({ page }) => {
    // Find the first "View Course Details" button in the course catalog and click it
    const viewDetailsBtn = page.getByTitle('View Course Details').first();
    
    await expect(viewDetailsBtn).toBeVisible();
    await viewDetailsBtn.click();
    
    // Verify that the course details modal is open.
    // The modal usually has "Prerequisites" or "Exam" info, or we can check for close button
    const closeBtn = page.locator('button', { has: page.locator('.lucide-x') }).last();
    await expect(closeBtn).toBeVisible();
    
    // Close the modal
    await closeBtn.click();
  });

  test('should toggle Timetable view', async ({ page }) => {
    await loadExampleOutline(page);
    const timetableBtn = page.getByRole('button', { name: 'Timetable view' });
    await expect(timetableBtn).toBeVisible();
    await timetableBtn.click();

    await expect(page.getByRole('heading', { name: 'Weekly Timetable Preview' })).toBeVisible();
    const mondayColumn = page.locator('.timetable-grid .tt-day-head').filter({ hasText: /^Monday$/ });
    await expect(mondayColumn).toBeVisible();
    await page.getByRole('button', { name: 'Show campus map and route' }).click();
    await expect(page.getByRole('heading', { name: /Classes, walks & study breaks/i })).toBeVisible();
    await expect(page.getByText('31 CP').first()).toBeVisible();
    await expect(page.locator('.leaflet-container')).toBeVisible();

    await expect(page.getByText(/Home is optional/i)).toBeVisible();
    await expect(page.getByText(/from your local student config/i)).toHaveCount(0);
    await page.getByRole('button', { name: /Set home pin/i }).click();
    await page.locator('.leaflet-container').click({ position: { x: 120, y: 120 } });
    await expect(page.getByText(/custom browser-only home pin/i)).toBeVisible();
    const savedHome = await page.evaluate(() => localStorage.getItem('baselcal-home-v1'));
    expect(savedHome).toMatch(/^\{"lat":-?\d/);
  });

  test('campus map slides under the sticky header, not over it', async ({ page }) => {
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.getByRole('button', { name: 'Show campus map and route' }).click();
    const map = page.locator('.campus-route__map');
    await expect(map).toBeVisible();
    // The map box must establish a stacking context containing Leaflet's
    // internal z-index 400–1000 panes; otherwise map tiles paint over the
    // sticky topnav when scrolled underneath (verified visually on prod
    // builds: header controls buried under tiles without this).
    const stacking = await map.evaluate((el) => {
      const style = getComputedStyle(el);
      return { position: style.position, zIndex: style.zIndex };
    });
    expect(stacking.position).toBe('relative');
    expect(stacking.zIndex).toBe('0');
    // Scroll so the map sits directly beneath the sticky topnav, then check
    // which layer actually receives hits at a header control's position.
    // Regression: Leaflet's internal z-index 400–1000 panes used to paint
    // over the sticky topnav (map tiles covering header controls).
    await map.evaluate((el) => window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - 20,
    }));
    const hit = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => /Course Discovery/i.test(b.textContent || ''));
      const mapEl = document.querySelector('.campus-route__map');
      if (!btn || !mapEl) return 'missing';
      const r = btn.getBoundingClientRect();
      const m = mapEl.getBoundingClientRect();
      const cx = r.x + r.width / 2;
      const cy = r.y + r.height / 2;
      // Guard against a vacuous pass: the button must actually sit over the map.
      if (!(cx >= m.x && cx <= m.x + m.width && cy >= m.y && cy <= m.y + m.height)) {
        return 'no-overlap-vacuous';
      }
      const el = document.elementFromPoint(cx, cy);
      if (!el) return 'no-hit';
      if (el.closest('.leaflet-container')) return 'leaflet-covered';
      return el.closest('.topnav') ? 'topnav' : 'other';
    });
    expect(hit).toBe('topnav');
  });

  test('quick-add announces the destination semester', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Search courses').fill('45401');
    const quickAdd = page.locator('button.card-quick-add');
    await expect(quickAdd).toHaveCount(1);
    await quickAdd.click();
    await expect(page.getByText(/Added Bioinformatics Algorithms \(45401\) → Sem 1/i)).toBeVisible();
  });

  test('planned card Move to control relocates a course between semesters', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Search courses').fill('45401');
    const quickAdd = page.locator('button.card-quick-add');
    await expect(quickAdd).toHaveCount(1);
    await quickAdd.click();
    await expect(page.getByText(/Added Bioinformatics Algorithms \(45401\) → Sem 1/i)).toBeVisible();
    const moveSelect = page.getByLabel(/Move Bioinformatics Algorithms \(45401\) to another semester/i);
    await expect(moveSelect).toBeVisible();
    await moveSelect.selectOption('s2');
    await expect(page.getByText(/Moved Bioinformatics Algorithms \(45401\) → Sem 2/i)).toBeVisible();
    await expect(
      page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 2 ·/ }).getByText(/Bioinformatics Algorithms/),
    ).toBeVisible();
  });

  test('catalog shows an empty state with a working clear-filters action', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Search courses').fill('zzz-no-such-course');
    await expect(page.getByText('No courses match your filters')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search & filters' }).click();
    await expect(page.getByText('No courses match your filters')).toHaveCount(0);
    await expect(page.locator('.catalog-panel').getByText(/Bioinformatics Algorithms/)).toBeVisible();
  });

  test('explorer can add a course straight to a semester', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Course Discovery/i }).click();
    await page.getByRole('button', { name: /Read Details/i }).first().click();
    const courseDialog = page.getByRole('dialog').last();
    const title = ((await courseDialog.locator('h2').textContent()) ?? '').trim();
    expect(title.length).toBeGreaterThan(0);
    await courseDialog.getByRole('button', { name: 'Add to Sem 1' }).click();
    await expect(page.getByText(/→ Sem 1/)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('.semester-grid').getByText(title)).toBeVisible();
  });

  test('toast Undo button reverts a quick-add', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Search courses').fill('45401');
    await page.locator('button.card-quick-add[aria-label*="Bioinformatics"]').click();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(page.locator('.semester-grid').getByText(/Bioinformatics Algorithms/)).toHaveCount(0);
  });

  test('Ctrl+Z reverts the last plan change', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Search courses').fill('45401');
    await page.locator('button.card-quick-add[aria-label*="Bioinformatics"]').click();
    await expect(page.getByTitle('Undo (1) (Ctrl+Z)')).toBeVisible();
    await page.locator('.semester-grid').click();
    await page.keyboard.press('Control+z');
    await expect(page.locator('.semester-grid').getByText(/Bioinformatics Algorithms/)).toHaveCount(0);
  });

  test('keeps undated example slots omitted while exporting confirmed meetings', async ({ page }) => {
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Export timetable to calendar (.ics)' }).click();
    const preview = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(preview).toContainText('Not included');
    await expect(preview).toContainText('Meeting date range is not confirmed');
    await expect(preview.getByRole('button', { name: 'Download .ics' })).toBeEnabled();
  });

  test('timetable view exports only the active semester', async ({ page }) => {
    await page.route('**/api/unical-resolve', route => route.fulfill({ json: {
      ok: true, events: [{ vvId: '302796', schedule: [{
        day: 'Thursday', time: '08:15 - 10:00', room: 'Fixture room',
        from: '2026-09-17', until: '2026-12-17',
      }] }], errors: [],
    } }));
    await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
    await page.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=00302796');
    await page.getByRole('button', { name: 'Preview match' }).click();
    await page.getByRole('button', { name: 'Replace Sem 1' }).click();
    await page.getByRole('dialog', { name: /Replace Sem 1/ })
      .getByRole('button', { name: 'Replace Sem 1' }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    await page.getByRole('dialog', { name: 'Calendar export preview' }).getByRole('button', { name: 'Download .ics' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('timetable-s1');
    const path = await download.path();
    const calendar = await readFile(path!, 'utf8');
    expect(calendar).toContain('· S1 ·');
    expect(calendar).not.toContain('· S2 ·');
    expect(calendar).not.toContain('· S3 ·');
    expect(calendar).not.toContain('· S4 ·');
  });

  test('loads the example on its Fall 2026 start and Undo restores the previous term and plan', async ({ page }) => {
    await page.evaluate(() => {
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['ML-17165'], s2: [], s3: [], s4: [] }));
      localStorage.setItem('basel-start-term-v1:data-science', 'spring-2027');
    });
    await page.reload();
    const start = page.getByLabel('Start term');
    await expect(start).toHaveValue('spring-2027');
    await loadExampleOutline(page);
    await expect(start).toHaveValue('fall-2026');
    await expect(page.getByText(/All degree buckets satisfied \(120 CP\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Export timetable to calendar (.ics)' }).click();
    const preview = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(preview).toContainText('175 events');
    await preview.getByRole('button', { name: 'Close' }).click();
    await page.keyboard.press('Control+z');
    await expect(start).toHaveValue('spring-2027');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basel-plan-v7:data-science')!))).toEqual({ s1: ['ML-17165'], s2: [], s3: [], s4: [] });
  });

  test('retains a two-meeting UniCal import through reload and every reviewed calendar scope', async ({ page }) => {
    await page.route('**/api/unical-resolve', route => route.fulfill({ json: {
      ok: true, events: [{ vvId: '302021', schedule: [{
        day: 'Friday', time: '10:15 - 12:00', room: 'Fixture room',
        from: '2026-12-04', until: '2026-12-11',
      }] }], errors: [],
    } }));
    await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
    await page.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=302021');
    await page.getByRole('button', { name: 'Preview match' }).click();
    await page.getByRole('button', { name: 'Replace Sem 1' }).click();
    await page.getByRole('dialog', { name: /Replace Sem 1/ }).getByRole('button', { name: 'Replace Sem 1' }).click();
    const verify = async () => {
      await page.getByLabel('Timetable week date').fill('2026-11-30');
      for (const action of ['Export timetable to calendar (.ics)', 'Export Sem 1 (.ics)', /Download calendar for Univariate Time Series Analysis/i]) {
        await page.getByRole('button', { name: action }).first().click();
        const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
        await expect(dialog).toContainText('2 events · 2026-12-04 to 2026-12-11');
        const pending = page.waitForEvent('download');
        await dialog.getByRole('button', { name: 'Download .ics' }).click();
        const file = await pending;
        const calendar = await readFile((await file.path())!, 'utf8');
        expect(calendar).toContain('DTSTART;TZID=Europe/Zurich:20261204T101500');
        expect(calendar).toContain('UNTIL=20261211');
        expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(1);
      }
    };
    await verify();
    await page.reload();
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await verify();
  });

  test('timetable session preview omits only the selected undated course', async ({ page }) => {
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.getByRole('button', { name: /Download calendar for Computational Physics/i }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(dialog).toContainText('Computational Physics');
    await expect(dialog).toContainText('Meeting date range is not confirmed');
    await expect(dialog).not.toContainText('Concentration');
    await expect(dialog.getByRole('button', { name: 'Download .ics' })).toBeDisabled();
  });

  test('UniCal preview says how many matched courses UniCal actually updated', async ({ page }) => {
    // Fixture: two matched courses, UniCal returns a dated schedule for only one;
    // the other timed out and keeps catalog times.
    await page.route('**/api/unical-resolve', (route) =>
      route.fulfill({
        json: {
          ok: true,
          events: [
            { vvId: '302796', schedule: [{ day: 'Thursday', time: '08:15 - 10:00', room: '', from: '2026-09-17', until: '2026-12-17' }] },
            { vvId: '302775', schedule: [] },
          ],
          errors: [{ vvId: '302775', error: 'UniCal 302775 not resolved within 9 s' }],
        },
      }),
    );
    await clearPlanStorage(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
    await page.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=00302796%2C00302775');
    await page.getByRole('button', { name: 'Preview match' }).click();
    await expect(page.getByText(/2 courses matched/i)).toBeVisible();
    await expect(page.getByText('1 course updated from UniCal; 1 uses catalog times')).toBeVisible();
    await expect(page.getByText(/date ranges enriched from UniCal/i)).toHaveCount(0);

    // Applying carries the same count into the planner toast.
    await page.getByRole('button', { name: 'Replace Sem 1' }).click();
    await page
      .getByRole('dialog', { name: /Replace Sem 1 with .* UniCal course/ })
      .getByRole('button', { name: 'Replace Sem 1' })
      .click();
    const toast = page.locator('.toast');
    await expect(toast).toContainText('Sem 1 filled with 2 UniCal course(s)');
    await expect(toast).toContainText('1 with catalog times');
    await expect(toast).not.toContainText('date ranges from catalog');
  });

  for (const enriched of [true, false]) {
    test(`Import UniCal replaces Sem 1 with ${enriched ? 'resolver dates' : 'catalog fallback'}`, async ({ page }) => {
      const observedIds: number[][] = [];
      await page.route('**/api/unical-resolve', async (route) => {
        expect(route.request().method()).toBe('POST');
        const { eventIds } = route.request().postDataJSON();
        observedIds.push(eventIds.map(Number));
        // A synthetic later start distinguishes resolver data from the existing catalog.
        await route.fulfill({ json: { events: enriched ? [{
          vvId: '307587',
          schedule: [{ day: 'Monday', time: '14:15 - 16:00', room: '', from: '2026-10-05', until: '2026-12-14' }],
        }] : [] } });
      });
      await clearPlanStorage(page);
      await page.goto('/');
      await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
      const preview = page.getByRole('dialog', { name: 'Import UniCal link' });
      await expect(preview.getByText('How to get your link')).toBeVisible();
      await preview.getByLabel('UniCal URL').fill(
        'https://unical.unibas.ch/calendar?e=00302796%2C00302775%2C00301992%2C00302622%2C00301984%2C00301990%2C00302761%2C00302113%2C00303302',
      );
      await preview.getByRole('button', { name: 'Preview match' }).click();
      await expect(preview.getByText(/9 courses matched/i)).toBeVisible();
      expect(observedIds).toEqual([expect.arrayContaining([303302])]);
      await expect(preview.getByText(enriched ? /1 course updated from UniCal/i : /using catalog times/i)).toBeVisible();

      await preview.getByRole('button', { name: 'Replace Sem 1' }).click();
      await page.getByRole('dialog', { name: /Replace Sem 1 with .* UniCal course/ })
        .getByRole('button', { name: 'Replace Sem 1' }).click();
      await expect(page.getByRole('heading', { name: 'Weekly Timetable Preview' })).toBeVisible();

      const week = page.getByLabel('Timetable week date');
      const session = page.locator('.timetable-grid .tt-session[title^="Applied Programming Projects"]');
      await week.fill('2026-09-21');
      await expect(session).toHaveCount(enriched ? 0 : 1);
      await week.fill('2026-10-05');
      await expect(session).toHaveCount(1);
      await expect(session).toHaveAttribute('title', /Kollegienhaus, Seminarraum 103/);
    });
  }

  test('exports selected cross-list allocations in plan JSON v1', async ({ page }) => {
    await loadExampleOutline(page);
    const allocation = page.getByRole('combobox', { name: /Credit allocation for Numerical Methods for Partial Differential Equations/i });
    await allocation.selectOption('Electives in Data Science');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export plan JSON' }).click();
    const download = await downloadPromise;
    const path = await download.path();
    const exported = JSON.parse(await readFile(path!, 'utf8'));
    expect(exported.v).toBe(1);
    expect(exported.kind).toBe('baselcal-plan');
    expect(exported.programmeId).toBe('data-science');
    expect(exported.disclaimer).toMatch(/not an official University of Basel tool/i);
    expect(exported.notes).toBeUndefined();
    expect(exported.shortlist).toBeUndefined();
    expect(exported.version).toBeUndefined();
    expect(exported.plan.s3).toContainEqual({
      id: 'M-12246',
      allocatedModule: 'Electives in Data Science',
    });
  });

  test('export filename carries the programme id', async ({ page }) => {
    await loadExampleOutline(page);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export plan JSON' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('data-science');
  });

  test('share modal previews placements and discloses what the link omits', async ({ page }) => {
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Share plan' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/carries .* courses .* with their semester/)).toBeVisible();
    await expect(dialog.getByText(/Personal notes and wishlist stay/)).toBeVisible();
    await expect(dialog.getByText(/admission target stay/i)).toHaveCount(0);
    await expect(dialog.getByLabel('QR code for the share link')).toBeVisible();
    await expect(dialog.getByText(/too long for a share link/i)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('import shows an itemised kept/dropped/duplicates report', async ({ page }, testInfo) => {
    const payload = {
      version: 3,
      plan: { s1: ['ML-45401'], s2: ['ML-45401', 'NOPE-99999'], s3: [], s4: [] },
      notes: {},
      shortlist: [],
      admissionTarget: 0,
    };
    const filePath = testInfo.outputPath('import-plan.json');
    await writeFile(filePath, JSON.stringify(payload));
    await page.locator('input[type="file"]').setInputFiles(filePath);
    // Custom confirm dialog (replaced the native confirm in Phase 4).
    await page
      .getByRole('dialog', { name: 'Import this plan file?', exact: true })
      .getByRole('button', { name: 'Import plan' })
      .click();
    const report = page.getByRole('dialog', { name: 'Plan imported' });
    await expect(report).toBeVisible();
    await expect(report.getByText('Kept — 1 course')).toBeVisible();
    await expect(report.getByText('Dropped unknown references — 1')).toBeVisible();
    await expect(report.getByText('Skipped duplicate placements — 1')).toBeVisible();
    await expect(report.getByText('NOPE-99999')).toBeVisible();
    await expect(report.getByText(/Bioinformatics Algorithms \(45401\)/)).toHaveCount(2);
    await report.getByRole('button', { name: 'Close' }).click();
    await expect(report).toHaveCount(0);
  });

  test('oversized share links fall back to plan JSON download', async ({ page }) => {
    await page.goto(`/?${'q'.repeat(2400)}`);
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Share plan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Share plan' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/too long for a share link/i)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Copy link' })).toHaveCount(0);
    await expect(dialog.getByLabel('QR code for the share link')).toHaveCount(0);
    const downloadPromise = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download plan JSON' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('data-science');
  });

  test('malformed stored notes/wishlist fall back instead of crashing', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('basel-notes-v7:data-science', '["not","a","record"]');
      localStorage.setItem('basel-shortlist-v7:data-science', '{"oops":true}');
    });
    await page.reload();
    await expect(page.getByRole('button', { name: /Course Discovery/i })).toBeVisible();
    await expect(page.locator('.semester-grid')).toBeVisible();
    await expect.poll(async () =>
      page.evaluate(() => localStorage.getItem('basel-shortlist-v7:data-science')),
    ).toBe('[]');
    await expect.poll(async () =>
      page.evaluate(() => localStorage.getItem('basel-notes-v7:data-science')),
    ).toBe('{}');
  });
});

test.describe('catalogue search details', () => {
  for (const [field, query] of [
    ['lecturer', 'gianluca crippa'],
    ['description', 'topologische grundbegriffe'],
    ['syllabus', 'use proof techniques'],
    ['room without accents', 'alte universitat, horsaal'],
  ]) {
    test(`matches ${field}`, async ({ page }) => {
      await page.goto('/');
      const search = page.getByLabel('Search courses');
      const results = page.locator('.catalog-panel');
      const title = field === 'description' ? 'Analysis II' : 'Analysis I';
      await search.fill(field === 'description' ? '10490' : '10489');
      await expect(results.getByText(title, { exact: true }).first()).toBeVisible();
      // Wait for the debounced catalogue to clear before the positive assertion.
      await search.fill('no-course-matches-this-5632');
      await expect(results.getByText('No courses match your filters')).toBeVisible();
      await search.fill(query);
      await expect(results.getByText(title, { exact: true }).first()).toBeVisible({ timeout: 3000 });
    });
  }
});

test('completed courses change earned CP, survive reload and return with Undo', async ({ page }) => {
  await page.goto('/');
  await loadExampleOutline(page);
  const metric = page.locator('.metric').filter({ hasText: 'MSc Total' });
  const card = page.locator('.semester-grid .course-card').filter({ hasText: '12246' }).first();
  const mark = card.getByRole('button', { name: /^Completed:/ });
  // loadExampleOutline returns once the dialog is confirmed, before the plan
  // renders; read the planned total only after the metric shows the plan.
  await expect(metric).toContainText('0 CP completed / 120 CP planned');
  const planned = await metric.locator('.metric-value').textContent();
  await mark.focus();
  await page.keyboard.press('Space');
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
  await expect(metric).toContainText('8 CP completed / 120 CP planned');
  await expect(page.getByText('All degree buckets satisfied (120 CP).')).toBeVisible();
  await expect(metric.locator('.metric-value')).toHaveText(planned ?? '');
  await page.reload();
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
  await card.getByRole('button', { name: /^Details for/ }).click();
  const dialog = page.getByRole('dialog');
  const detailMark = dialog.getByRole('button', { name: /^Completed:/ });
  await expect(detailMark).toHaveAttribute('aria-pressed', 'true');
  await detailMark.press('Space');
  await expect(detailMark).toHaveAttribute('aria-pressed', 'false');
  await detailMark.press('Space');
  await page.keyboard.press('Escape');
  await card.getByRole('button', { name: /^Remove / }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basel-completed-v1:data-science') ?? '{}'))).toEqual({});
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
  await expect(metric.locator('.metric-value')).toHaveText(planned ?? '');
});
