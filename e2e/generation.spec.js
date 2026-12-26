import {test,expect} from '@playwright/test';
import {requireFixture} from './require-fixture.js';
test.beforeEach(requireFixture);
const fixtureKey='test-only-key';

test('free AI creates and revises through real HTTP while preserving backups and key privacy',async({page})=>{
 await page.goto('/');await expect(page.locator('#connection')).toContainText('已連線');
 await page.locator('#ai-create').click();await page.locator('#generation-key').fill(fixtureKey);await page.locator('#generation-prompt').fill('Explain community gardens');
 await page.locator('#generation-submit').click();await expect(page.locator('#deck-title')).toHaveValue('Generated example');await expect(page.locator('#slide-title')).toHaveValue('A useful idea');
 await page.locator('#slide-title').fill('Edited before AI');await page.locator('#ai-revise').click();await page.locator('#generation-prompt').fill('Make it concise');await page.locator('#generation-submit').click();
 await expect(page.locator('#slide-title')).toHaveValue('A useful idea');await expect(page.locator('#version-list option')).toHaveCount(1);
 await page.locator('#restore-version').click();await expect(page.locator('#slide-title')).toHaveValue('Edited before AI');
 const stored=await page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('slides-helper.documents',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  const values=await new Promise((resolve,reject)=>{const request=db.transaction('documents').objectStore('documents').getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});db.close();return JSON.stringify({values,localStorage:{...localStorage}});
 });
 expect(stored).not.toContain(fixtureKey);
});

test('free AI provider errors and cancellation retain the original deck',async({page})=>{
 await page.goto('/');await page.locator('#new-deck').click();await page.locator('#slide-title').fill('Keep my work');
 await page.locator('#ai-revise').click();await page.locator('#generation-key').fill(fixtureKey);await page.locator('#generation-prompt').fill('MOCK_ERROR');await page.locator('#generation-submit').click();
 await expect(page.locator('#generation-submit')).toBeEnabled();await expect(page.locator('#generation-status')).not.toHaveText('正在準備簡報，可隨時取消。');
 await page.locator('#generation-cancel').click();await expect(page.locator('#slide-title')).toHaveValue('Keep my work');
 await page.locator('#ai-revise').click();await page.locator('#generation-prompt').fill('MOCK_SLOW');
 const requested=page.waitForRequest(request=>request.url().endsWith('/api/generate'));await page.locator('#generation-submit').click();await requested;await page.locator('#generation-cancel').click();
 await expect(page.locator('#generation-dialog')).not.toBeVisible();await expect(page.locator('#slide-title')).toHaveValue('Keep my work');
});
