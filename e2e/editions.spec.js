import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createDeck,createSlide} from '../core/deck.js';

const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
async function backup(page){
 const waiting=page.waitForEvent('download');
 await page.locator('#export-json').click();
 return JSON.parse(await readFile(await(await waiting).path(),'utf8'));
}

for(const local of [true,false]){
 test((local?'local':'static mobile')+' cut a tailored draft and edit it without reopening the approved original',async({page})=>{
  const deck=createDeck('Autumn');
  for(const title of ['Internal appendix','Exercise','Revenue','Decision']){
   deck.slides.push({...createSlide(title),body:'Blue: -12%\nAmber: 22%',notes:'Review '+title});
  }
  deck.finalized=true;
  if(!local)await page.setViewportSize({width:375,height:760});
  await page.goto(local?'/':demo);
  await expect(page.locator('#new-deck')).toBeEnabled();
  if(!local)await page.locator('#language').click();
  await page.locator('#file-input').setInputFiles({name:'approved.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
  await expect(page.locator('#editor')).toHaveAttribute('data-stage','ready');
  const open=page.locator('#edition-open');
  await expect(open).toHaveText(local?'建立分眾版':'Create audience edition',{timeout:3000});
  await open.click();
  const dialog=page.locator('#edition-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('#edition-create')).toBeInViewport();
  await expect(dialog.locator('input:checked')).toHaveCount(3);
  await dialog.locator('[data-page="4"] input').uncheck();
  await expect(page.locator('#edition-count')).toHaveValue('2');
  await dialog.locator('[data-page="3"] input').check();
  await expect(page.locator('#edition-count')).toHaveValue('3');
  await page.keyboard.press('Escape');
  await expect(page.locator('#editor')).toHaveAttribute('data-stage','ready');
  await open.click();
  await page.locator('#edition-purpose').selectOption('training');
  await page.locator('#edition-audience').fill('Workshop');
  await page.locator('#edition-count').fill('2');
  await page.locator('#edition-count').press('Tab');
  await expect(dialog.locator('input:checked')).toHaveCount(2);
  await expect(dialog.locator('[data-page="3"] input')).toBeChecked();
  await dialog.locator('[data-page="3"] [data-move="-1"]').click();
  await expect(dialog.locator('#edition-preview svg')).toHaveAttribute('aria-label','Exercise');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  await page.locator('#edition-create').click();
  await expect(page.locator('#editor')).toHaveAttribute('data-stage','design');
  await expect(page.locator('#deck-title')).toHaveValue('Autumn · Workshop');
  await expect(page.locator('#slide-title')).toHaveValue('Exercise');
  await page.locator('#slide-title').fill('Workshop exercise');
  const draft=await backup(page);
  expect(draft.workflow.input.purpose).toBe('training');
  expect(draft.slides.map(s=>s.title)).toEqual(['Workshop exercise','Autumn']);
  expect(draft.slides[0].design.composition).toBe('process');
  expect(JSON.stringify(draft)).not.toContain('Internal appendix');
  await page.locator('#back').click();
  await page.reload();
  await expect(page.locator('.deck-card')).toHaveCount(2);
  await page.locator('.deck-card').filter({hasNotText:'Workshop'}).click();
  await expect(page.locator('#editor')).toHaveAttribute('data-stage','ready');
  const original=await backup(page);
  expect(original.slides).toEqual(deck.slides);
  expect(draft.id).not.toBe(original.id);
  expect(draft.workflow.log.some(item=>item.stage==='edition'&&item.message.includes(original.id))).toBe(true);
 });
}
