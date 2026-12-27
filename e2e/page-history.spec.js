import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

test('page history stays local, groups typing, previews previous text and restores only that page',async({page})=>{
 await page.goto('/');
 await page.locator('#new-deck').click();
 const title=page.locator('#slide-title');
 await title.fill('First draft');
 await expect(page.locator('#save-state')).toHaveText('已儲存在瀏覽器');
 await title.pressSequentially(' revised');
 await expect(page.locator('#save-state')).toHaveText('已儲存在瀏覽器');
 await page.locator('#add-slide').click();
 await title.fill('Unaffected page');
 await expect(page.locator('#save-state')).toHaveText('已儲存在瀏覽器');
 await page.reload();
 await page.locator('#deck-list button').first().click();
 await page.locator('#page-history').click();
 const dialog=page.locator('#page-history-dialog');
 await expect(dialog.locator('.slide-frame')).toHaveCount(2);
 await expect(dialog.locator('option')).toHaveCount(2);
 await expect(dialog.locator('option').first()).toContainText('標題');
 await expect(dialog.locator('del')).toHaveText('First draft');
 await expect(dialog.locator('ins')).toHaveText('First draft revised');
 await dialog.locator('button.primary').click();
 await expect(title).toHaveValue('First draft');
 await page.locator('#page-history').click();
 await expect(dialog.locator('del')).toHaveText('First draft revised');
 await page.keyboard.press('Escape');
 await page.locator('#slide-list li button').nth(1).click();
 await expect(title).toHaveValue('Unaffected page');
 const download=page.waitForEvent('download');
 await page.locator('#export-json').click();
 expect(await readFile(await(await download).path(),'utf8')).not.toContain('First draft revised');
 const pptx=page.waitForEvent('download');
 await page.locator('#export-pptx').click();
 const zip=await JSZip.loadAsync(await readFile(await(await pptx).path()));
 for(const item of zip.file(/\.xml$/))expect(await item.async('string')).not.toContain('First draft revised');
});

test('design edits flush before a mobile history preview and restore into the matching workflow outline',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');await page.locator('#language').click();
 await page.locator('#templates button').first().click();
 await page.locator('#workflow-resume').click();
 const title=page.locator('#design-title');
 const original=await title.inputValue();
 await title.fill('Revised heading');
 await page.getByRole('button',{name:'Slide change log',exact:true}).click();
 const dialog=page.locator('#page-history-dialog');
 await expect(dialog.locator('del')).toHaveText(original);
 await expect(dialog.locator('ins')).toHaveText('Revised heading');
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
 await dialog.locator('button.primary').click();
 await expect(title).toHaveValue(original);
 await page.locator('#design-open-canvas').click();
 const download=page.waitForEvent('download');
 await page.locator('#export-json').click();
 const deck=JSON.parse(await readFile(await(await download).path(),'utf8'));
 expect(deck.workflow.outline[0].title).toBe(original);
 expect(deck.slides[0].title).toBe(original);
});

test('transactional history isolates stale authors, covers interrupted saves and is deleted with the deck',async({page})=>{
 await page.goto('/');
 const state=await page.evaluate(async()=>{
  const {openDocumentStore,saveDeckRecord,deleteDeckRecord,readPageHistory,checkpointDecks,recoverDecks,readDeckRecords}=await import('/storage.js');
  const {createDeck}=await import('/core/deck.js');
  const db=await openDocumentStore('history-check');
  const first=(await saveDeckRecord(db,{deck:createDeck('A'),writeId:'1'},'copy')).entry;
  const {id,slides}=first.deck,slide=slides[0];
  const next=structuredClone(first);next.deck.slides[0].title='B';next.writeId='2';
  const second=(await saveDeckRecord(db,next,'copy')).entry;
  const copy=(await saveDeckRecord(db,{...first,writeId:'3'},'copy')).entry;
  second.deck.slides[0].title='C';second.writeId='4';
  checkpointDecks(db,[second],null);
  await recoverDecks(db,'copy');
  const titles=async deckId=>(await readPageHistory(db,deckId,slide.id)).map(item=>item.slide.title);
  const history=await titles(id),fork=await titles(copy.deck.id);
  const parent=(await readDeckRecords(db)).find(e=>e.deck.id===id);
  const deleted=await deleteDeckRecord(db,id,parent.storageRevision);
  return {history,fork,deleted,after:await titles(id)};
 });
 expect(state).toEqual({history:['B','A'],fork:[],deleted:true,after:[]});
});

test('restore a deleted page in order, with its own earlier revisions, on the static site',async({page})=>{
 await page.goto('http://127.0.0.1:4174/dist/');
 await page.locator('#new-deck').click();
 await page.locator('#slide-title').fill('Cover');
 await page.locator('#add-slide').click();
 await page.locator('#slide-title').fill('Topic');
 await expect(page.locator('#save-state')).toHaveText('已儲存在瀏覽器');
 await page.locator('#slide-title').fill('Revised topic');
 await page.locator('#add-slide').click();
 await page.locator('#slide-title').fill('End');
 await page.locator('#slide-list button').nth(1).click();
 await page.locator('#remove-slide').click();
 await page.locator('#confirm-dialog [value=confirm]').click();
 await expect(page.locator('#slide-list li')).toHaveCount(2);
 await page.reload();await page.locator('#deck-list button').first().click();
 await page.locator('#page-history').click();
 const dialog=page.locator('#page-history-dialog');
 await dialog.locator('select').first().selectOption({index:1});
 await expect(dialog.locator('option').filter({hasText:'移除頁面'})).toHaveCount(1);
 await dialog.locator('button.primary').click();
 await expect(page.locator('#slide-list .slide-select span:last-child')).toHaveText(['Cover','Revised topic','End']);
 await page.locator('#page-history').click();
 await expect(dialog.locator('select')).toHaveCount(1);
 await dialog.locator('select').selectOption({index:1});
 await dialog.locator('button.primary').click();
 await expect(page.locator('#slide-title')).toHaveValue('Topic');
});

test('old slides share original artwork, keep the latest thirty edits and yield to a deck save on quota abort',async({page})=>{
 await page.goto('/');
 const state=await page.evaluate(async()=>{
  const {openDocumentStore,saveDeckRecord,readPageHistory,readDocument}=await import('/storage.js');
  const {createDeck}=await import('/core/deck.js');
  const db=await openDocumentStore('history-budget');
  const deck=createDeck('Images');
  const image='data:image/png;base64,'+'A'.repeat(300000);
  deck.slides[0].image=image;
  let entry=(await saveDeckRecord(db,{deck},'copy')).entry;
  for(let i=1;i<=32;i++){
   entry.deck.slides[0].notes=String(i);
   entry=(await saveDeckRecord(db,entry,'copy')).entry;
  }
  const slide=deck.slides[0].id;
  const rows=await readPageHistory(db,deck.id,slide);
  const saved=await readDocument(db,'page:'+deck.id+':'+slide);
  // Abort a real IndexedDB transaction after its deck write, then exercise
  // the browser's quota path without exhausting disk space on a CI machine.
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(!String(key).startsWith('page:'))return put.call(this,value,key);
   IDBObjectStore.prototype.put=put;
   Object.defineProperty(this.transaction,'error',{value:new DOMException('Quota exhausted','QuotaExceededError')});
   this.transaction.abort();
  };
  entry.deck.slides[0].notes='Last edit';
  const {historySkipped}=await saveDeckRecord(db,entry,'copy');
  const committed=await readDocument(db,'deck:'+deck.id);
  return {historySkipped,total:rows.length,images:saved.images.length,
   contents:rows.every(row=>row.slide.image===image),oldest:rows.at(-1).slide.notes,
   latest:rows[0].slide.notes,revision:committed.storageRevision,notes:committed.deck.slides[0].notes};
 });
 expect(state).toEqual({historySkipped:true,total:30,images:1,contents:true,oldest:'2',latest:'31',revision:34,notes:'Last edit'});
});
