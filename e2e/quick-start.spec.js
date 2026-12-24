import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {importPptx} from '../lib/pptx.js';

const brief='# 書站改造\n## 觀察\n- 動線不清\n- 燈光太暗\n## 下一步\n- 增設指標\n- 新增閱讀燈';
const demo='http://127.0.0.1:4174/dist/';
async function download(page,selector){
 const file=page.waitForEvent('download');
 await page.locator(selector).click();
 return readFile(await(await file).path());
}
test('a page of pasted notes becomes the exact draft previewed on the home screen, with no cloud or finalization',async({page})=>{
 const network=[];
 page.on('request',r=>{if(r.method()!=='GET'||r.url().includes('/api/'))network.push(r.url())});
 await page.goto(demo);
 await page.locator('#quick-text').fill(brief);
 await expect(page.locator('#quick-preview')).toContainText('書站改造');
 await page.locator('#quick-next').click();
 await expect(page.locator('#quick-preview')).toContainText('燈光太暗');
 await page.locator('#quick-theme').selectOption('ink');
 await page.locator('#quick-create').click();
 await expect(page.locator('#workflow-preview')).toContainText('燈光太暗');
 await expect(page.locator('[data-design-slide]')).toHaveCount(3);
 await expect(page.locator('#rehearse')).toBeHidden();
 await page.locator('#design-open-canvas').click();
 const deck=JSON.parse((await download(page,'#export-json')).toString());
 expect(deck.workflow.input.brief).toBe(brief);
 expect(deck.workflow.stage).toBe('design');
 expect(deck.theme).toBe('ink');
 const pptx=await importPptx(await download(page,'#export-pptx'));
 expect(pptx.slides[2].body).toContain('新增閱讀燈');
 expect(network).toEqual([]);
});
test('a topic can be developed with guided questions without putting the unanswered prompts on slides',async({page})=>{
 await page.goto('/');
 await page.locator('#quick-text').fill('改善書站借閱服務');
 await page.locator('#quick-purpose').selectOption('proposal');
 await page.locator('#quick-points input').first().fill('週末要排隊半小時');
 await page.reload();
 await expect(page.locator('#quick-points input').first()).toHaveValue('週末要排隊半小時');
 await page.locator('#quick-points input').nth(1).fill('測試自助借書');
 await page.locator('#quick-outline').click();
 await expect(page.locator('.outline-card')).toHaveCount(3);
 await page.locator('#outline-approve').click();
 await page.locator('#design-open-canvas').click();
 const deck=JSON.parse((await download(page,'#export-json')).toString());
 expect(deck.workflow.input.purpose).toBe('proposal');
 expect(deck.slides[1].body).toBe('週末要排隊半小時');
 expect(deck.slides[2].body).toBe('測試自助借書');
 await page.locator('#back').click();
 await expect(page.locator('#quick-text')).toHaveValue('');
 await expect(page.locator('#deck-list .deck-card').first()).toContainText('改善書站借閱服務');
});
test('a pasted Excel range becomes editable on the phone and respects the selected data type',async({page})=>{
 await page.setViewportSize({width:375,height:812});await page.goto(demo);
 await page.locator('#quick-text').fill('書站\t成長\n河畔\t25%\n港邊\t-6.5%');
 await expect(page.locator('#quick-format')).toHaveValue('bar-chart');
 await page.locator('#language').click();
 await page.locator('#quick-format').selectOption('table');
 await expect(page.locator('#quick-preview')).toContainText('-6.5%');
 await expect(page.locator('#quick-outline')).toBeHidden();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
 await page.locator('#quick-create').click();
 await expect(page.locator('.table-editor input').last()).toHaveValue('-6.5%');
});
test('editing a pasted range retains the chosen format and trailing empty cells',async({page})=>{
 await page.goto(demo);
 const sheet=page.locator('#quick-text');
 await sheet.fill('季度\t目標\nQ1\t30\nQ2\t25');
 await expect(page.locator('#quick-format')).toHaveValue('bar-chart');
 await page.locator('#quick-format').selectOption('table');
 await sheet.fill('季度\t目標\nQ1\t30\nQ2\t25\nQ3\t');
 await expect(page.locator('#quick-preview')).toContainText('Q3');
 await sheet.fill('季度\t目標\nQ1\t30\nQ2\t25\nQ3\t50');
 await expect(page.locator('#quick-preview')).toContainText('50');
 await expect(page.locator('#quick-format')).toHaveValue('table');
 await page.reload();await expect(page.locator('#quick-format')).toHaveValue('table');
});
test('an answer before a topic gets a useful next action and changing purpose keeps its meaning',async({page})=>{
 await page.goto('/');
 await page.selectOption('#quick-purpose','training');
 await page.locator('#quick-points input').last().fill('給學員一張練習卷');
 await expect(page.locator('#quick-status')).toContainText('主題');
 await page.selectOption('#quick-purpose','proposal');
 await expect(page.locator('#quick-points input').last()).toHaveValue('');
 await expect(page.locator('#quick-text')).toHaveValue(/## 練習\n給學員一張練習卷/);
});
