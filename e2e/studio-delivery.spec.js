import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {importPptx} from '../lib/pptx.js';
import {approveOutline,startWorkflow} from '../core/workflow.js';

async function exportedSlides(page){
 const download=page.waitForEvent('download');
 await page.locator('#export-selected').click();
 const pptx=await importPptx(await readFile(await (await download).path()));
 return pptx.slides;
}
for(const local of [true,false]){
 test(`${local?'Local':'Static'} studio exports current edits and review drafts without finalizing`,async({page})=>{
  await page.setViewportSize({width:local?1440:390,height:844});
  await page.goto(local?'/':'http://127.0.0.1:4174/dist/');
  if(!local)await page.locator('#language').click();
  await page.locator('[data-theme=editorial]').click();
  await page.locator('#workflow-resume').click();
  await page.locator('[data-design-slide="2"]').click();
  await page.locator('#design-title').fill('Latest draft');
  await page.locator('#design-download').click({timeout:2500});
  await expect(page.locator('#export-include-notes')).not.toBeChecked();
  await page.locator('#export-current').click();
  await expect(page.locator('#export-range')).toHaveValue('3');
  const selected=await exportedSlides(page);
  expect(selected).toHaveLength(1);
  expect(selected[0]).toMatchObject({title:'Latest draft',notes:''});
  await expect(page.locator('#design-title')).toHaveValue('Latest draft');
  await page.locator('.workflow-steps button').last().click();
  await page.locator('#review-download').click();
  await expect(page.locator('#export-range')).toHaveValue('1-6');
  await page.locator('#export-include-notes').check();
  const full=await exportedSlides(page);
  expect(full).toHaveLength(6);
  expect(full[2].title).toBe('Latest draft');
  expect(full[2].notes).not.toBe('');
  await expect(page.locator('#workflow-finalize')).toBeEnabled();
  await expect(page.locator('#present')).toBeHidden();
  await expect(page.locator('#rehearse')).toBeHidden();
 });
}
test('review puts the broken page first, keeps its explanation after a render check and focuses the missing title',async({page})=>{
 await page.goto('/');
 await page.locator('#new-deck').click();
 await page.locator('#slide-title').fill('First page');
 await page.locator('#add-slide').click();
 await page.locator('#slide-title').fill('');
 await page.locator('#review-deck').click();
 const issue=page.locator('#review-blockers button');
 await expect(issue).toHaveText(/第 2 頁.*標題/,{timeout:2500});
 await page.locator('#review-render').click();
 await expect(page.locator('#review-summary')).toContainText('定稿');
 await expect(page.locator('#workflow-finalize')).toBeDisabled();
 await issue.click();
 await expect(page.locator('#slide-title')).toBeFocused();
 await page.locator('#slide-title').fill('Recovered');
 await page.locator('#review-deck').click();
 await expect(page.locator('#review-blockers')).toBeHidden();
 await expect(page.locator('#workflow-finalize')).toBeEnabled();
});
test('a missing required fact links to its assigned content page, independent of stale saved reports',async({page})=>{
 const deck=approveOutline(startWorkflow({brief:'Library',targetLength:5,sources:[{title:'檔案',text:'2026 growth\n42 visits\nImportant price\nDates measured',priority:'must'}]}));
 const slide=deck.slides[2];
 slide.title='Visits';slide.body='Visits';slide.design={composition:'editorial',items:[{label:'Visits'}]};
 await page.goto('/');
 // The editor updates the outline to match the latest copy.
 const plan=deck.workflow.outline[2];plan.title='Visits';plan.keyPoints=['Visits'];
 await page.locator('#file-input').setInputFiles({name:'draft.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
 await page.locator('#review-deck').click();
 const linked=page.locator('#review-blockers button');
 await expect(linked).toContainText('42 visits',{timeout:2500});
 await expect(linked).toContainText('第 3 頁');
 await expect(page.locator('#workflow-finalize')).toBeDisabled();
 await linked.click();
 await expect(page.locator('#design-title')).toHaveValue('Visits');
});
