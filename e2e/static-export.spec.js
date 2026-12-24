import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {exportPptx,importPptx} from '../lib/pptx.js';

const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
async function save(page,selector){
 const download=page.waitForEvent('download');
 await page.locator(selector).click();
 return readFile(await(await download).path());
}

test('static project exports editable slides and notes locally, including native icons and artwork',async({page,context})=>{
 const requests=[];
 context.on('request',request=>requests.push([request.method(),request.url()]));
 await page.goto(demo);
 await page.locator('[data-theme="architecture"]').click();
 await page.locator('#slide-title').fill('書櫃 & 新提案');
 await page.locator('#author-notes summary').click();
 await page.locator('#slide-notes').fill('Only for me');
 await expect(page.locator('#export-pptx')).toBeEnabled({timeout:1500});
 expect(requests.some(([,url])=>url.includes('pptxgen'))).toBe(false);
 const source=JSON.parse(await save(page,'#export-json'));
 const bytes=await save(page,'#export-pptx');
 const zip=await JSZip.loadAsync(bytes),server=await JSZip.loadAsync(await exportPptx(source));
 const slides=zip.file(/^ppt\/slides\/slide\d+\.xml$/);
 expect(slides).toHaveLength(6);
 const xml=await Promise.all(slides.map(s=>s.async('string')));
 expect(xml.join('')).toContain('<a:custGeom>');
 expect(xml[0]).toContain('<p:pic>');
 expect((await importPptx(bytes)).slides[0].notes).toBe('Only for me');
 for(const part of slides)expect(await part.async('string')).toBe(await server.file(part.name).async('string'));
 await page.locator('#slide-list button.slide-select').nth(1).click();
 const single=await JSZip.loadAsync(await save(page,'#export-slide-pptx'));
 expect(single.file(/^ppt\/slides\/slide\d+\.xml$/)).toHaveLength(1);
 expect(await single.file('ppt/notesSlides/notesSlide1.xml').async('string')).not.toContain('Only for me');
 expect(requests.filter(([method,url])=>method!=='GET'||(!url.startsWith(demo)&&!url.startsWith('data:'))||url.includes('/api/'))).toEqual([]);
});
