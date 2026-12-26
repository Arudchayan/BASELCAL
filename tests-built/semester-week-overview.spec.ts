import { expect, test, type Page } from '@playwright/test';

const planKey='basel-plan-v7:data-science';
const startKey='basel-start-term-v1:data-science';
const completionKey='basel-completed-v1:data-science';
async function seed(page:Page,width:number,start:string,plan:object){
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.evaluate(({planKey,startKey,completionKey,start,plan})=>{
    localStorage.setItem('basel-active-programme-v1','data-science');
    localStorage.setItem(planKey,JSON.stringify(plan));
    localStorage.setItem(startKey,start);
    localStorage.setItem(completionKey,JSON.stringify({'E-58920':true}));
  },{planKey,startKey,completionKey,start,plan});
  await page.reload();
  await page.getByRole('button',{name:'Timetable view'}).click();
}
const storage=(page:Page)=>page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),[planKey,startKey,completionKey]);
for(const width of [390,1280]){
  test('semester overview reveals dated clash weeks and opens the existing grid '+width,async({page})=>{
    await seed(page,width,'fall-2026',{s1:[],s2:['E-58920','E-74535'],s3:[],s4:[]});
    const before=await storage(page);
    await page.getByRole('group',{name:'Timetable semester'}).getByRole('button',{name:'Sem 2',exact:true}).click();
    const week=page.getByLabel('Timetable week date');
    await week.fill('2027-02-22');
    await expect(page.getByText(/timetable conflicts? this week/)).toHaveCount(0);
    const summary=page.locator('summary').filter({hasText:'Semester overview'});
    await expect(summary).toContainText('7 of 16 weeks with known clashes');
    await expect(summary).toContainText('Peak 17 h');
    await summary.press('Enter');
    const list=page.getByRole('list',{name:'Semester scheduled weeks'});
    const rows=list.getByRole('button');
    await expect(rows).toHaveCount(16);
    expect(await rows.evaluateAll(buttons => buttons.every(button => {
      const rect = button.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth + 1 && button.scrollWidth <= button.clientWidth + 1;
    }))).toBe(true);
    const first=rows.filter({hasText:'Week of 2027-02-22'});
    await expect(first).toContainText('2.5 h contact · 0 known clashes');
    await expect(first).toHaveAttribute('aria-pressed','true');
    const block=rows.filter({hasText:'Week of 2027-02-01'});
    await expect(block).toContainText('17 h contact · 0 known clashes');
    await expect(block).toContainText('Outside teaching window');
    await expect(block).toContainText('Peak');
    await summary.focus();
    await page.keyboard.press('Tab');
    await expect(block).toBeFocused();
    await block.press('Enter');
    await expect(week).toHaveValue('2027-02-01');
    await expect(block).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.tt-session').filter({hasText:'Causal Inference for Policy Evaluation'})).toHaveCount(4);
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await first.press('Enter');
    const firstClash=rows.filter({hasText:'Week of 2027-03-01'});
    await page.keyboard.press('Tab');
    await expect(firstClash).toBeFocused();
    await expect(firstClash).toContainText('First clash');
    await firstClash.press('Space');
    await expect(firstClash).toHaveAttribute('aria-pressed','true');
    await expect(firstClash).toBeFocused();
    await expect(first).toHaveAttribute('aria-pressed','false');
    await expect(week).toHaveValue('2027-03-01');
    await expect(page.getByText('1 timetable conflict this week')).toBeVisible();
    const clashRows=rows.filter({hasText:/1 known clash/});
    await expect(clashRows).toHaveCount(7);
    const breakRow=rows.filter({hasText:'Week of 2027-03-29'});
    await expect(breakRow).toContainText('0 h contact · 0 known clashes');
    await breakRow.press('Enter');
    await expect(week).toHaveValue('2027-03-29');
    await expect(page.getByText(/timetable conflicts? this week/)).toHaveCount(0);
    const peak=rows.filter({hasText:'Week of 2027-03-08'});
    await expect(peak).toContainText('6 h contact');
    await expect(peak).not.toContainText('Peak');
    await peak.press('Enter');
    await expect(week).toHaveValue('2027-03-08');
    await expect(page.getByText('1 timetable conflict this week')).toBeVisible();
    await page.getByRole('button',{name:'Next week',exact:true}).press('Enter');
    await expect(week).toHaveValue('2027-03-15');
    await expect(rows.filter({hasText:'Week of 2027-03-15'})).toHaveAttribute('aria-pressed','true');
    expect(await storage(page)).toEqual(before);
  });

  test('alternate start, incomplete schedule and unpublished term are explicit '+width,async({page})=>{
    await seed(page,width,'spring-2027',{s1:['E-58920','E-74535','ML-PROJ12'],s2:[],s3:[],s4:[]});
    const before=await storage(page);
    const summary=page.locator('summary').filter({hasText:'Semester overview'});
    await expect(summary).toContainText('7 of 16 weeks with known clashes');
    await summary.press('Enter');
    await expect(page.getByText(/Schedule incomplete or no teaching slots/)).toContainText('Zero known clashes does not guarantee');
    await expect(page.getByRole('list',{name:'Semester scheduled weeks'}).getByRole('button')).toHaveCount(16);
    // Another term uses its own published dates rather than the first term.
    const semesterGroup=page.getByRole('group',{name:'Timetable semester'});
    await semesterGroup.getByRole('button',{name:/Sem 2/}).click();
    await expect(summary).toContainText('0 of 14 weeks with known clashes');
    await expect(page.getByText(/Week of 2027-09-20/)).toBeVisible();
    expect(await storage(page)).toEqual(before);

    await seed(page,width,'spring-2032',{s1:[],s2:[],s3:[],s4:[]});
    await page.getByRole('group',{name:'Timetable semester'}).getByRole('button',{name:/Sem 2/}).click();
    await expect(page.getByText(/Provisional term: teaching dates are unpublished/)).toBeVisible();
    await expect(summary).toHaveCount(0);
    await expect(page.getByRole('list',{name:'Semester scheduled weeks'})).toHaveCount(0);
  });
}
