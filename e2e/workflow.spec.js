import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('author, save, export, present and synchronize audience',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.locator('#templates button')).toHaveCount(12);
 await page.locator('#templates button').first().click();
 await expect(page.locator('#editor')).toBeVisible();
 await page.locator('#deck-title').fill('Browser workflow');
 await page.locator('#slide-title').fill('A clear message');
 await page.locator('#author-notes summary').click();await page.locator('#slide-notes').fill('Private speaker notes');
 await page.locator('#sync-deck').click();
 await expect(page.locator('#toast')).toContainText('同步');
 const downloaded=page.waitForEvent('download');await page.locator('#export-pptx').click();
 const download=await downloaded;const bytes=await readFile(await download.path());
 expect(bytes.subarray(0,2).toString()).toBe('PK');
 await page.locator('#review-deck').click();await page.locator('#workflow-finalize').click();
 await page.locator('#present').click();await expect(page.locator('#live-slide')).toContainText('A clear message');
 const popup=page.waitForEvent('popup');await page.locator('#audience').click();const audience=await popup;
 await expect(audience.locator('body')).toContainText('A clear message');
 await expect(audience.locator('body')).not.toContainText('Private speaker notes');
 await page.locator('#next').click();
 await expect(page.locator('#live-counter')).toContainText('2');
 await page.locator('#exit-presenter').click();
 await audience.close();expect(errors).toEqual([]);
});

for(const width of [390,768,1440])test(`library and editor fit ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto('/');
 await expect(page.locator('#templates button')).toHaveCount(12);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/library-${width}.png`,fullPage:true});
 await page.locator('#templates button').first().click();
 await expect(page.locator('#editor')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/editor-${width}.png`,fullPage:true});
});

test('static demo edits, backs up, reloads and switches language without server',async({page})=>{
 await page.goto('http://127.0.0.1:4174/dist/');await page.locator('#new-deck').click();
 await page.locator('#slide-title').fill('Static browser draft');
 await page.locator('#author-notes summary').click();await page.locator('#slide-notes').fill('Local notes');
 const download=page.waitForEvent('download');await page.locator('#export-json').click();
 const data=JSON.parse(await readFile(await (await download).path(),'utf8'));
 expect(data.slides[0].title).toBe('Static browser draft');
 await page.reload();await expect(page.locator('#deck-list')).toContainText(data.title);
 await page.locator('#language').click();await expect(page.locator('h1')).toHaveText('Turn notes into slides');
 await expect(page.locator('#quick-create')).toHaveText('Edit slides →');
 await expect(page.locator('#quick-text')).toHaveAccessibleName('Topic, notes or spreadsheet');
});

test('invalid import cannot execute script and does not erase work',async({page})=>{
 await page.goto('/');await page.locator('#new-deck').click();
 await page.locator('#slide-title').fill('Keep this draft');await page.locator('#back').click();
 await page.locator('#file-input').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"title":"<img src=x onerror=alert(1)>"}')});
 await expect(page.locator('#toast')).toBeVisible();
 await expect(page.locator('#deck-list')).not.toBeEmpty();
 expect(await page.locator('img[src=x]').count()).toBe(0);
});

test('local and server history restore, then timed drawing survives reload',async({page})=>{
 await page.goto('/');await page.locator('#new-deck').click();
 await page.locator('#slide-title').fill('Version one');await page.locator('#save-version').click();
 await page.locator('#slide-title').fill('Version two');await page.locator('#restore-version').click();
 await expect(page.locator('#slide-title')).toHaveValue('Version one');
 await page.locator('#sync-deck').click();await expect(page.locator('#toast')).toContainText('同步');
 await page.locator('#slide-title').fill('Version three');await page.locator('#sync-deck').click();
 await expect(page.locator('#sync-deck')).toBeEnabled();
 await page.locator('#load-versions').click();await expect(page.locator('#server-versions option')).toHaveCount(2);
 await page.locator('#server-versions').selectOption('1');await page.locator('#restore-server-version').click();
 await expect(page.locator('#slide-title')).toHaveValue('Version one');
 await page.locator('#review-deck').click();await page.locator('#workflow-finalize').click();
 await page.locator('#present').click();await page.locator('#record-drawing').click();
 const box=await page.locator('#drawing').boundingBox();
 await page.mouse.move(box.x+box.width*.2,box.y+box.height*.4);await page.mouse.down();
 await page.mouse.move(box.x+box.width*.6,box.y+box.height*.6,{steps:8});await page.mouse.up();
 await page.locator('#record-drawing').click();await page.locator('#replay-drawing').click();
 await page.locator('#exit-presenter').click();
 const saved=page.waitForEvent('download');await page.locator('#export-json').click();
 const data=JSON.parse(await readFile(await(await saved).path(),'utf8'));
 expect(data.slides[0].drawings.length).toBeGreaterThan(0);
 expect(data.slides[0].drawings[0].points.length).toBeGreaterThan(1);
 await page.reload();await page.locator('#deck-list button').first().click();
 await expect(page.locator('#slide-title')).toHaveValue('Version one');
});

test('PPTX visual import keeps the slide image and editable notes',async({page})=>{
 test.setTimeout(150000);
 await page.goto('/');await page.locator('#templates button').nth(2).click();
 const downloaded=page.waitForEvent('download');await page.locator('#export-pptx').click();
 const file=await(await downloaded).path();await page.locator('#back').click();
 await page.locator('#file-input').setInputFiles({name:'import.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:await readFile(file)});
 await page.locator('[data-import-mode=visual]').click();
 await expect(page.locator('#editor')).toBeVisible({timeout:125000});
 await expect(page.locator('#preview img')).toBeVisible();
 await expect(page.locator('#slide-title')).toBeDisabled();
 await expect(page.locator('#slide-notes')).toBeEnabled();
 await page.locator('#convert-slide').click();await expect(page.locator('#slide-title')).toBeEnabled();
});
