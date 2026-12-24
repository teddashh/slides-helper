import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {createDeck,createSlide} from '../core/deck.js';
import {importPptx} from '../lib/pptx.js';

const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
async function save(page,selector){
 const download=page.waitForEvent('download');
 await page.locator(selector).click();
 return readFile(await(await download).path());
}
for(const local of [true,false]){
 test((local?'server':'static')+' audience copies filter sensitive data before export and keep page numbering',async({page})=>{
  const deck=createDeck('Annual plan');
  deck.slides=Array.from({length:5},(_,i)=>({...createSlide('Page '+(i+1)),body:'Body '+(i+1),notes:'Private note '+(i+1),
   sections:[{id:'part',kind:'demo',title:'Private section',script:'Rehearsal only',duration:45}]}));
  deck.finalized=!local;
  const requests=[];
  page.on('request',r=>{if(r.url().includes('api/export/pptx'))requests.push(r.postDataJSON());});
  await page.addInitScript(()=>{
   window.workerCopies=[];
   const send=Worker.prototype.postMessage;
   Worker.prototype.postMessage=function(value,...args){
    if(value?.slides)window.workerCopies.push(value);
    return send.call(this,value,...args);
   };
  });
  await page.goto(local?'/':demo);
  await expect(page.locator('#new-deck')).toBeEnabled();
  if(!local)await page.locator('#language').click();
  await page.locator('#file-input').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
  await expect(page.locator('#editor')).toHaveAttribute('data-stage',local?'design':'ready');
  await page.locator('#export-audience-pptx').click({timeout:4000});
  const range=page.locator('#export-range'),notes=page.locator('#export-include-notes'),confirm=page.locator('#export-selected');
  await expect(notes).not.toBeChecked();
  await expect(range).toHaveValue('1-5');
  await range.fill('2-8');
  await expect(confirm).toBeDisabled();
  await expect(range).toHaveAttribute('aria-invalid','true');
  await range.fill('2,4-5');
  const bytes=await save(page,'#export-selected');
  const sent=local?requests:await page.evaluate(()=>window.workerCopies);
  expect(sent).toHaveLength(1);
  expect(JSON.stringify(sent)).not.toMatch(/Private|Rehearsal|Page [13]|Body [13]|sections/);
  expect(sent[0].exportPages.pages).toEqual([2,4,5]);
  const zip=await JSZip.loadAsync(bytes);
  expect(zip.file(/^ppt\/slides\/slide\d+.xml$/)).toHaveLength(3);
  expect(await zip.file('ppt/slides/slide1.xml').async('string')).toContain('02 / 05');
  expect((await importPptx(bytes)).slides.map(s=>[s.title,s.notes])).toEqual([['Page 2',''],['Page 4',''],['Page 5','']]);
  await page.locator('#export-audience-pptx').click();
  await range.fill('4');await notes.check();
  expect((await importPptx(await save(page,'#export-selected'))).slides[0].notes).toBe('Private note 4');
  await page.locator('#export-audience-pptx').click();
  await expect(notes).not.toBeChecked();
  await page.keyboard.press('Escape');
  await page.locator('#slide-list .slide-select').nth(2).click();
  const single=await JSZip.loadAsync(await save(page,'#export-slide-pptx'));
  const xml=await single.file('ppt/slides/slide1.xml').async('string');
  expect(xml).toContain('Annual plan');expect(xml).toContain('03 / 05');
  expect(await single.file('ppt/notesSlides/notesSlide1.xml').async('string')).toContain('Private note 3');
  if(!local)expect(requests).toEqual([]);
 });
}
