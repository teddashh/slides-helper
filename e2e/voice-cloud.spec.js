import {test,expect} from '@playwright/test';
import JSZip from 'jszip';
import {readFile} from 'node:fs/promises';
import {startFixture} from './server.mjs';
import {requireFixture} from './require-fixture.js';

test.use({baseURL:async({playwright:_playwright},use)=>{
 const server=await startFixture();
 try{await use('http://127.0.0.1:'+server.address().port);}
 finally{await new Promise(resolve=>server.close(resolve));}
}});
test.beforeEach(requireFixture);
async function prepare(page,url='/'){
 await page.goto(url);await page.click('#new-deck');
 for(const script of ['First script','Second script']){
  if(script.startsWith('Second'))await page.click('#add-slide');
  await page.fill('#slide-title','A private title');
  await page.locator('#author-notes summary').click();await page.fill('#slide-notes',script);
  await page.locator('#author-notes summary').click();
 }
 await page.click('#review-deck');await page.click('#workflow-finalize');
 await page.click('#voice-open');
}
async function enterKey(page,provider){
 await page.selectOption('#voice-provider',provider);await page.click('#voice-keys');
 await expect(page.locator('#provider-'+provider)).toHaveAttribute('aria-pressed','true');
 await page.fill('#ai-key','test-direct-'+provider);
 await page.fill('#ai-model','ignore-this-text-model');
 await page.click('#ai-done');
}
const accept='#confirm-dialog [value=confirm]';
const calls=async request=>(await request.get('/__fixture__/calls')).json();
test('only the selected scripts reach the approved provider and the resulting WAVs export with the deck',async({page,request})=>{
 await page.setViewportSize({width:390,height:850});
 await prepare(page);
 await page.click('#voice-cloud summary',{timeout:2500});
 await enterKey(page,'gemini');await enterKey(page,'xai');
 await page.selectOption('#voice-provider','gemini');
 await page.selectOption('#voice-tone','Kore');
 await page.click('#voice-cloud-one');
 await expect(page.locator('#confirm-text')).toContainText('Gemini');
 await expect(page.locator('#confirm-text')).toContainText('費');
 expect(await calls(request)).toEqual([]);
 await page.click(accept);
 await expect(page.locator('#voice-play')).toBeEnabled();
 await page.selectOption('#voice-provider','xai');
 await page.selectOption('#voice-tone','custom');await page.fill('#voice-id','my-voice_01');
 await page.click('#voice-cloud-all');
 await expect(page.locator('#confirm-text')).toContainText('1 段');
 // Escape cannot inherit the previous dialog's consent.
 await page.keyboard.press('Escape');
 await expect(page.locator('#voice-cloud-all')).toBeEnabled();
 expect(await calls(request)).toHaveLength(1);
 await page.click('#voice-cloud-all');await page.click(accept);
 await expect(page.locator('#voice-status')).toContainText('略過 1');
 expect(await calls(request)).toEqual([{provider:'gemini',voice:'Kore',kind:'voice',text:'First script'},
  {provider:'xai',voice:'my-voice_01',kind:'voice',text:'Second script'}]);
 expect(await page.locator('#voice-studio').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
 await page.click('#voice-cloud-all');
 await expect(page.locator('#voice-status')).toContainText('0 段');
 expect(await calls(request)).toHaveLength(2);
 const download=page.waitForEvent('download');await page.click('#voice-export');
 const zip=await JSZip.loadAsync(await readFile(await(await download).path()));
 expect(zip.file(/media\/.*\.wav$/)).toHaveLength(2);
 for(const f of zip.file(/\.xml$/))expect(await f.async('string')).not.toMatch(/test-direct-|my-voice_|First script|Second script/);
 expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toMatch(/test-direct-|my-voice_/);
 await page.reload();
 await page.locator('#deck-list button').first().click();await page.click('#voice-open');
 await expect(page.locator('#voice-play')).toBeEnabled();
 await page.click('#voice-cloud summary');
 await expect(page.locator('#voice-cloud-one')).toBeDisabled();
});
test('cloud cancellation releases the active request, and failure never replaces an existing take',async({page,request})=>{
 await prepare(page);await page.click('#voice-cloud summary',{timeout:2500});await enterKey(page,'gemini');
 await page.fill('#voice-script','MOCK_SLOW');
 await page.click('#voice-cloud-one');await page.click(accept);
 await expect.poll(()=>calls(request)).toHaveLength(1);
 await page.click('#voice-cancel');
 await expect.poll(async()=>(await(await request.get('/api/generation/status')).json()).active).toBeFalsy();
 await page.fill('#voice-script','MOCK_ERROR');
 await page.locator('#voice-upload').setInputFiles('public/showcase/1.wav');
 await expect(page.locator('#voice-play')).toBeEnabled();
 await page.click('#voice-cloud-one');
 await expect(page.locator('#confirm-text')).toContainText('取代');
 await page.click(accept);
 await expect(page.locator('#voice-status')).toContainText('額度');
 await expect(page.locator('#voice-play')).toBeEnabled();
 expect(await calls(request)).toHaveLength(2);
});
test('Pages never solicits speech credentials',async({page})=>{
 await prepare(page,process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/');
 await expect(page.locator('#voice-cloud')).toHaveCount(0);
});
