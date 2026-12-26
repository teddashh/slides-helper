import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
async function download(page){
 const file=page.waitForEvent('download');
 await page.locator('#export-json').click();
 return JSON.parse(await readFile(await(await file).path(),'utf8'));
}

test('compare real canvas layouts before applying, then undo, redo, and reopen with content intact',async({page})=>{
 await page.goto(demo);
 await page.locator('[data-theme=editorial]').click();
 const before=await download(page);
 const preview=page.locator('#preview svg');
 const original=await preview.innerHTML();
 await page.locator('#suggest-layout').click();
 const dialog=page.locator('#editor-layouts');
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('button[data-composition]').first()).toContainText(before.slides[0].title);
 await page.keyboard.press('Escape');
 expect(await preview.innerHTML()).toEqual(original);
 await page.locator('#layout').selectOption('section');
 expect((await download(page)).slides[0].design.composition).toEqual('section');
 await page.locator('#undo').click();
 await page.locator('#slide-list .slide-select').nth(1).click();
 const second=await preview.innerHTML();
 await page.locator('#suggest-layout').click();
 await dialog.locator('[data-composition="process"]').click();
 expect(await preview.innerHTML()).not.toEqual(second);
 await expect(page.locator('#layout')).toHaveValue('process');
 const after=await download(page);
 expect(after.slides[1]).toEqual({...before.slides[1],design:{...before.slides[1].design,composition:'process'}});
 await page.locator('#undo').click();expect(await preview.innerHTML()).toEqual(second);
 await page.locator('#redo').click();await expect(page.locator('#layout')).toHaveValue('process');
 await page.reload();await page.locator('#deck-list button').first().click();
 expect((await download(page)).slides).toEqual(after.slides);
});

test('canvas layout controls protect charts and tables from lossy rearrangement',async({page})=>{
 await page.goto(demo);
 await page.locator('#file-input').setInputFiles('public/reading-room.json');
 for(const index of [1,2]){
  await page.locator('#slide-list .slide-select').nth(index).click();
  await expect(page.locator('#layout')).toBeDisabled();
  await expect(page.locator('#suggest-layout')).toBeHidden();
  await expect(page.locator('#edit-data')).toBeVisible();
 }
 await page.locator('#slide-list .slide-select').nth(3).click();
 await page.locator('#suggest-layout').click();
 const dialog=page.locator('#editor-layouts');
 await expect(dialog.locator('button[data-composition]').first()).toBeVisible();
 for(const item of await dialog.locator('button[data-composition]').all())await expect(item.locator('[data-icon]')).toHaveCount(3);
});

for(const width of [375,390,768,1440])test('canvas title and layout previews at '+width,async({page})=>{
 await page.setViewportSize({width,height:width<=390?844:900});
 await page.goto(demo);
 if(width===375)await page.locator('#language').click();
 await page.locator('[data-theme=editorial]').click();
 await expect(page.locator('#slide-title')).toBeInViewport({ratio:1});
 await expect(page.locator('#suggest-layout')).toBeInViewport({ratio:1});
 await expect(page.locator('#sync-deck')).toBeHidden();
 await expect(page.locator('#export-audience-pptx')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 await page.locator('#suggest-layout').click();
 const dialog=page.locator('#editor-layouts');
 await expect(dialog).toBeVisible();
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
 await page.keyboard.press('Escape');
 await expect(page.locator('#suggest-layout')).toBeFocused();
});
