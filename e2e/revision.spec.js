import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {applyAIDesign} from '../core/workflow.js';

async function exportJSON(page){
 const download=page.waitForEvent('download');
 await page.locator('#export-json').click();
 return JSON.parse(await readFile(await(await download).path(),'utf8'));
}
async function start(page){
 await page.goto('/');
 await page.locator('#templates button').first().click();
 await page.locator('#workflow-resume').click();
 await page.locator('#design-open-canvas').click();
 const original=await exportJSON(page);
 await page.locator('#review-deck').click();
 await page.locator('#compare-revision').click({timeout:2000});
 return original;
}
test('review an agent ZIP in the studio, choose one page, persist and undo without creating a new deck',async({page})=>{
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const original=await start(page);
 const revised=applyAIDesign(applyAIDesign(original,{title:'Unselected'},0),{title:'Review the new title',notes:'Private notes'},1);
 const zip=new JSZip();
 zip.file('project.json',JSON.stringify(revised));
 zip.file('resume.mjs','document.body.remove()');
 await page.locator('#revision-input').setInputFiles({name:'agent.zip',mimeType:'application/zip',buffer:await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'})});
 const dialog=page.locator('#revision-dialog');
 await expect(dialog.locator('.slide-frame svg')).toHaveCount(4);
 await expect(dialog).toContainText('Private notes');
 await expect(page.locator('#revision-apply')).toBeDisabled();
 await dialog.locator('[data-take-page="1"]').check();
 await page.locator('#revision-apply').click();
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('.review-label').nth(1)).toContainText('Review the new title');
 await page.locator('.workflow-heading button').click();
 const merged=await exportJSON(page);
 expect(merged.id).toBe(original.id);
 expect(merged.slides[0]).toEqual(original.slides[0]);
 expect(merged.workflow.versions[merged.slides[1].id].at(-1).slide).toEqual(original.slides[1]);
 await page.locator('#undo').click();
 expect((await exportJSON(page)).slides).toEqual(original.slides);
 await page.locator('#redo').click();
 await page.reload();
 await expect(page.locator('#deck-list button')).toHaveCount(1);
 await page.locator('#deck-list button').first().click();
 expect((await exportJSON(page)).slides).toEqual(merged.slides);
 expect(errors).toEqual([]);
});
test('mobile comparison recovers from an unrelated JSON and protects divergent edits',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const original=await start(page);
 const dialog=page.locator('#revision-dialog');
 const select=data=>page.locator('#revision-input').setInputFiles({name:'edited.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await select({...original,id:'another-project'});
 await expect(dialog.locator('[role=alert]')).not.toBeEmpty();
 const revised=structuredClone(original);
 revised.slides[0].title='Manual edit';
 await select(revised);
 await expect(dialog.locator('[data-take-page="0"]')).toBeDisabled();
 await dialog.locator('[data-confirm-page="0"]').check();
 await dialog.locator('[data-take-page="0"]').check();
 await expect(page.locator('#revision-apply')).toBeEnabled();
 expect(await dialog.evaluate(n=>n.scrollWidth<=n.clientWidth)).toBe(true);
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('.review-label').first()).toContainText(original.slides[0].title);
});
