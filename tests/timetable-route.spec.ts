import { expect, test, type Page } from '@playwright/test';

type SeedPlan = {
  s1?: string[];
  s2?: string[];
  s3?: string[];
  s4?: string[];
};

async function openTimetableWithPlan(page: Page, plan: SeedPlan) {
  await page.addInitScript((seed) => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify(seed));
  }, plan);
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await expect(page.getByRole('heading', { name: 'Weekly Timetable Preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Show campus map and route' }).click();
}

test.describe('timetable and campus route consistency', () => {
  test('sorts the campus route chronologically and calculates breaks from the next class', async ({ page }) => {
    await openTimetableWithPlan(page, {
      s1: ['AD-10489-1', 'S-15731', 'E-55662', 'AD-62060'],
    });

    await page.getByLabel('Timetable week date').fill('2026-09-14');
    await page.locator('.campus-route__days').getByRole('tab', { name: 'Fri' }).click();

    const timeline = page.locator('.campus-route__timeline');
    await expect(timeline.locator('.route-stop__body > strong')).toHaveText([
      'Analysis I',
      'Scientific Computing',
      'Applied Mathematics and Informatics in Drug Discovery',
      'Multimedia Retrieval',
    ]);
    await expect(timeline).toContainText('1h 15m break: University Medical Library');
    await expect(timeline).not.toContainText('5h 15m break');
  });

  test('uses the selected timetable week for campus routes', async ({ page }) => {
    await openTimetableWithPlan(page, {
      s1: ['AD-11037', 'AD-20980'],
    });

    const week = page.getByLabel('Timetable week date');
    await week.fill('2026-09-14');
    await page.locator('.campus-route__days').getByRole('tab', { name: 'Tue' }).click();
    let stops = page.locator('.campus-route__timeline .route-stop__body > strong');
    await expect(stops).toHaveText(['Scientific Computing']);
    await expect(stops).not.toContainText('Analysis I (Standardprogramm)');

    await week.fill('2026-09-21');
    await expect(stops).toHaveText(['Scientific Computing', 'Analysis I (Standardprogramm)']);
  });

  test('keeps an unmapped room visible and does not invent a walking route', async ({ page }) => {
    await openTimetableWithPlan(page, { s1: ['AD-62061'] });
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await page.getByLabel('Timetable week date').fill('2027-02-24');
    await page.locator('.campus-route__days').getByRole('tab', { name: 'Wed' }).click();

    const timeline = page.locator('.campus-route__timeline');
    await expect(timeline).toContainText('Algorithms and Data Structures');
    await expect(timeline).toContainText('Location not mapped');
    await expect(page.locator('.campus-route__notice')).toContainText('Pharmazentrum');
    await expect(page.locator('.campus-route__summary')).toContainText('Route unavailable for this day');
    await expect(timeline.locator('.route-leg')).toHaveCount(0);
  });

  test('hides walking suggestions when classes overlap', async ({ page }) => {
    await openTimetableWithPlan(page, {
      s2: ['AD-10906', 'ML-17165', 'ML-13548'],
    });
    await page.locator('.segmented').getByRole('button', { name: 'Sem 2' }).click();
    await page.locator('.campus-route__days').getByRole('tab', { name: 'Wed' }).click();

    await expect(page.locator('.campus-route__notice')).toContainText('classes overlap on Wednesday');
    await expect(page.locator('.campus-route__summary')).toContainText('Route unavailable for this day');
    await expect(page.locator('.campus-route__timeline .library-break')).toHaveCount(0);
    await expect(page.locator('.campus-route__timeline .route-leg')).toHaveCount(0);
  });
});

test('shows imported weekend clashes in the grid and mobile agenda only when active', async ({ page }) => {
  const saturday = { day: 'Saturday', time: '10:00 - 12:00', room: 'Fixture studio', from: '2026-09-19', until: '2026-09-19' };
  const sunday = { day: 'Sunday', time: '13:00 - 14:00', room: 'Fixture seminar room', from: '2026-09-20', until: '2026-09-20' };
  await page.route('**/api/unical-resolve', (route) => route.fulfill({
    json: { events: [
      { vvId: '302796', schedule: [saturday, sunday] },
      { vvId: '302775', schedule: [{ ...saturday, time: '11:00 - 13:00' }] },
    ] },
  }));
  await openTimetableWithPlan(page, { s1: ['AD-10489-1'] });
  const headings = page.locator('.tt-day-head');
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  await expect(headings).toHaveText(weekdays);

  await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
  await page.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=00302796,00302775');
  await page.getByRole('button', { name: 'Preview match' }).click();
  await expect(page.getByText(/2 courses matched/i)).toBeVisible();
  await page.getByRole('button', { name: 'Replace Sem 1' }).click();
  await page.getByRole('dialog', { name: /Replace Sem 1 with .* UniCal course/ })
    .getByRole('button', { name: 'Replace Sem 1' }).click();

  const week = page.getByLabel('Timetable week date');
  await week.fill('2026-09-14');
  await expect(headings).toHaveText([...weekdays, 'Saturday', 'Sunday']);
  await expect(page.getByText(/Saturday:.*overlaps/)).toBeVisible();
  await expect(page.locator('.tt-session--conflict').and(page.getByTitle(/10:00 - 12:00/))).toHaveCount(1);

  await week.fill('2026-09-21');
  await expect(headings).toHaveText(weekdays);
  await expect(page.getByText(/Saturday:.*overlaps/)).toHaveCount(0);

  await week.fill('2026-09-14');
  await page.setViewportSize({ width: 390, height: 844 });
  const agenda = page.locator('.timetable-agenda');
  await expect(agenda.getByRole('heading', { name: 'Saturday' })).toBeVisible();
  const sundaySection = agenda.locator('section').filter({ has: page.getByRole('heading', { name: 'Sunday' }) });
  await sundaySection.getByRole('button', { name: /Analysis I.*Course details/ }).click();
  await expect(page.getByRole('dialog').getByText('This course has a weekend session.')).toBeVisible();
});

test('undated imported meetings and clashes stay inside teaching weeks on desktop and mobile', async ({ page }) => {
  const thursday = { day: 'Thursday', time: '10:00 - 12:00', room: 'Synthetic room' };
  await page.route('**/api/unical-resolve', (route) => route.fulfill({
    json: { events: [
      { vvId: '302796', schedule: [thursday] },
      { vvId: '302775', schedule: [{ ...thursday, time: '11:00 - 13:00' }] },
    ] },
  }));
  await page.route(/^https:\/\//, (route) => route.abort());
  await openTimetableWithPlan(page, { s1: ['AD-10489-1'] });
  await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
  await page.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=00302796,00302775');
  await page.getByRole('button', { name: 'Preview match' }).click();
  await expect(page.getByText(/2 courses matched/i)).toBeVisible();
  await page.getByRole('button', { name: 'Replace Sem 1' }).click();
  await page.getByRole('dialog', { name: /Replace Sem 1 with .* UniCal course/ })
    .getByRole('button', { name: 'Replace Sem 1' }).click();

  const week = page.getByLabel('Timetable week date');
  const clashes = page.getByText(/Thursday:.*overlaps/);
  const grid = page.locator('.tt-session--conflict');
  await week.fill('2026-09-07');
  await expect(clashes).toHaveCount(0);
  await expect(grid).toHaveCount(0);
  await week.fill('2026-09-14');
  await expect(clashes).toBeVisible();
  await expect(grid).toHaveCount(2);

  await page.setViewportSize({ width: 390, height: 844 });
  const agenda = page.locator('.timetable-agenda');
  await expect(agenda.getByText('Synthetic room', { exact: true })).toHaveCount(2);
  await week.fill('2027-01-04');
  await expect(clashes).toHaveCount(0);
  await expect(agenda.getByText('Synthetic room', { exact: true })).toHaveCount(0);
});

test('shows all four Spring intensive meetings before the lecture weeks', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s2: ['E-58920', 'ML-17165'] }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.locator('.segmented').getByRole('button', { name: 'Sem 2', exact: true }).click();
  const week = page.getByLabel('Timetable week date');
  await week.fill('2027-02-01');
  const gridCards = page.locator('.tt-session');
  await expect(gridCards).toHaveCount(4);
  await expect(gridCards.filter({ hasText: 'Causal Inference' })).toHaveCount(4);
  for (const card of await gridCards.all()) await expect(card).toHaveAttribute('title', /08:45.*13:00/s);
  const notMeeting = page.getByText('Not meeting in week of 2027-02-01').locator('..');
  await expect(notMeeting).toContainText('Machine Learning');
  await expect(notMeeting).not.toContainText('Causal Inference');
  await week.fill('2027-02-08');
  await expect(gridCards).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await week.fill('2027-02-01');
  const agenda = page.getByLabel('Day-by-day agenda view');
  await expect(agenda.locator('.timetable-agenda__heading')).toHaveText(['Monday', 'Tuesday', 'Wednesday', 'Thursday']);
  await expect(agenda.locator('.timetable-agenda__item').filter({ hasText: 'Causal Inference' })).toHaveCount(4);
});
