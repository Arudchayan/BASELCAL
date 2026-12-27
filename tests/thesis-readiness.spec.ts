import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`shows read-only thesis thresholds and Prep separately at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const plan = {
      s1: [{ id: 'M-12246', allocatedModule: 'Electives in Data Science' }, 'M-79161', 'ML-77778', 'S-67924', 'E-11680', 'E-69469', 'E-25637', 'AD-62060'],
      s2: ['ML-PROJ12', 'S-17164', 'S-15729'],
      s3: ['M-66096', 'ML-66937', 'E-20901', 'E-11681', 'E-28935', 'T-PREP'],
      s4: ['T-THESIS', 'E-44811'],
    };
    const all = Object.values(plan).flat().map(item => typeof item === 'string' ? item : item.id);
    for (const [cp, missing, prep] of [
      [75, ['M-12246', 'E-11681'], true],
      [76, ['M-12246', 'E-28935'], false],
      [76, ['M-12246', 'E-28935'], true],
      [83, ['E-11681'], true],
      [84, ['E-28935'], true],
    ] as const) {
      const marks = Object.fromEntries(all.filter(id => !(missing as readonly string[]).includes(id) && (prep || id !== 'T-PREP')).map(id => [id, true]));
      await page.evaluate(({ plan, marks }) => {
        localStorage.setItem('basel-plan-v7:data-science', JSON.stringify(plan));
        localStorage.setItem('basel-completed-v1:data-science', JSON.stringify(marks));
      }, { plan, marks });
      await page.reload();
      const checklist = page.getByRole('region', { name: 'Thesis readiness' });
      await expect(checklist).toContainText(`marked ${cp} taught-module CP completed`);
      await expect(checklist).toContainText(cp >= 76 && prep ? 'Start (76 CP + Thesis Prep): Checklist met' :
        `Start (76 CP + Thesis Prep): ${Math.max(76 - cp, 0)} CP short; Prep ${prep ? 'marked complete' : 'not marked complete'}`);
      await expect(checklist).toContainText(cp >= 84 ? 'Presentation (84 CP): Credit threshold met' :
        `Presentation (84 CP): ${84 - cp} CP short`);
      const before = await page.evaluate(() => [localStorage.getItem('basel-plan-v7:data-science'), localStorage.getItem('basel-completed-v1:data-science')]);
      await checklist.scrollIntoViewIfNeeded();
      expect(await checklist.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => [localStorage.getItem('basel-plan-v7:data-science'), localStorage.getItem('basel-completed-v1:data-science')])).toEqual(before);
    }
  });
}
