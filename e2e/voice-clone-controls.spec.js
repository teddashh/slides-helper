import {test,expect} from '@playwright/test';

test.use({launchOptions:{args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]}});
function speech(seconds=4,rate=16000){
 const wav=Buffer.alloc(44+seconds*rate*2);
 wav.write('RIFF');wav.write('WAVEfmt ',8);wav.write('data',36);
 for(const [offset,n] of [[4,wav.length-8],[16,16],[24,rate],[28,rate*2],[40,wav.length-44]])wav.writeUInt32LE(n,offset);
 for(const [offset,n] of [[20,1],[22,1],[32,2],[34,16]])wav.writeUInt16LE(n,offset);
 for(let i=44;i<wav.length;i+=2)wav.writeInt16LE(i%16384-8192,i);
 return {name:'own.wav',mimeType:'audio/wav',buffer:wav};
}
async function controls(page,available=true){
 const posts=[];
 await page.route('**/api/voice-clone',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{available}});
  posts.push(route.request().postDataJSON());
  await route.fulfill({contentType:'audio/wav',body:speech(1,24000).buffer});
 });
 await page.goto('/');
 await page.waitForSelector('#templates button');
 await page.evaluate(async()=>{
  const {setupVoiceClone}=await import('./voice-clone-controls.js');
  const host=document.createElement('div');host.style.width='min(300px,100%)';
  document.body.prepend(host);
  const status=document.createElement('output');status.id='panel-status';host.append(status);
  let controller;
  window.results=[];
  function begin(){
   if(controller)throw new Error('duplicate request');
   controller=new AbortController();window.controls.busy(true);return controller.signal;
  }
  function finish(){controller=null;window.controls.busy(false);}
  window.cancel=()=>{controller?.abort();finish();};
  window.controls=setupVoiceClone({host,tr:(_zh,en)=>en,notify:text=>{status.textContent=text;},begin,finish,generate:async(synthesize,all)=>{
   const signal=begin();
   try{
    for(const text of all?['One','Two']:['Only']){
     const {wav,durationMs}=await synthesize(text,signal);
     window.results.push([text,durationMs,new DataView(wav.buffer).getUint32(24,true)]);
    }
   }finally{finish();}
  }});
 });
 await page.locator('#voice-clone summary').first().click();
 return posts;
}

test('local voice reference needs explicit consent for each replacement and keeps audio out of drafts',async({page})=>{
 await page.setViewportSize({width:375,height:844});
 const posts=await controls(page);
 await page.locator('#voice-reference-file').setInputFiles(speech(2));
 await expect(page.locator('#panel-status')).toContainText('3');
 await expect(page.locator('#voice-generate')).toBeDisabled();
 await page.locator('#voice-reference-file').setInputFiles(speech());
 await expect(page.locator('#voice-reference-player')).toBeVisible();
 await page.fill('#voice-reference-text','I recorded this reference.');
 await expect(page.locator('#voice-generate')).toBeDisabled();
 expect(posts).toEqual([]);
 await page.check('#voice-consent');
 await page.click('#voice-generate');
 await expect(page.locator('#voice-batch')).toBeEnabled();
 await page.click('#voice-batch');
 await expect.poll(()=>page.evaluate(()=>window.results)).toEqual([['Only',1000,16000],['One',1000,16000],['Two',1000,16000]]);
 expect(posts.map(p=>p.text)).toEqual(['Only','One','Two']);
 for(const post of posts){
  expect(post.consent).toBe(true);
  expect(post.referenceText).toBe('I recorded this reference.');
  expect(Buffer.from(post.referenceWav,'base64')).toEqual(speech().buffer);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
 expect(await page.locator('#voice-clone').evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(300);
 await page.locator('#voice-reference-file').setInputFiles(speech(5));
 await expect(page.locator('#voice-consent')).not.toBeChecked();
 await page.click('#voice-reference-clear');
 await expect(page.locator('#voice-reference-text')).toHaveValue('');
 await expect(page.locator('#voice-reference-player')).toBeHidden();
 expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain('I recorded this reference.');
 await page.evaluate(()=>window.controls.dispose());
 await expect(page.locator('#voice-clone')).toHaveCount(0);
});
test('unconfigured local service shows opt-in instructions without starting a download',async({page})=>{
 const posts=await controls(page,false);
 await expect(page.locator('#voice-clone')).toContainText('--accept-noncommercial');
 await expect(page.locator('#voice-reference-file')).toBeHidden();
 expect(posts).toEqual([]);
});
test.describe('microphone reference',()=>{
 test('cancel releases mic immediately and a new reference can be recorded',async({page})=>{
  const posts=await controls(page);
  await page.evaluate(()=>{
   const getMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getUserMedia=async options=>{const s=await getMedia(options);window.track=s.getTracks()[0];return s;};
  });
  await page.click('#voice-reference-record');
  await expect(page.locator('#voice-reference-stop')).toBeEnabled();
  await page.evaluate(()=>window.cancel());
  await expect.poll(()=>page.evaluate(()=>window.track.readyState)).toBe('ended');
  await page.click('#voice-reference-record');
  await expect(page.locator('#voice-reference-stop')).toBeEnabled();
  await page.waitForTimeout(3600);
  await page.click('#voice-reference-stop');
  await expect(page.locator('#voice-reference-player')).toBeVisible();
  expect(await page.evaluate(()=>window.track.readyState)).toBe('ended');
  expect(posts).toEqual([]);
 });
});
