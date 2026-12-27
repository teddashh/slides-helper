import {test,expect} from '@playwright/test';
import {startFixture} from './server.mjs';
import {requireFixture} from './require-fixture.js';

test.use({baseURL:async({playwright:_playwright},use)=>{
 const server=await startFixture(0,{compatible:true});
 try{await use('http://127.0.0.1:'+server.address().port);}
 finally{await new Promise(resolve=>server.close(resolve));}
}});
test.beforeEach(requireFixture);
async function settings(page){
 await page.goto('/');await page.locator('#ai-settings').click();
 return page.locator('#ai-settings-dialog');
}
test('switch keys, check one at a time, remove and reload without writing secrets',async({page,request})=>{
 await page.setViewportSize({width:375,height:810});
 const calls=[];page.on('request',r=>{if(r.method()==='POST')calls.push(r);});
 const dialog=await settings(page);
 const key=dialog.locator('#ai-key'),model=dialog.locator('#ai-model');
 for(const id of ['openai','gemini','xai','anthropic','compatible','openrouter']){
  await dialog.locator('#provider-'+id).click();
  await expect(key).toHaveValue('');
  if(id==='anthropic')await expect(dialog).toContainText('ANTHROPIC_API_KEY');
  if(id==='compatible')await model.fill('studio/text');
  if(id==='openrouter')await model.fill('openai/gpt-5.4-mini');
  const count=calls.length;
  await key.fill('test-direct-'+id);
  expect(calls).toHaveLength(count);
  await dialog.locator('#ai-check').click();
  await expect(dialog.locator('#ai-check-result')).toContainText('成功');
  expect(calls).toHaveLength(count+1);
  const last=calls.at(-1);
  expect(new URL(last.url()).pathname).toBe('/api/generation/check');
  expect(Object.keys(last.postDataJSON()).sort()).toEqual(['apiKey','model','provider']);
  expect(last.postDataJSON().apiKey).toBe('test-direct-'+id);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 }
 expect((await(await request.get('/api/generation/status')).json()).used).toBe(0);
 await dialog.locator('#provider-gemini').click();await expect(key).toHaveValue('test-direct-gemini');
 await dialog.locator('#ai-clear').click();await expect(key).toHaveValue('');
 await dialog.locator('#provider-openai').click();await expect(key).toHaveValue('test-direct-openai');
 await dialog.locator('#ai-done').click();await expect(dialog).toBeHidden();
 expect(await page.evaluate(()=>[...document.querySelectorAll('input[type=password]')].every(el=>!el.value))).toBe(true);
 await page.locator('#ai-create').click();await expect(page.locator('#generation-dialog .ai-provider')).toHaveValue('openai');
 await page.fill('#generation-prompt','Make a new deck');
 await page.click('#generation-submit');
 await expect(page.locator('#deck-title')).toHaveValue('Generated example');
 expect(calls.at(-1).postDataJSON().apiKey).toBe('test-direct-openai');
 const download=page.waitForEvent('download');await page.click('#export-json');
 const buffer=await (await import('node:fs/promises')).readFile(await(await download).path(),'utf8');
 expect(buffer).not.toContain('test-direct');
 expect(await page.evaluate(()=>JSON.stringify([{...localStorage},{...sessionStorage}]))).not.toContain('test-direct');
 await page.reload();await page.click('#ai-settings');
 await dialog.locator('#provider-openai').click();await expect(key).toHaveValue('');
});
test('active model follows the author through a five-request outline and design without billing prompts',async({page,request})=>{
 const dialog=await settings(page);await dialog.locator('#provider-anthropic').click();
 await dialog.locator('#ai-key').fill('test-direct-anthropic');await dialog.locator('#ai-done').click();
 await page.click('#workflow-start');await page.fill('#brief-text','Library planning. Compare current service. Agree the next action.');await page.fill('#brief-length','3');
 for(const stage of ['outline','design']){
  const box=page.locator('.ai-stage').filter({has:page.locator('#stage-status-'+stage)});
  await box.locator('summary').click();await expect(box.locator('.ai-provider')).toHaveValue('anthropic');
  await expect(box).not.toContainText('免費 AI');
  await box.locator('button.primary').click();
  await expect(page.locator(stage==='outline'?'#outline-approve':'#workflow-preview')).toBeVisible();
 }
 const calls=await(await request.get('/__fixture__/calls')).json();
 expect(calls).toHaveLength(6);expect(calls.every(c=>c.provider==='anthropic')).toBe(true);
 await page.click('#ai-settings');await dialog.locator('#ai-clear-all').click();await dialog.locator('#ai-done').click();
 await expect(page.locator('.ai-stage .ai-provider').first()).toHaveValue('openrouter');
});
test('failed check is private, editing invalidates the result, switching keys never reuses another secret',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const dialog=await settings(page);await dialog.locator('#provider-xai').click();
 await dialog.locator('#ai-key').fill('test-invalid-xai');await dialog.locator('#ai-check').click();
 await expect(dialog.locator('#ai-check-result')).toContainText('拒絕');await expect(dialog).not.toContainText('test-invalid');
 await dialog.locator('#ai-key').fill('test-direct-xai');await expect(dialog.locator('#ai-check-result')).toBeEmpty();
 await dialog.locator('#ai-done').click();await page.click('#language');await page.click('#ai-create');
 const edit=page.locator('#generation-dialog');await expect(edit.locator('.ai-provider')).toHaveValue('xai');
 await edit.locator('.ai-provider').selectOption('openai');
 await page.fill('#generation-prompt','A topic');await page.click('#generation-submit');
 await expect(page.locator('#generation-status')).toContainText('key');
 await edit.locator('.ai-configure').click();await expect(dialog).toBeVisible();await expect(dialog.locator('#ai-key')).toHaveValue('');
 await dialog.locator('#ai-key').fill('test-direct-openai');await dialog.locator('#ai-done').click();
 await page.click('#generation-submit');await expect(page.locator('#deck-title')).toHaveValue('Generated example');
});
