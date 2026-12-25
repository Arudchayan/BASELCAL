import { expect, test, type Page } from '@playwright/test';

const key='basel-plan-v7:data-science';
const completedKey='basel-completed-v1:data-science';
const notesKey='basel-notes-v7:data-science';
const stored=(page:Page,k=key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k) || 'null'),k);
const base={s1:['M-13358'],s2:['ML-45401'],s3:['AD-11037',{id:'M-12246',allocatedModule:'Electives in Data Science'}],s4:[]};
const marks={'AD-11037':true,'M-12246':true};
const notes={'AD-11037':'Synthetic later note'};
const dateRows=[{day:'Thursday',time:'08:15 - 10:00',room:'Synthetic room',from:'2026-09-17',until:'2026-12-17'}];
async function open(page:Page,width:number,plan:object=base) {
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/unical-resolve',route=>route.fulfill({json:{events:[{vvId:'302796',schedule:dateRows},{vvId:'302775',schedule:dateRows},{vvId:'302777',schedule:dateRows}]}}));
  await page.goto('/');
  await page.evaluate(({key,completedKey,notesKey,plan,marks,notes})=>{
    localStorage.setItem('basel-active-programme-v1','data-science');
    localStorage.setItem(key,JSON.stringify(plan));
    localStorage.setItem(completedKey,JSON.stringify(marks));
    localStorage.setItem(notesKey,JSON.stringify(notes));
  },{key,completedKey,notesKey,plan,marks,notes});
  await page.reload();
  const before=await stored(page);
  if (width===390) await page.getByRole('button',{name:'More',exact:true}).press('Enter');
  await page.getByRole('button',{name:'Import UniCal calendar link'}).press('Enter');
  const dialog=page.getByRole('dialog',{name:'Import UniCal link'});
  return {before,dialog,field:dialog.getByLabel('UniCal URL'),preview:dialog.getByRole('button',{name:'Preview match'}),apply:dialog.getByRole('button',{name:'Replace Sem 1',exact:true}),all:dialog.getByRole('button',{name:'Select all',exact:true}),none:dialog.getByRole('button',{name:'Select none',exact:true}),status:dialog.getByRole('status')};
}
for(const width of [390,1280]){
 test('only eligible matches imported; later placement/allocation/completion survive reload '+width,async({page})=>{
   const ui=await open(page,width);
   await ui.field.fill('302775');
   await ui.preview.press('Enter');
   const blocked=ui.dialog.getByRole('checkbox',{name:/11037.*Already planned in Sem 3/});
   await expect(blocked).toBeDisabled();
   await expect(blocked).not.toBeChecked();
   await expect(ui.status).toContainText('0 of 1 selected');
   await expect(ui.apply).toBeDisabled();
   await expect(ui.all).toBeDisabled();
   await ui.apply.evaluate((button:HTMLButtonElement)=>button.click());
   expect(await stored(page)).toEqual(ui.before);
   expect(await stored(page,completedKey)).toEqual(marks);

   await ui.field.fill('302796,302775,302777');
   await ui.preview.press('Enter');
   await expect(ui.dialog.getByRole('checkbox')).toHaveCount(3);
   const eligible=ui.dialog.getByRole('checkbox',{name:/10489/});
   const other=ui.dialog.getByRole('checkbox',{name:/12246.*Already planned in Sem 3/});
   await expect(eligible).toBeChecked();
   await expect(blocked).toBeDisabled();await expect(blocked).not.toBeChecked();
   await expect(other).toBeDisabled();await expect(other).not.toBeChecked();
   await expect(ui.status).toContainText('1 of 3 selected');
   await expect(ui.status).toContainText('1 course updated from UniCal');
   await ui.none.press('Enter'); await expect(ui.apply).toBeDisabled();
   await ui.all.press('Enter'); await expect(eligible).toBeChecked();await expect(other).not.toBeChecked();
   await ui.apply.press('Enter');
   const confirm=page.getByRole('dialog',{name:'Replace Sem 1 with 1 UniCal course(s)?'});
   await expect(confirm).toContainText('Sem 2–4 stay unchanged.');
   await confirm.getByRole('button',{name:'Replace Sem 1',exact:true}).press('Enter');
   await expect.poll(async()=> (await stored(page)).s1[0]?.id).toBe('AD-10489-1');
   const after=await stored(page);
   expect(after.s1).toHaveLength(1);
   expect(after.s1[0].unical.rows).toEqual(expect.arrayContaining([expect.objectContaining({room:'Synthetic room'})]));
   for(const sem of ['s2','s3','s4'])expect(after[sem]).toEqual(ui.before[sem]);
   await page.reload();
   expect(await stored(page)).toEqual(after);
   expect(await stored(page,completedKey)).toEqual(marks);
   expect(await stored(page,notesKey)).toEqual(notes);
 });
 test('stale confirmation is refused when its selected S1 course moves to S3 '+width,async({page})=>{
   const ui=await open(page,width,{...base,s1:['M-13358','AD-10489-1']});
   await ui.field.fill('302796');
   await ui.preview.press('Enter');
   await expect(ui.dialog.getByRole('checkbox',{name:/10489/})).toBeChecked();
   await ui.apply.press('Enter');
   const confirm=page.getByRole('dialog',{name:'Replace Sem 1 with 1 UniCal course(s)?'});
   // A pending/background board edit completes while the confirmation is open.
   const move=page.getByLabel(/Move .*10489.* to another semester/);
   await move.evaluate((select:HTMLSelectElement)=>{select.value='s3';select.dispatchEvent(new Event('change',{bubbles:true}));});
   await expect.poll(async()=> (await stored(page)).s3).toContain('AD-10489-1');
   const newer=await stored(page);
   await confirm.getByRole('button',{name:'Replace Sem 1',exact:true}).press('Enter');
   await expect(page.getByText(/Plan or selection changed/)).toBeVisible();
   await expect(ui.dialog).toBeVisible();
   await expect(ui.dialog.getByRole('checkbox',{name:/10489.*Already planned in Sem 3/})).toBeDisabled();
   await expect(ui.apply).toBeDisabled();
   expect(await stored(page)).toEqual(newer);
   await page.reload();
   expect(await stored(page)).toEqual(newer);
   expect(await stored(page,completedKey)).toEqual(marks);
 });
}
