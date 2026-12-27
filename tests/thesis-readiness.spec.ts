import { expect, test } from '@playwright/test';

const plan = {
  s1: [{ id: 'M-12246', allocatedModule: 'Electives in Data Science' }, 'M-79161', 'ML-77778', 'S-67924', 'E-11680', 'E-69469', 'E-25637', 'AD-62060'],
  s2: ['ML-PROJ12', 'S-17164', 'S-15729'],
  s3: ['M-66096', 'ML-66937', 'E-20901', 'E-11681', 'E-28935', 'T-PREP'],
  s4: ['T-THESIS', 'E-44811'],
};
const all = Object.values(plan).flat().map(item => typeof item === 'string' ? item : item.id);

for (const width of [390, 1280]) {
  for (const [cp, missing, prep] of [
    [75, ['M-12246', 'E-11681'], true],
    [76, ['M-12246', 'E-28935'], false],
    [76, ['M-12246', 'E-28935'], true],
    [83, ['E-11681'], true],
    [84, ['E-28935'], true],
  ] as const) {
    test(`shows ${cp} taught CP and Prep ${prep ? 'done' : 'pending'} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const marks = Object.fromEntries(all.filter(id => !(missing as readonly string[]).includes(id) && (prep || id !== 'T-PREP')).map(id => [id, true]));
      await page.addInitScript(({ plan, marks }) => {
        localStorage.setItem('basel-plan-v7:data-science', JSON.stringify(plan));
        localStorage.setItem('basel-completed-v1:data-science', JSON.stringify(marks));
      }, { plan, marks });
      await page.goto('/');
      const checklist = page.getByRole('region', { name: 'Thesis readiness' });
      await expect(checklist).toContainText(`marked ${cp} taught-module CP completed`);
      await expect(checklist).toContainText(cp >= 76 ? 'Start (76 CP) · Credit threshold met' : `Start (76 CP) · ${76 - cp} CP short`);
      await expect(checklist).toContainText(prep ? 'Prep marked complete' : 'Prep not marked complete');
      await expect(checklist).toContainText(cp >= 84 ? 'Presentation (84 CP) · Credit threshold met' :
        `Presentation (84 CP) · ${84 - cp} CP short`);
      if (cp === 84) {
        const electives = page.locator('.metric').filter({ hasText: 'Electives' });
        await expect(electives.locator('.metric-value')).toHaveText('29');
        await expect(electives).toContainText('28 earned');
      }
      const before = await page.evaluate(() => [localStorage.getItem('basel-plan-v7:data-science'), localStorage.getItem('basel-completed-v1:data-science')]);
      await checklist.scrollIntoViewIfNeeded();
      expect(await checklist.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      const source = checklist.getByRole('link', { name: /Study plan/ });
      await source.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(source).toBeFocused();
      expect(await page.evaluate(() => [localStorage.getItem('basel-plan-v7:data-science'), localStorage.getItem('basel-completed-v1:data-science')])).toEqual(before);
    });
  }
}

test('shows missing taught credits, Prep and admission conditions for an early thesis', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['T-THESIS'], s2: [], s3: [], s4: [] }));
    localStorage.setItem('basel-ds-admission-target', '8');
  });
  await page.goto('/');
  const checklist = page.getByRole('region', { name: 'Thesis readiness' });
  await expect(checklist).toContainText('0 taught-module CP are planned before Semester 1');
  await expect(checklist).toContainText('Prep missing from plan');
  await expect(checklist).toContainText('8 admission CP outstanding');
  await expect(checklist).toContainText('Add 84 taught CP to the plan');
});
