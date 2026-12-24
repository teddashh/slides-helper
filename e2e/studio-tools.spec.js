import {test,expect} from '@playwright/test';
import {requireFixture} from './require-fixture.js';
test.beforeEach(requireFixture);
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
async function create(page){
 await page.goto('/');await page.locator('#workflow-start').click();await page.locator('#brief-text').fill('Community library. Improve the reading space. Organize clear book categories. Welcome readers with useful signs.');await page.locator('#brief-length').fill('3');await page.locator('#outline-create').click();await page.locator('#outline-approve').click();await expect(page.locator('#workflow-preview')).toBeVisible();
}
test('staged free AI receives the rendered slide and preserves a retry after provider failure',async({page})=>{
 test.setTimeout(90000);await create(page);await page.getByRole('button',{name:'檢查品質並準備交付',exact:true}).click();
 const box=page.locator('.ai-stage').filter({has:page.locator('#stage-status-review')});await box.locator('summary').click();await box.locator('input[type=password]').fill('test-free-key');await box.locator('textarea').fill('MOCK_ERROR');await box.getByRole('button',{name:'免費 AI 視覺審查此頁',exact:true}).click();await expect(page.locator('#stage-status-review')).toContainText('rate limit');
 await box.locator('textarea').fill('Review the actual screenshot.');await box.getByRole('button',{name:'免費 AI 視覺審查此頁',exact:true}).click();await expect(page.locator('.workflow-log')).toContainText('visual-review');await expect(page.locator('#review-slide')).toBeVisible();
 await page.locator('#review-render').click();await expect(page.locator('#review-summary')).toContainText('實際渲染檢查通過');
});
test('single-slide export excludes unrelated slides and source workflow; printing waits for icons',async({page})=>{
 await create(page);await page.locator('#design-open-canvas').click();await expect(page.locator('#export-slide-pptx')).toBeEnabled();const downloaded=page.waitForEvent('download');await page.locator('#export-slide-pptx').click();const zip=await JSZip.loadAsync(await readFile(await(await downloaded).path()));expect(Object.keys(zip.files).filter(name=>/^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(1);expect(Object.keys(zip.files).some(name=>/workflow|sources/i.test(name))).toBe(false);
 await page.locator('#icon-open').click();await page.locator('#icon-search').fill('book');await page.locator('#icon-grid button').first().click();await page.evaluate(()=>{window.print=()=>{document.body.dataset.printReady=String([...document.querySelectorAll('#print-deck svg')].every(s=>s.getAttribute('data-render-ready')==='ready'));};});await page.locator('#print').click();await expect(page.locator('body')).toHaveAttribute('data-print-ready','true');
});
for(const width of [390,768,1440])test(`design stages and icon chooser fit ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await create(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/design-studio-${width}.png`,fullPage:true});await page.locator('#design-open-canvas').click();await page.locator('#icon-open').click();await expect(page.locator('#icon-grid button').first()).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/icon-picker-${width}.png`});
});
