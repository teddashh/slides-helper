import {test,expect} from '@playwright/test';
import JSZip from 'jszip';
import {readFile} from 'node:fs/promises';

const demo='http://127.0.0.1:4174/dist/';
function sample(seconds=2){
 const buffer=Buffer.alloc(44+seconds*32000);
 buffer.write('RIFF');buffer.write('WAVEfmt ',8);buffer.write('data',36);
 for(const [i,n] of [[4,buffer.length-8],[16,16],[24,16000],[28,32000],[40,buffer.length-44]])buffer.writeUInt32LE(n,i);
 for(const [i,n] of [[20,1],[22,1],[32,2],[34,16]])buffer.writeUInt16LE(n,i);
 for(let i=44;i<buffer.length;i+=2)buffer.writeInt16LE((i*3%5000)-2500,i);
 return {name:'private.wav',mimeType:'audio/wav',buffer};
}
async function prepare(page,url='/',count=1){
 await page.goto(url);await page.click('#new-deck');
 for(let n=1;n<=count;n++){
  if(n>1)await page.click('#add-slide');
  await page.fill('#slide-title','Page '+n);
  await page.locator('#author-notes summary').click();await page.fill('#slide-notes','Private note '+n);
  await page.locator('#author-notes summary').click();
 }
 await expect(page.locator('#voice-open')).toBeHidden();
 await page.click('#review-deck');await page.click('#workflow-finalize');
 await page.locator('#voice-open').click({timeout:3500});
}
async function upload(page,seconds=2){
 await page.locator('#voice-upload').setInputFiles(sample(seconds));
 await expect(page.locator('#voice-play')).toBeEnabled();
}
async function draw(page){
 const r=await page.locator('#voice-ink').boundingBox();
 await page.mouse.move(r.x+r.width*.12,r.y+r.height*.45);await page.mouse.down();
 await page.mouse.move(r.x+r.width*.55,r.y+r.height*.45,{steps:8});await page.mouse.up();
}
async function download(page,selector){
 const event=page.waitForEvent('download');await page.click(selector);
 return readFile(await(await event).path());
}
for(const local of [false,true])test('private audio, timed ink and explicit PowerPoint export '+(local?'on local app':'on Pages'),async({page})=>{
 const posts=[];page.on('request',r=>{if(r.method()==='POST')posts.push(r.url());});
 await page.setViewportSize({width:local?1440:390,height:900});
 await prepare(page,local?'/':demo);await upload(page,4);
 await page.click('#voice-paint');await page.waitForFunction(()=>Number(document.querySelector('#voice-seek').value)>=0.26);
 await draw(page);await page.click('#voice-stop');
 await expect(page.locator('#voice-status')).toContainText('1 筆');
 expect(await page.locator('#voice-studio').evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBeTruthy();
 await page.click('#voice-close');
 const backup=JSON.parse((await download(page,'#export-json')).toString());
 expect(backup.slides[0].drawings).toEqual([]);
 expect(JSON.stringify(backup)).not.toMatch(/wav|RIFF|data:audio/);
 await page.reload();await page.locator('#deck-list button').first().click();
 await page.click('#voice-open');await expect(page.locator('#voice-play')).toBeEnabled();
 const pptx=await JSZip.loadAsync(await download(page,'#voice-export'));
 const audio=pptx.file(/media\/.*\.wav$/);
 expect(audio).toHaveLength(1);
 expect((await audio[0].async('nodebuffer')).length).toBe(128044);
 const slide=await pptx.file('ppt/slides/slide1.xml').async('string');
 expect(slide).toContain('p:audio');expect(slide).toContain('advTm=');
 expect(slide).toMatch(/delay="[1-9]\d\d+"/);
 for(const f of pptx.file(/notesSlides\/notesSlide\d+\.xml$/))expect(await f.async('string')).not.toContain('Private note');
 await page.click('#voice-close');
 expect(posts).toEqual([]);
 const normal=await JSZip.loadAsync(await download(page,'#export-pptx'));
 expect(normal.file(/\.wav$/)).toHaveLength(0);
});
test('canceling a second take and changing speaker notes cannot silently replace or replay a recording',async({page})=>{
 await prepare(page);await upload(page,4);
 await page.click('#voice-paint');await draw(page);await page.click('#voice-cancel');
 await expect(page.locator('#voice-status')).toContainText('0 筆');
 await page.click('#voice-close');await page.click('#rehearse');
 await page.fill('#slide-notes','This is a different note.');
 await page.click('#voice-open');
 await expect(page.locator('#voice-status')).toContainText('變更');
 await expect(page.locator('#voice-play')).toBeDisabled();
 await expect(page.locator('#voice-download')).toBeEnabled();
});

test('live voice pauses with the private pen clock, mirrors only ink and advances after the take',async({page,context})=>{
 await prepare(page,demo,2);
 await page.selectOption('#voice-page','1');await expect(page.locator('#voice-record')).toBeEnabled();await upload(page,2);await page.click('#voice-prev');await expect(page.locator('#voice-record')).toBeEnabled();await upload(page,4);
 await page.click('#voice-paint');await page.waitForFunction(()=>Number(document.querySelector('#voice-seek').value)>=0.75);await draw(page);await page.click('#voice-stop');
 await expect(page.locator('#voice-status')).toContainText('1 筆');await page.click('#voice-close');
 await page.click('#present');
 const opened=context.waitForEvent('page');await page.click('#audience');
 const audience=await opened;
 await expect(audience.locator('#audience-slide')).toContainText('Page 1');
 const ink=target=>target.locator('canvas').first().evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x));
 await page.locator('#live-voice-auto').check({timeout:3500});
 await page.click('#live-voice-play');await page.click('#live-voice-play');
 await page.waitForTimeout(900);
 expect(await ink(audience)).toBe(false);
 await page.click('#live-voice-play');
 await expect.poll(()=>ink(audience)).toBe(true);
 await expect(audience.locator('body')).not.toContainText('Private note');
 await expect(audience.locator('#audience-slide')).toContainText('Page 2',{timeout:7000});
 expect(await ink(audience)).toBe(false);
 await expect(page.locator('#live-voice-play')).toHaveAttribute('aria-pressed','true');
 await page.click('#exit-presenter');
 await expect(audience.locator('#audience-stage')).toBeHidden();
});
test('one private reference fills only unrecorded notes, never overwrites the author or includes the reference in PPTX',async({page})=>{
 const requests=[];
 await page.route('**/api/voice-clone',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{available:true}});
  requests.push(route.request().postDataJSON());
  await route.fulfill({body:sample(1).buffer,contentType:'audio/wav'});
 });
 await prepare(page,'/',2);
 await page.selectOption('#voice-page','0');
 await expect(page.locator('#voice-record')).toBeEnabled();await upload(page,2);
 await page.locator('#voice-clone summary').click({timeout:2500});
 await page.locator('#voice-reference-file').setInputFiles(sample(4));
 await page.fill('#voice-reference-text','This is the transcript of the private reference.');
 await expect(page.locator('#voice-batch')).toBeDisabled();
 await page.check('#voice-consent');
 await page.click('#voice-batch');
 await expect(page.locator('#voice-status')).toContainText('1 段');
 expect(requests.map(r=>r.text)).toEqual(['Private note 2']);
 const zip=await JSZip.loadAsync(await download(page,'#voice-export'));
 const sizes=await Promise.all(zip.file(/\.wav$/).map(async f=>(await f.async('uint8array')).length));
 expect(sizes.sort((a,b)=>a-b)).toEqual([32044,64044]);
 await page.click('#voice-close');await page.click('#voice-open');
 await page.click('#voice-clone summary');
 await expect(page.locator('#voice-reference-player')).toBeHidden();
 await expect(page.locator('#voice-consent')).not.toBeChecked();
});

test.use({launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}});
 test('drawing after a live recording preserves earlier strokes and the WAV',async({page})=>{
  await prepare(page);await page.click('#voice-record');
  await expect(page.locator('#voice-status')).toContainText('錄音中');
  await page.waitForTimeout(350);await draw(page);await page.click('#voice-stop');
  await expect(page.locator('#voice-status')).toContainText('1 筆');
  const first=await download(page,'#voice-download');
  expect(first.length).toBeGreaterThan(9000);
  await page.click('#voice-paint');await draw(page);await page.click('#voice-stop');
  await expect(page.locator('#voice-status')).toContainText('2 筆',{timeout:2000});
  await page.click('#voice-close');await page.click('#voice-open');
  await expect(page.locator('#voice-status')).toContainText('2 筆');
  expect((await download(page,'#voice-download')).equals(first)).toBeTruthy();
  await page.click('#voice-paint');await page.click('#voice-clear');await page.click('#voice-stop');
  await expect(page.locator('#voice-status')).toContainText('0 筆');
 });

test('opening the studio is read-only and another tab cannot save a take under a changed project',async({page,context})=>{
 await prepare(page);await page.click('#voice-close');
 const other=await context.newPage();await other.goto('/');await other.click('#deck-list button');
 await page.click('#voice-open');await other.click('#voice-open');
 await upload(other,2);const original=await download(other,'#voice-download');await other.click('#voice-close');await other.click('#voice-open');
 await expect(other.locator('#voice-play')).toBeEnabled({timeout:2200});
 await page.fill('#voice-script','An edited narration');await page.locator('#voice-script').blur();
 await expect(page.locator('#save-state')).toContainText('已儲存');
 await other.click('#voice-paint');await draw(other);await other.click('#voice-stop');
 await expect(other.locator('#voice-status')).toContainText('另一個分頁');
 await other.reload();await expect(other.locator('#deck-list button')).toHaveCount(1);
 await other.click('#deck-list button');await other.click('#voice-open');
 await expect(other.locator('#voice-script')).toHaveValue('An edited narration');
 await expect(other.locator('#voice-play')).toBeDisabled();
 expect((await download(other,'#voice-download')).equals(original)).toBeTruthy();
});

test('a delayed operation cannot recreate voice data after a deck was deleted',async({page})=>{
 await prepare(page);
 const count=await page.evaluate(async()=>{
  const {openDocumentStore,readDeckRecords,deleteDeckRecord}=await import('./storage.js');
  const db=await openDocumentStore('slides-helper'),[item]=await readDeckRecords(db);
  return deleteDeckRecord(db,item.deck.id,item.storageRevision);
 });
 expect(count).toBe(true);
 await page.locator('#voice-upload').setInputFiles(sample(1));
 await expect(page.locator('#voice-status')).toContainText('另一個分頁',{timeout:2000});
 await expect(page.locator('#voice-download')).toBeDisabled();
});

test('a translucent highlight can be added while paused, survives reopening and follows the voice clock on both screens',async({page,context})=>{
 await prepare(page,demo);
 await upload(page,5);
 await page.click('#voice-paint');
 await page.waitForFunction(()=>Number(document.querySelector('#voice-seek').value)>=.6);
 await page.click('#voice-play');
 await page.click('#voice-highlighter');
 await expect(page.locator('#voice-highlighter')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#voice-color')).toHaveValue('#ffdf27');
 await draw(page);
 const samplePixel=canvas=>canvas.evaluate(c=>Array.from(c.getContext('2d').getImageData(c.width*.3,c.height*.45+10,1,1).data));
 const check=async canvas=>{
  const [red,green,blue,alpha]=await samplePixel(canvas);
  expect(red).toBeGreaterThan(250);expect(green).toBeGreaterThan(218);expect(blue).toBeLessThan(45);
  expect(alpha).toBe(102);
 };
 await check(page.locator('#voice-ink'));
 await page.click('#voice-pen');
 await expect(page.locator('#voice-color')).toHaveValue('#d64224');
 await page.click('#voice-stop');
 await expect(page.locator('#voice-status')).toContainText('1 筆');
 await page.click('#voice-close');
 await page.reload();await page.locator('#deck-list button').first().click();
 await page.click('#voice-open');await expect(page.locator('#voice-play')).toBeEnabled();
 const pptx=await JSZip.loadAsync(await download(page,'#voice-export'));
 const xml=await pptx.file('ppt/slides/slide1.xml').async('string');
 expect(xml).toContain('<a:srgbClr val="ffdf27"><a:alpha val="40000"/>');
 await page.click('#voice-close');await page.click('#present');
 const opened=context.waitForEvent('page');await page.click('#audience');
 const audience=await opened;
 await expect(audience.locator('#audience-slide')).toContainText('Page 1');
 const mirror=audience.locator('canvas').first();
 expect((await samplePixel(mirror))[3]).toBe(0);
 await page.click('#live-voice-play');
 await expect.poll(async()=>(await samplePixel(mirror))[3]).toBe(102);
 await check(page.locator('#drawing'));await check(mirror);
 await page.click('#exit-presenter');
});
