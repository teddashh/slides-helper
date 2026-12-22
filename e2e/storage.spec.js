import {test,expect} from '@playwright/test';

async function settled(page) {
 await expect(page.locator('#save-state')).toHaveText('已儲存在瀏覽器');
 await page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('slides-helper.documents',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  await new Promise((resolve,reject)=>{const tx=db.transaction('documents','readwrite');tx.oncomplete=resolve;tx.onerror=reject;});
  db.close();
 });
}

test('different tabs retain different decks after reload',async({context,page})=>{
 await page.goto('/');await page.locator('#new-deck').click();await page.locator('#deck-title').fill('First tab deck');await settled(page);
 const second=await context.newPage();await second.goto('/');await second.locator('#new-deck').click();await second.locator('#deck-title').fill('Second tab deck');await settled(second);
 await page.locator('#slide-title').fill('First tab latest edit');await settled(page);
 await page.reload();await expect(page.locator('#deck-list')).toContainText('First tab deck');await expect(page.locator('#deck-list')).toContainText('Second tab deck');
 await second.close();
});

test('stale same-deck edits preserve both tabs as separate drafts',async({context,page})=>{
 await page.goto('/');await page.locator('#new-deck').click();await page.locator('#deck-title').fill('Shared draft');await settled(page);
 const second=await context.newPage();await second.goto('/');await second.locator('#deck-list button').first().click();
 await page.locator('#slide-title').fill('First author edit');await settled(page);
 await second.locator('#slide-title').fill('Second author edit');await expect(second.locator('#toast')).toContainText('衝突副本');await settled(second);
 await second.reload();await expect(second.locator('#deck-list button')).toHaveCount(2);
 await second.locator('#deck-list button').filter({hasText:'衝突副本'}).click();await expect(second.locator('#slide-title')).toHaveValue('Second author edit');
 await page.reload();await page.locator('#deck-list button').filter({hasText:'Shared draft'}).filter({hasNotText:'衝突副本'}).click();await expect(page.locator('#slide-title')).toHaveValue('First author edit');
 await second.close();
});
