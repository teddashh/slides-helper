import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import example from '../public/reading-room.json' with {type:'json'};
import {importPptx} from '../lib/pptx.js';

async function open(page,deck=example){
 await page.goto('/');
 await expect(page.locator('#new-deck')).toBeEnabled();
 await page.locator('#file-input').setInputFiles({name:'deck.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
 await page.locator('#workflow-resume').click();
 await expect(page.locator('#workflow-preview')).toBeVisible();
}
function target(page,key){
 return page.locator(`#workflow-preview [data-edit="${key}"]`);
}
async function edit(page,key,value){
 await target(page,key).click({timeout:3000});
 await page.locator('#slide-text-entry').fill(value);
 await page.locator('#slide-text-save').click();
 await expect(page.locator('#slide-text-editor')).toHaveCount(0);
}

test('select text in the studio, cancel, apply and undo without altering the original example',async({page})=>{
 await open(page);
 const heading=target(page,'title');
 await expect(heading).toHaveRole('button',{timeout:2500});
 await heading.press('Enter');
 await page.locator('#slide-text-entry').fill('Do not apply');
 await page.keyboard.press('Escape');
 await expect(heading).toHaveText(example.slides[0].title);
 await edit(page,'title','週日的書站');
 await expect(heading).toHaveText('週日的書站');
 await expect(page.locator('#design-title')).toHaveValue('週日的書站');
 await expect(page.locator('.design-rail .active')).toContainText('週日的書站');
 await page.locator('#slide-text-undo').click();
 await expect(heading).toHaveText(example.slides[0].title);
 await edit(page,'summary','調查結果');
 await expect(page.locator('#design-body')).toHaveValue('調查結果');
 await page.locator('[data-design-slide="3"]').click();
 await edit(page,'item.1.detail','問問附近的家長。');
 await page.locator('#design-open-canvas').click();
 await expect(page.locator('#preview')).toContainText('問問附近的家長。');
 const file=page.waitForEvent('download');
 await page.locator('#export-json').click();
 const saved=JSON.parse(await readFile(await(await file).path(),'utf8'));
 expect(saved.slides[3].design.items[1]).toEqual({...example.slides[3].design.items[1],detail:'問問附近的家長。'});
 expect(saved.slides[3].notes).toBe(example.slides[3].notes);
 expect(saved.slides[0].title).toBe(example.slides[0].title);
});

test('mobile edits target the correct occurrence across repeated cells, years and signed chart values',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const deck=structuredClone(example);
 deck.slides[1].design.items[0].label='2025';
 deck.slides[1].body=deck.slides[1].body.replace('河畔','2025');
 await open(page,deck);
 await page.locator('[data-design-slide="1"]').click();
 await target(page,'item.0.value').click({timeout:3000});
 await page.locator('#slide-text-entry').clear();
 await expect(page.locator('#slide-text-save')).toBeDisabled();
 await page.locator('#slide-text-entry').fill('-6.5');
 await page.locator('#slide-text-save').click();
 await expect(target(page,'item.0.value')).toHaveText('-6.5%');
 await expect(page.locator('#design-body')).toHaveValue(/^2025：-6.5%/);
 await page.locator('[data-design-slide="2"]').click();
 await page.locator('#slide-text-choose').click();
 await page.locator('#slide-text-list>button').filter({hasText:'2 / 2'}).click({timeout:3000});
 await expect(page.locator('#slide-text-entry')).toHaveValue('80');
 await page.locator('#slide-text-entry').fill('85');
 await page.locator('#slide-text-save').click();
 await expect(target(page,'cell.0.1')).toHaveText('80');
 await expect(target(page,'cell.1.1')).toHaveText('85');
 await expect(page.locator('#slide-text-undo')).toBeVisible();
 await page.locator('#design-open-canvas').click();
 const file=page.waitForEvent('download');
 await page.locator('#export-pptx').click();
 const saved=await importPptx(await readFile(await(await file).path()));
 expect(saved.slides[1].design.items[0]).toMatchObject({label:'2025',value:-6.5,detail:'-6.5%'});
 expect(saved.slides[2].design.rows[1][1]).toBe('85');
});

test('an editorial headline folded with its first label edits both copies but never the same word elsewhere',async({page})=>{
 const deck=structuredClone(example),slide=deck.slides[0];
 slide.title='讀者';
 slide.body='讀者\n水準：讀者';
 slide.design={composition:'editorial',items:[{label:'讀者',detail:''},{label:'水準',detail:'讀者'}]};
 await open(page,deck);
 await edit(page,'title','會員');
 await expect(page.locator('#design-body')).toHaveValue('會員\n水準：讀者');
 await expect(target(page,'item.1.detail')).toHaveText('讀者');
 await expect(target(page,'item.0.label')).toHaveCount(0);
 await page.locator('.design-items textarea').nth(1).fill('學生');
 await expect(page.locator('#slide-text-undo')).toBeHidden();
});

test('quote sources and plain two-column tables retain their own editable fields',async({page})=>{
 const deck=structuredClone(example);
 deck.slides[0].design={composition:'quote',caption:'編輯團隊'};
 deck.slides[1].body='公園：週日\n書店：週日';
 deck.slides[1].design={composition:'table',items:[{label:'公園',detail:'週日'},{label:'書店',detail:'週日'}]};
 await open(page,deck);
 await edit(page,'caption','圖書館員');
 await expect(target(page,'caption')).toHaveText('圖書館員');
 await page.locator('[data-design-slide="1"]').click();
 await edit(page,'item.1.detail','週一');
 await expect(page.locator('#design-body')).toHaveValue('公園：週日\n書店：週一');
 await page.locator('[data-design-slide="0"]').click();
 await expect(target(page,'caption')).toHaveText('圖書館員');
});
