import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('source to approved outline to editable design and icon persistence',async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.locator('#workflow-start').click();
 await page.locator('#brief-text').fill('社區圖書館改善計畫。目標是讓閱讀空間更清楚，提升借閱體驗。');
 await page.locator('#brief-length').fill('3');
 await page.locator('#source-name').fill('必要事實');await page.locator('#source-text').fill('館藏共 4200 本。開放時間為每週六上午九點。');await page.locator('#source-add').click();
 await page.locator('#outline-create').click();await expect(page.locator('.proposal')).toHaveCount(3);
 await expect(page.locator('.plan-pair')).toHaveCount(3);await page.locator('#outline-approve').click();
 await expect(page.locator('#workflow-preview')).toBeVisible();await page.locator('#design-title').fill('歡迎進入閱讀空間');
 await page.locator('#design-open-canvas').click();await expect(page.locator('#editor')).toBeVisible();
 await page.locator('#icon-open').click();await page.locator('#icon-search').fill('book');await expect(page.locator('#icon-grid button').first()).toBeVisible();await page.locator('#icon-grid button').first().click();
 await expect(page.locator('#icon-layer option')).toHaveCount(1);await page.locator('#icon-x').fill('65');await page.locator('#icon-x').dispatchEvent('change');
 await page.locator('#icon-copy').click();await page.locator('#icon-paste').click();await expect(page.locator('#icon-layer option')).toHaveCount(2);
 const downloaded=page.waitForEvent('download');await page.locator('#export-json').click();const deck=JSON.parse(await readFile(await(await downloaded).path(),'utf8'));
 expect(deck.workflow.stage).toBe('design');expect(deck.slides[0].icons).toHaveLength(2);expect(deck.slides[0].title).toBe('歡迎進入閱讀空間');
 await page.reload();await page.locator('#deck-list button').first().click();await expect(page.locator('#icon-layer option')).toHaveCount(2);
 await page.locator('#review-deck').click();await page.locator('#workflow-finalize').click();
 await page.locator('#present').click();await expect(page.locator('#live-slide svg [data-icon]')).toHaveCount(2);await page.locator('#exit-presenter').click();
 expect(errors).toEqual([]);
});
