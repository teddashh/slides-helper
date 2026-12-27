import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';

test('a listener can pause real speech and ink, download that exact show and edit a separate copy',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.locator('#listen-example').click({timeout:2500});
 await page.locator('#folio-play').click();
 const alpha=()=>page.locator('#folio-ink').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,274,530,1).data).some(Boolean));
 await expect.poll(alpha).toBeTruthy();
 await page.locator('#folio-play').click();
 await expect(page.locator('#folio-play')).toContainText('繼續');
 await page.locator('#folio-play').click();
 await expect(page.locator('#folio-number')).toHaveText('2 / 3');
 await expect(page.locator('#folio-scene')).toContainText('25%');
 await expect(page.locator('#folio-number')).toHaveText('3 / 3');
 await expect(page.locator('#folio-play')).toContainText('重播');
 const download=page.waitForEvent('download');
 await page.locator('#folio-pptx').click();
 const zip=await JSZip.loadAsync(await readFile(await(await download).path()));
 expect(zip.file(/^ppt\/charts\/chart[0-9]+\.xml$/)).toHaveLength(0);
 const marked=await zip.file('ppt/slides/slide2.xml').async('string');
 expect(marked).toContain('<a:t>25%</a:t>');
 for(let i=1;i<=3;i++){
  const xml=await zip.file('ppt/slides/slide'+i+'.xml').async('string');
  expect(xml).toContain('name="brand-logo"');expect(xml).toContain('advTm=');
  expect(xml).toContain('val="40000"');
  const bytes=await zip.file('ppt/media/narration-'+i+'.wav').async('nodebuffer');
  expect(bytes.equals(await readFile('public/showcase/'+i+'.wav'))).toBe(true);
 }
 await page.locator('#folio-edit').click();
 await expect(page.locator('#brand-open')).toContainText('FOLIO');
 await expect(page.locator('#slide-title')).toHaveValue('週末，誰回來讀書？');
 await expect(page.locator('#preview [data-asset="photo"]')).toHaveCount(1);
 await page.locator('#slide-title').fill('讀者回來了');
 await expect(page.locator('#preview')).toContainText('讀者回來了');
});

test('the published demo fits phone, tablet and desktop, and downloads through the Pages worker',async({page})=>{
 const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
 await page.goto(demo+'guide.html#folio');
 await expect(page.locator('#folio-play')).toBeEnabled();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 }
 const file=page.waitForEvent('download');await page.locator('#folio-pptx').click();
 const zip=await JSZip.loadAsync(await readFile(await(await file).path()));
 expect(zip.file(/^ppt\/media\/.+wav$/)).toHaveLength(3);
});

test('AI case has synchronized narration, independent brand download and native working copy',async({page})=>{
 await page.goto('http://127.0.0.1:4174/dist/');
 await page.locator('#ai-example').click({timeout:3000});
 await expect(page.locator('#ai-number')).toHaveText('1 / 8');
 await expect(page.locator('#ai-scene')).toContainText('AI 客服');
 await page.locator('#ai-play').click();
 await page.locator('#ai-next').click();
 await expect(page.locator('#ai-number')).toHaveText('2 / 8');
 await page.locator('#folio-play').click();
 await expect(page.locator('#ai-play')).toContainText('繼續');
 await page.locator('#ai-prev').click();
 await expect(page.locator('#ai-number')).toHaveText('1 / 8');
 for(const type of ['pptx','editable']){
  const file=page.waitForEvent('download');
  await page.locator('#ai-'+type).click();
  const result=await file;
  const zip=await JSZip.loadAsync(await readFile(await result.path()),{checkCRC32:true});
  expect(zip.file(/^ppt\/slides\/slide\d+\.xml$/)).toHaveLength(8);
  expect(zip.file(/^ppt\/media\/.+\.wav$/)).toHaveLength(type==='pptx'?8:0);
  if(type==='editable'){
   expect(zip.file(/^ppt\/charts\/chart\d+.xml$/)).toHaveLength(1);
   expect(await zip.file('ppt/slides/slide4.xml').async('string')).toContain('<a:tbl>');
  }else for(let i=1;i<=8;i++){
   const wav=await zip.file('ppt/media/narration-'+i+'.wav').async('nodebuffer');
   expect(wav.equals(await readFile('public/showcase/ai/'+i+'.wav'))).toBe(true);
  }
 }
 await page.locator('#ai-edit').click();
 await expect(page.locator('#slide-title')).toHaveValue(/該全面上線/);
 await expect(page.locator('#brand-open')).toContainText('OrgSlave');
});

test('the editable copy keeps every original take and only invalidates changed slides',async({page})=>{
 await page.goto('http://127.0.0.1:4174/dist/#folio');
 await expect(page.locator('#slide-title')).toHaveValue('週末，誰回來讀書？');
 await page.fill('#slide-title','週末的讀者');
 await page.click('#review-deck');await page.click('#workflow-finalize');await expect(page.locator('#voice-open')).toBeVisible();await page.click('#voice-open');
 await expect(page.locator('#voice-status')).toContainText('變更',{timeout:2200});
 await page.click('#voice-next');
 await expect(page.locator('#voice-status')).toContainText('2 筆');
 await expect(page.locator('#voice-play')).toBeEnabled();
 const result=page.waitForEvent('download');
 await page.click('#voice-download');
 expect(await readFile(await(await result).path())).toEqual(await readFile('public/showcase/2.wav'));
});

test('a missing soundtrack still opens an editable deck without a partial set of takes',async({page})=>{
 await page.route('**/showcase/3.wav',route=>route.abort());
 await page.goto('/#folio');
 await expect(page.locator('#slide-title')).toHaveValue('週末，誰回來讀書？');
 await expect(page.getByText('已開啟投影片，未能複製配音。')).toBeVisible();
 await page.click('#review-deck');await page.click('#workflow-finalize');await expect(page.locator('#voice-open')).toBeVisible();await page.click('#voice-open');
 await expect(page.locator('#voice-status')).toHaveText('尚未錄音');
});

test('the gallery names each case and exports the original photos and narration',async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto('http://127.0.0.1:4174/dist/');
 await page.locator('#cinema-example').click({timeout:2500});
 await expect(page.locator('.showcase')).toHaveCount(3);
 await expect(page.locator('.showcase h2')).toHaveText(['AI 客服，該全面上線嗎？','兩張收據，一通電話','週末，誰回來讀書？']);
 await expect(page.locator('body')).not.toContainText(/自訓|短劇|社畜劇場|Gemini|Grok|國片|免費配音|API Key|SQLite/i);
 await expect(page.locator('#cinema-number')).toHaveText('1 / 3');
 for(const w of [375,768,1440]){
  await page.setViewportSize({width:w,height:850});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 }
 await page.click('#cinema-play');
 for(const [i,phrase] of ['先開單','被扣兩次','真人確認退款'].entries()){
  await expect(page.locator('#cinema-script')).toContainText(phrase,{timeout:10000});
  await expect(page.locator('#cinema-scene')).toContainText(phrase);
  await expect(page.locator('#cinema-number')).toHaveText((i+1)+' / 3');
 }
 await expect(page.locator('#cinema-play')).toContainText('重播',{timeout:10000});
 for(const version of ['pptx','editable']){
  const download=page.waitForEvent('download');
  await page.click('#cinema-'+version);
  const zip=await JSZip.loadAsync(await readFile(await(await download).path()),{checkCRC32:true});
  expect(zip.file(/^ppt\/media\/.*wav$/)).toHaveLength(version==='pptx'?3:0);
  for(let n=1;n<=3;n++){
   const slide=await zip.file('ppt/slides/slide'+n+'.xml').async('string');
   expect(slide).toContain('<p:pic>');
   expect(slide).toContain('<a:t>');
   if(version==='pptx'){
    const bytes=await zip.file('ppt/media/narration-'+n+'.wav').async('nodebuffer');
    expect(bytes.equals(await readFile('public/showcase/cinema/'+n+'.wav'))).toBe(true);
    expect(slide).toContain('advTm=');
   }
  }
 }
 await page.click('#cinema-edit');
 await expect(page.locator('#brand-open')).toContainText('OrgSlave');
 await expect(page.locator('#slide-title')).toHaveValue(/先開單/);
 await expect(page.locator('#preview [data-asset="photo"]')).toHaveCount(1);
});

test('gallery follows the editor language and switching controls keeps the current slide and recording',async({page})=>{
 await page.goto('/');
 await expect(page.locator('.intro-actions')).not.toContainText(/國片|免費配音|Grok|Gemini/i);
 await page.click('#language');
 await page.click('#ai-example');
 await expect(page.locator('#ai-play')).toHaveText('Play');
 await expect(page.locator('#ai-script')).toContainText('package tracking');
 await expect(page.locator('body')).not.toContainText(/office short|free voice|Grok|Gemini|SQLite/i);
 await page.click('#ai-next');
 await page.click('#ai-play');
 await expect(page.locator('#ai-play')).toHaveText('Pause');
 await page.click('#language');
 await expect(page.locator('#ai-play')).toHaveText('暫停');
 await expect(page.locator('#ai-script')).toContainText('一千件');
 await expect(page.locator('#ai-number')).toHaveText('2 / 8');
 await page.click('#ai-edit');
 await expect(page.locator('#language')).toHaveText('English');
 await expect(page.locator('#slide-title')).toHaveValue(/該全面上線/);
});

const han=/[\u3400-\u9fff]/;
for(const [id,count] of [['ai',8],['cinema',3],['folio',3]]){
 test('English '+id+' plays, downloads and opens a narrated English copy',async({page})=>{
  const root='http://127.0.0.1:4174/dist/';
  await page.goto(root+'guide.html?lang=en#'+id);
  const el=key=>page.locator('#'+id+'-'+key);
  await expect(el('play')).toHaveText('Play');
  await expect(el('scene')).not.toContainText(han);
  const sample=JSON.parse(await readFile('public/showcase/en/'+id+'/project.json','utf8'));
  await expect(el('script')).toHaveText(sample.slides[0].notes);
  const voice=page.waitForResponse(r=>r.url().endsWith('/showcase/en/'+id+'/1.mp3'));
  await el('play').click();await voice;
  await expect(el('play')).toHaveText('Pause');
  await el('play').click();
  for(const type of ['pptx','editable']){
   const download=page.waitForEvent('download');await el(type).click();
   const result=await download;
   expect(result.suggestedFilename()).toMatch(/-en(-editable)?\.pptx$/);
   const zip=await JSZip.loadAsync(await readFile(await result.path()),{checkCRC32:true});
   expect(zip.file(/^ppt\/media\/.*wav$/)).toHaveLength(type==='pptx'?Number(count):0);
   for(let i=1;i<=Number(count);i++){
    const xml=await zip.file('ppt/slides/slide'+i+'.xml').async('string');
    expect(xml).not.toMatch(han);
    if(type==='editable'){
     const notes=await zip.file('ppt/notesSlides/notesSlide'+i+'.xml').async('string');
     expect(notes).not.toMatch(han);
     const copy=notes.replace(/<[^>]+>/g,'').replaceAll('&apos;',"'").replaceAll('&#39;',"'");
     expect(copy).toContain(sample.slides[i-1].notes);
    }else{
     const wav=await zip.file('ppt/media/narration-'+i+'.wav').async('nodebuffer');
     expect(wav.toString('ascii',0,4)).toBe('RIFF');
     expect(wav.length).toBeGreaterThan(16000);
    }
   }
   if(type==='editable'&&id!=='cinema')expect(zip.file(/^ppt\/charts\/chart\d+.xml$/)).toHaveLength(1);
  }
  await el('edit').click();
  await expect(page.locator('#slide-title')).toHaveValue(sample.slides[0].title.replaceAll('\n',''));
  await page.click('#review-deck');await page.click('#workflow-finalize');await expect(page.locator('#voice-open')).toBeVisible();await page.click('#voice-open');
  await expect(page.locator('#voice-play')).toBeEnabled();
 });
}

test('a failed language change leaves the original deck and download in the same language',async({page})=>{
 await page.goto('/guide.html#ai');
 await expect(page.locator('#ai-play')).toBeEnabled();
 await page.route('**/showcase/en/ai/project.json',route=>route.abort());
 await page.click('#language');
 await expect(page.locator('#language-error')).not.toBeEmpty();
 await expect(page.locator('#ai-scene')).toContainText('AI 客服');
 await expect(page.locator('#ai-edit')).toHaveAttribute('href','./#ai');
 await expect(page.locator('#ai-play')).toHaveText('播放');
 await page.unroute('**/showcase/en/ai/project.json');
 await page.click('#language');await expect(page.locator('#ai-play')).toHaveText('Play');
 await expect(page.locator('#ai-script')).not.toContainText(han);
});
