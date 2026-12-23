import {readFile} from 'node:fs/promises';
import {test,expect} from '@playwright/test';

test('drafts stay quiet, approval persists, private practice cannot publish, and reopening preserves the script',async({page})=>{
 const audio=[];
 await page.addInitScript(()=>{
   window.published=[];
   const send=BroadcastChannel.prototype.postMessage;
   BroadcastChannel.prototype.postMessage=function(payload){
     if(payload.type==='slide') window.published.push(payload);
     send.call(this,payload);
   };
 });
 page.on('request',r=>{if(r.url().includes('api/narration'))audio.push(r.url());});
 await page.goto('/');
 await page.locator('#templates button').first().click();
 for(const id of ['duration','voice','present','speaker-sections','rehearse','read-notes','practice']) await expect(page.locator('#'+id)).toBeHidden();
 expect(audio).toEqual([]);
 await page.locator('#present').evaluate(el=>el.click());
 await expect(page.locator('#presenter')).toBeHidden();
 await page.locator('#review-deck').click();
 await expect(page.locator('.review-preview')).toHaveCount(6);
 await page.locator('#workflow-finalize').click();
 await expect(page.locator('#present')).toBeVisible();
 await expect(page.locator('#presenter')).toBeHidden();
 await expect(page.locator('#slide-body')).toBeHidden();
 expect(audio).toEqual([]);
 await page.locator('#rehearse').click();
 await page.locator('#slide-notes').fill('Keep this note private.');
 await page.locator('#practice').click();
 await expect(page.locator('#live-notes')).toHaveText('Keep this note private.');
 await expect(page.locator('#audience')).toBeHidden();
 await page.keyboard.press('Escape');
 await expect(page.locator('#practice')).toBeVisible();
 expect(await page.evaluate(()=>window.published)).toEqual([]);
 await page.locator('#end-rehearsal').click();
 await page.reload();await page.locator('#deck-list button').first().click();
 await page.locator('#present').click();
 await expect(page.locator('#audience')).toBeVisible();
 const published=await page.evaluate(()=>window.published);
 expect(published.length).toBeGreaterThan(0);
 expect(published[0].slide.notes).toBe('');
 expect(published[0].slide).not.toHaveProperty('sections');
 await expect(page.locator('#live-notes')).toHaveText('Keep this note private.');
 await page.keyboard.press('Escape');
 await page.locator('#reopen-design').click();
 await expect(page.locator('#present')).toBeHidden();
 await expect(page.locator('#slide-notes')).toHaveValue('Keep this note private.');
 await page.locator('#slide-title').fill('New draft');
 await page.reload();await page.locator('#deck-list button').first().click();
 await expect(page.locator('#slide-title')).toHaveValue('New draft');
 await expect(page.locator('#present')).toBeHidden();
});

test('review identifies the exact draft page to repair and never finalizes an empty title',async({page})=>{
 await page.goto('/');await page.locator('#new-deck').click();
 await page.locator('#slide-title').fill('First page');
 await page.locator('#add-slide').click();await page.locator('#slide-title').fill('');
 await page.locator('#review-deck').click();await expect(page.locator('#workflow-finalize')).toBeDisabled();
 await page.locator('[data-edit-slide="1"]').click();
 await expect(page.locator('#slide-list [aria-current=true]')).toContainText('02');
 await page.locator('#slide-title').fill('A repaired page');
 await page.locator('#review-deck').click();await page.locator('#workflow-finalize').click();
 await expect(page.locator('#rehearse')).toBeVisible();
});

test('a silent draft preview supports paging and direct edits without starting a rehearsal',async({page})=>{
 await page.goto('/');
 await page.locator('#templates button').first().click();
 await page.locator('#slide-title').fill('Latest edit');
 await page.locator('#preview-deck').click();
 const proof=page.locator('#design-proof');
 await expect(proof).toContainText('Latest edit');
 await expect(page.locator('#presenter')).toBeHidden();
 await page.keyboard.press('ArrowRight');
 await expect(proof.locator('output')).toHaveText('2 / 6');
 await proof.locator('[data-edit-slide]').click();
 await expect(page.locator('#slide-list [aria-current=true]')).toContainText('02');
 await page.locator('#review-deck').click();
 await page.locator('[data-preview-slide="3"]').click();
 await expect(proof.locator('output')).toHaveText('4 / 6');
 await page.keyboard.press('Escape');
 await expect(page.locator('#workflow-finalize')).toBeVisible();
 await expect(page.locator('#present')).toBeHidden();
});

test('starting a new design from the library never opens or changes the last approved deck',async({page})=>{
 await page.goto('/');
 await page.locator('#templates button').first().click();
 await page.locator('#review-deck').click();
 await page.locator('#workflow-finalize').click();
 await expect(page.locator('#present')).toBeVisible();
 await page.locator('#back').click();
 await page.locator('#workflow-start').click();
 await page.locator('.workflow-heading button').click();
 await expect(page.locator('#library')).toBeVisible();
 await page.locator('#deck-list button').first().click();
 await expect(page.locator('#present')).toBeVisible();
});

test('a new blank slide cannot be finalized under a placeholder title',async({page})=>{
 await page.goto('/');
 await page.locator('#new-deck').click();
 await page.locator('#review-deck').click();
 await expect(page.locator('#workflow-finalize')).toBeDisabled();
 await expect(page.locator('.review-card .danger')).toContainText('標題');
});

test('studio review retains the latest title and returns to the exact design page',async({page})=>{
 await page.goto('/');
 await page.locator('#templates button').first().click();
 await page.locator('#workflow-resume').click();
 await page.locator('[data-design-slide="2"]').click();
 await page.locator('#design-title').fill('即時修改的內容');
 await page.locator('.workflow-steps button').last().click();
 await expect(page.locator('.review-label').nth(2)).toContainText('即時修改的內容');
 await page.locator('[data-edit-slide="2"]').click();
 await expect(page.locator('#design-title')).toHaveValue('即時修改的內容');
 await page.locator('#design-open-canvas').click();
 await expect(page.locator('#slide-title')).toHaveValue('即時修改的內容');
 const file=page.waitForEvent('download');
 await page.locator('#export-json').click();
 const data=JSON.parse(await readFile(await (await file).path(),'utf8'));
 expect(data.workflow.outline[2].title).toBe(data.slides[2].title);
 expect(data.workflow.stage).toBe('design');
});
