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

test('visual duplication beyond the image budget preserves the last valid deck after reload',async({page})=>{
 // A small decodable PNG with trailing padding exercises the encoded-image budget.
 const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a11cAAAAASUVORK5CYII=','base64');
 const image='data:image/png;base64,'+Buffer.concat([pixel,Buffer.alloc(1650000-pixel.length)]).toString('base64');
 const deck={schemaVersion:1,id:'visual-budget-fixture',title:'Visual budget regression',theme:'editorial',revision:0,slides:Array.from({length:5},(_,index)=>({id:`slide-${index}`,layout:'title',title:`Visual ${index+1}`,body:'',notes:'Keep these notes',duration:60,drawings:[],image}))};
 await page.goto('/');await page.locator('#file-input').setInputFiles({name:'visual-budget.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
 await expect(page.locator('#slide-list li')).toHaveCount(5);await settled(page);
 await page.locator('#duplicate-slide').click();await expect(page.locator('#slide-list li')).toHaveCount(5);
 await expect(page.locator('#toast')).toContainText('保留');
 await page.reload();await expect(page.locator('#deck-list button')).toHaveCount(1);await page.locator('#deck-list button').click();await expect(page.locator('#slide-list li')).toHaveCount(5);
 const boundary=await page.evaluate(async()=>{
  const {openDocumentStore,readDeckRecords,saveDeckRecord}=await import('/storage.js');
  const db=await openDocumentStore('slides-helper');const [entry]=await readDeckRecords(db);
  const invalid=structuredClone(entry);invalid.deck.slides.push({...invalid.deck.slides[0],id:crypto.randomUUID()});
  let rejected=false;try{await saveDeckRecord(db,invalid,' conflict');}catch{rejected=true;}
  const [saved]=await readDeckRecords(db);db.close();return {rejected,count:saved.deck.slides.length};
 });
 expect(boundary).toEqual({rejected:true,count:5});
});

async function holdDatabase(context){
 const blocker=await context.newPage();
 await blocker.goto('/');
 await blocker.evaluate(async()=>{
  const {openDocumentStore}=await import('/storage.js');
  const db=await openDocumentStore('slides-helper');
  const tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents');
  window.release=()=>{tx.abort();db.close();};
  await new Promise(resolve=>{
   function hold(){store.get('hold').onsuccess=()=>{resolve();hold();};}
   hold();
  });
 });
 return blocker;
}

test('an immediate reload recovers the most recent edit while another tab holds the database',async({context,page})=>{
 await page.goto('/');await page.locator('#templates button').first().click();
 await page.locator('#review-deck').click();await page.locator('#workflow-finalize').click();
 await expect(page.locator('#reopen-design')).toBeVisible();await settled(page);
 const blocker=await holdDatabase(context);
 try{
  await page.locator('#reopen-design').click();
  await page.locator('#slide-title').fill('A revision made just before reload');
  await page.reload({waitUntil:'commit'});
 }finally{
  await blocker.evaluate(()=>window.release());await blocker.close();
 }
 await expect(page.locator('#deck-list button')).toHaveCount(1);
 await page.locator('#deck-list button').click();
 await expect(page.locator('#slide-title')).toHaveValue('A revision made just before reload');
 await expect(page.locator('#present')).toBeHidden();
 await settled(page);await page.reload();
 await expect(page.locator('#deck-list button')).toHaveCount(1);
});

test('a blocked library cannot swallow an image deck larger than the session storage quota',async({page,context})=>{
 test.setTimeout(90000);
 await page.goto('/');await page.waitForSelector('#workflow-start');
 const blocker=await holdDatabase(context);
 try{
  await page.evaluate(async()=>{
   const {createDeck}=await import('/core/deck.js');
   const deck=createDeck('Large checkpoint'),slide=deck.slides[0];
   const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a11cAAAAASUVORK5CYII'+'A'.repeat(1970001);
   deck.slides=[slide,...[1,2,3].map(i=>({...slide,id:crypto.randomUUID(),title:'Picture '+i,image}))];
   const transfer=new DataTransfer();
   transfer.items.add(new File([JSON.stringify(deck)],'large.json',{type:'application/json'}));
   const input=document.querySelector('#file-input');input.files=transfer.files;input.dispatchEvent(new Event('change'));
  });
  await expect(page.locator('#slide-list li')).toHaveCount(4);
  await page.locator('#slide-title').fill('The very last edit');
  await page.reload({waitUntil:'commit'});
 }finally{
  await blocker.evaluate(()=>window.release());await blocker.close();
 }
 await expect(page.locator('#deck-list button')).toHaveCount(1);
 await page.reload();await expect(page.locator('#deck-list button')).toHaveCount(1);
 await page.locator('#deck-list button').click();
 await expect(page.locator('#slide-title')).toHaveValue('The very last edit');
 await expect(page.locator('#slide-list li')).toHaveCount(4);
 expect(await page.evaluate(async()=>{
  const {openDocumentStore}=await import('/storage.js');
  const db=await openDocumentStore('slides-helper.recovery');
  const count=db.transaction('documents').objectStore('documents').count();
  return new Promise(resolve=>{count.onsuccess=()=>{db.close();resolve(count.result);};});
 })).toBe(0);
});

test('library reads only selected history, resolves fast switches and restores the right snapshot',async({page})=>{
 await page.goto('/');
 await page.waitForSelector('#workflow-start');
 await page.evaluate(async()=>{
  const {openDocumentStore,writeDocument}=await import('/storage.js');
  const {createDeck}=await import('/core/deck.js');
  const db=await openDocumentStore('slides-helper');
  for(const title of ['Alpha','Beta']){
   const deck=createDeck(title,'editorial');
   deck.id=title;
   deck.slides[0].title=title;
   await writeDocument(db,'deck:'+title,{deck,modifiedAt:'2026-03-01T00:00:00Z',storageRevision:1});
   deck.slides[0].title=title+' saved';
   await writeDocument(db,'history:'+title,[{deck,savedAt:'2026-02-01T00:00:00Z'}]);
  }
  db.close();
 });
 await page.addInitScript(()=>{
  const get=IDBObjectStore.prototype.get;
  window.historyReads=[];
  IDBObjectStore.prototype.get=function(key){
   if(String(key).startsWith('history:'))window.historyReads.push(key);
   return get.call(this,key);
  };
 });
 await page.reload();
 await expect(page.locator('#deck-list button')).toHaveCount(2);
 expect(await page.evaluate(()=>window.historyReads)).toEqual([]);
 await page.evaluate(()=>{
  const [a,b]=document.querySelectorAll('#deck-list button');
  a.click();b.click();
 });
 await expect(page.locator('#deck-title')).toHaveValue('Beta');
 await page.click('#restore-version');
 await expect(page.locator('#slide-title')).toHaveValue('Beta saved');
 await page.click('#back');
 await page.locator('#deck-list button').filter({hasText:'Alpha'}).click();
 await expect(page.locator('#deck-title')).toHaveValue('Alpha');
 await page.click('#save-version');
 await expect(page.locator('#version-list option')).toHaveCount(2);
 await page.selectOption('#version-list','1');
 await page.click('#restore-version');
 await expect(page.locator('#slide-title')).toHaveValue('Alpha saved');
});

test('undo and redo on a conflict copy never write to the other author’s deck',async({page,context})=>{
 await page.goto('/');
 await page.click('#new-deck');
 await page.fill('#deck-title','Shared notes');
 await page.fill('#slide-title','Starting point');
 await settled(page);
 const other=await context.newPage();
 await other.goto('/');
 await other.click('#deck-list button');
 await expect(other.locator('#slide-title')).toHaveValue('Starting point');
 await page.fill('#slide-title','Saved by first author');
 await settled(page);
 await other.fill('#slide-title','Saved by second author');
 await expect(other.locator('#toast')).toContainText('衝突副本');
 await settled(other);
 await other.click('#undo');
 await expect(other.locator('#slide-title')).toHaveValue('Starting point');
 await settled(other);
 await other.click('#redo');
 await expect(other.locator('#slide-title')).toHaveValue('Saved by second author');
 await settled(other);
 await page.reload();
 await expect(page.locator('#deck-list button')).toHaveCount(2);
 await page.locator('#deck-list button').filter({hasNotText:'衝突副本'}).click();
 await expect(page.locator('#slide-title')).toHaveValue('Saved by first author');
 await other.close();
});
