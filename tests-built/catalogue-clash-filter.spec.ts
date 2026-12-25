import { expect, test, type Page } from '@playwright/test';

const planKey='basel-plan-v7:data-science';
const startKey='basel-start-term-v1:data-science';
const completionKey='basel-completed-v1:data-science';
async function seed(page:Page,width:number){
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.evaluate(({planKey,startKey,completionKey})=>{
    localStorage.setItem('basel-active-programme-v1','data-science');
    localStorage.setItem(planKey,JSON.stringify({s1:['S-45402'],s2:['E-58920'],s3:[],s4:[]}));
    localStorage.setItem(startKey,'fall-2026');
    localStorage.setItem(completionKey,JSON.stringify({'S-45402':true}));
  },{planKey,startKey,completionKey});
  await page.reload();
  if(width===390) await page.locator('summary.catalog-summary').press('Enter');
}
const storage=(page:Page)=>page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),[planKey,startKey,completionKey]);
for(const width of [390,1280]){
  test('screen listed dated clashes against only the selected semester '+width,async({page})=>{
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await seed(page,width);
    const before=await storage(page);
    const catalog=page.locator('.catalog-panel');
    const search=catalog.getByRole('textbox',{name:'Search courses'});
    const sem=catalog.getByRole('combobox',{name:'Filter by semester offering'});
    const hide=catalog.getByRole('checkbox',{name:'Hide listed dated clashes'});
    await expect(hide).toBeDisabled();
    await sem.selectOption('s2');
    await search.fill('74535');
    const physical=catalog.locator('.catalog-list').getByText('From Data to Physical Models in Biology',{exact:true});
    await expect(physical).toBeVisible();
    await hide.focus();
    await page.keyboard.press('Space');
    await expect(hide).toBeChecked();
    await expect(hide).toBeFocused();
    await expect(physical).toHaveCount(0);
    await expect(catalog.getByText('Undated or other-term times remain; verify schedules.')).toBeVisible();
    await hide.uncheck();
    await expect(physical).toBeVisible();
    await hide.check();
    await sem.selectOption('s4');
    // Same published Spring 2027 times are not proof of a later-term clash.
    await expect(physical).toBeVisible();
    await expect(hide).toBeChecked();
    await sem.selectOption('s1');
    await search.fill('12246');
    const numerical=catalog.locator('.catalog-list').getByText('Numerical Methods for Partial Differential Equations',{exact:true});
    // An undated weekly hint stays visible even against a dated DIS slot.
    await expect(numerical).toBeVisible();
    await sem.selectOption('');
    await expect(hide).not.toBeChecked();
    await expect(hide).toBeDisabled();
    await sem.selectOption('s2');
    await search.fill('74535');
    await hide.check();
    const clear=catalog.getByRole('button',{name:'Clear search & filters'});
    await expect(clear).toBeVisible();
    await clear.press('Enter');
    await expect(search).toBeFocused();
    await expect(sem).toHaveValue('');
    await expect(hide).not.toBeChecked();
    expect(await storage(page)).toEqual(before);
    expect(errors).toEqual([]);
  });
}
