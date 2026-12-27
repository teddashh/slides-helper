import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {quoteDocument,prices} from '../test/office-fixtures.js';

test('on Pages, mixed Word, Excel and chat references are read locally and remain editable through export',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const uploads=[];page.on('request',req=>{if(req.method()!=='GET')uploads.push(req.url());});
 await page.goto('http://127.0.0.1:4174/dist/');
 await page.click('#workflow-start');
 await page.setInputFiles('#source-upload',[
  {name:'印刷.docx',mimeType:'application/octet-stream',buffer:await quoteDocument()},
  {name:'裝訂.xlsx',mimeType:'application/octet-stream',buffer:await prices()},
  {name:'chat.md',mimeType:'text/markdown',buffer:Buffer.from('請款日為週五')}
 ]);
 await expect(page.locator('#source-list strong')).toHaveCount(3);
 await page.locator('#source-list summary').first().click();
 await expect(page.locator('#source-list textarea').first()).toHaveValue(/NT\$3,500/);
 await expect(page.locator('#source-list textarea').nth(1)).toHaveValue(/裝訂\t\t210/);
 expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBe(true);
 await page.fill('#source-text','核准後交付');
 await page.click('#outline-create');await page.click('#outline-approve');await page.click('#design-open-canvas');
 const download=page.waitForEvent('download');await page.click('#export-json');
 const deck=JSON.parse(await readFile(await (await download).path(),'utf8'));
 expect(deck.workflow.input.sources.map(s=>s.title)).toEqual(['印刷.docx','裝訂.xlsx','chat.md','貼上的素材']);
 const slides=deck.slides.map(s=>s.body).join(' ');
 expect(slides).toMatch(/3,500/);expect(slides).toMatch(/210/);
 expect(slides).toMatch(/週五/);expect(slides).toMatch(/核准/);
 expect(uploads).toEqual([]);
});

test('failed source and empty file remain visible while only retries are resubmitted',async({page})=>{
 let attempts=0;
 await page.route('**/api/material?name=price.pdf',route=>route.fulfill(++attempts===1?{status:503,json:{error:'Busy'}}:{json:{text:'NT$13,450'}}));
 await page.goto('/');await page.click('#workflow-start');
 await page.setInputFiles('#source-upload',[
  {name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('會議紀錄')},
  {name:'price.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF')},
  {name:'empty.md',mimeType:'text/plain',buffer:Buffer.from(' ')},
  {name:'notes2.txt',mimeType:'text/plain',buffer:Buffer.from('交期 27 天')}
 ]);
 await expect(page.locator('#source-errors')).toContainText('price.pdf');
 await expect(page.locator('#source-errors')).toContainText('empty.md');
 await expect(page.locator('#source-list strong')).toHaveCount(2);
 await page.click('#source-retry');
 await expect(page.locator('#source-list strong')).toHaveCount(3);
 await expect(page.locator('#source-errors')).not.toContainText('price.pdf');
 await expect(page.locator('#source-errors')).toContainText('empty.md');
 await page.reload();await page.click('#workflow-start');
 await expect(page.locator('#source-list strong')).toHaveCount(3);
 expect(attempts).toBe(2);
});

test('an explicit local digest keeps the complete long reference, short required source and exact price',async({page})=>{
 const notes=['採購討論',...Array(1600).fill('討論印刷打樣的顏色。'),'報價合計 NT$135,600。','確認交期。'].join('\n');
 await page.goto('/');await page.click('#workflow-start');
 await page.fill('#brief-text','採購決策');
 await page.setInputFiles('#source-upload',[
  {name:'chat.txt',mimeType:'text/plain',buffer:Buffer.from(notes)},
  {name:'deadline.md',mimeType:'text/plain',buffer:Buffer.from('星期三以前簽約。')}
 ]);
 await expect(page.locator('#source-list strong')).toHaveCount(2);
 await page.click('#outline-excerpts',{timeout:3000});
 await page.click('#outline-approve');await page.click('#design-open-canvas');
 const download=page.waitForEvent('download');await page.click('#export-json');
 const deck=JSON.parse(await readFile(await (await download).path(),'utf8'));
 expect(deck.workflow.input.sources[0]).toMatchObject({priority:'reference',text:notes});
 expect(deck.workflow.input.sources[1]).toMatchObject({priority:'must',text:'星期三以前簽約。'});
 expect(deck.slides.map(s=>s.body).join(' ')).toMatch(/135,600/);
 expect(deck.slides.map(s=>s.body).join(' ')).toMatch(/星期三/);
});

test('a hidden note from Word cannot enter the Pages preview, source archive or exported slides',async({page})=>{
 const note='<w:p><w:r><w:t>核准報價 42</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>INTERNAL-ONLY</w:t></w:r></w:p>';
 await page.goto('http://127.0.0.1:4174/dist/');await page.click('#workflow-start');
 await page.setInputFiles('#source-upload',{name:'quote.docx',mimeType:'application/octet-stream',buffer:await quoteDocument(note)});
 await expect(page.locator('#source-list textarea')).toHaveValue('核准報價 42');
 await page.click('#outline-create');await page.click('#outline-approve');await page.click('#design-open-canvas');
 const download=page.waitForEvent('download');await page.click('#export-json');
 const project=await readFile(await (await download).path(),'utf8');
 expect(project).toContain('核准報價 42');
 expect(project).not.toContain('INTERNAL-ONLY');
});
