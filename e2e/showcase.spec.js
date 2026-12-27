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
 await expect(page.locator('#ai-play')).toContainText('Resume');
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
