import {test,expect} from '@playwright/test';

test('home notes and style follow the user into sources without replacing an earlier draft',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.click('#workflow-start');await page.fill('#brief-text','未完的訪談');
 await page.locator('.workflow-heading button').click();
 await page.fill('#quick-text','借閱服務');
 await page.selectOption('#quick-purpose','project_report');
 await page.locator('#quick-points input').first().fill('訪談六人');
 await page.selectOption('#quick-theme','ink');await page.click('#workflow-start');
 await expect(page.locator('#brief-text')).toHaveValue('借閱服務\n## 完成進度\n訪談六人');
 await expect(page.locator('#brief-purpose')).toHaveValue('project_report');
 await expect(page.locator('#outline-create')).toBeInViewport();
 await page.reload();await page.click('#workflow-start');
 await expect(page.locator('#brief-text')).toHaveValue(/訪談六人/);
 await page.click('#outline-create');await page.click('#outline-approve');
 await page.click('#design-open-canvas');
 const download=page.waitForEvent('download');await page.click('#export-json');
 const {readFile}=await import('node:fs/promises');
 const d=JSON.parse(await readFile(await (await download).path(),'utf8'));
 expect(d.theme).toBe('ink');
 expect(d.workflow.input.purpose).toBe('project_report');
 await page.click('#back');
 await expect(page.locator('#quick-text')).toHaveValue('');
 await page.click('#workflow-start');
 await page.selectOption('#brief-resume',{index:1});
 await expect(page.locator('#brief-text')).toHaveValue('未完的訪談');
});

test('pasted source is included in local planning and an infeasible length offers a one-click recovery',async({page})=>{
 await page.goto('/');
 await page.click('#workflow-start');
 await page.fill('#brief-text','暑假活動');
 await page.fill('#brief-length','28');
 await page.fill('#source-text','參加人數共 342 人');
 await page.click('#outline-create');
 await expect(page.locator('#brief-fit')).toBeVisible();
 await expect(page.locator('#source-text')).toHaveValue('參加人數共 342 人');
 await page.click('#brief-fit');
 await expect(page.locator('#outline-title')).toBeVisible();
 await page.click('#outline-approve');await page.click('#design-open-canvas');
 const download=page.waitForEvent('download');await page.click('#export-json');
 const {readFile}=await import('node:fs/promises');
 const deck=JSON.parse(await readFile(await(await download).path(),'utf8'));
 expect(deck.workflow.input.sources).toMatchObject([{text:'參加人數共 342 人',priority:'must'}]);
 expect(deck.slides.some(s=>s.body.includes('342'))).toBe(true);
});
for(const guided of [false,true]){
 test('a failed first deck transaction retains the '+(guided?'material draft':'home notes')+' after reload',async({page})=>{
  await page.goto('/');
  const notes='四月進度\n新增週末服務\n追蹤借閱人次';
  await page.fill('#quick-text',notes);
  if(guided)await page.click('#workflow-start');
  await page.evaluate(()=>{
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(value,key){
    const request=put.call(this,value,key);
    if(String(key).startsWith('deck:')){
     this.transaction.addEventListener('abort',()=>document.body.dataset.interrupted='yes');
     this.transaction.abort();
    }
    return request;
   };
  });
  await page.click(guided?'#outline-create':'#quick-create');
  await expect(page.locator('body')).toHaveAttribute('data-interrupted','yes');
  await page.reload();
  if(guided)await page.click('#workflow-start');
  await expect(page.locator(guided?'#brief-text':'#quick-text')).toHaveValue(notes);
 });
}
