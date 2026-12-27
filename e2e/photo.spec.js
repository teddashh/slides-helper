import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createDeck} from '../core/deck.js';

const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
async function fixture(page,type='png'){
 const src=await page.evaluate(type=>{
  const canvas=document.createElement('canvas');
  canvas.width=240;canvas.height=120;
  canvas.getContext('2d').fillRect(0,0,60,120);
  return canvas.toDataURL('image/'+type);
 },type);
 await page.locator('#photo-input').setInputFiles({name:'picture.'+type,mimeType:'image/'+type,buffer:Buffer.from(src.split(',')[1],'base64')});
 await expect(page.locator('#photo-preview [data-asset=photo]')).toHaveAttribute('href',src);
 return src;
}

test('drag, resize and replace an independent photo without losing the editable text or original bytes',async({page})=>{
 await page.goto('/');
 await expect(page.locator('#new-deck')).toBeEnabled();
 const deck=createDeck('Autumn');
 await page.locator('#file-input').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
 const open=page.locator('#photo-open'),preview=page.locator('#photo-preview');
 await open.click({timeout:3000});
 const png=await fixture(page);
 await expect(page.locator('#photo-save')).toBeInViewport();
 const layer=preview.locator('[data-asset=photo]');
 const start=Number(await layer.getAttribute('x'));
 await preview.press('ArrowLeft');
 await expect(layer).toHaveAttribute('x',String(start-1));
 const box=await layer.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();await page.mouse.move(box.x-90,box.y+20);await page.mouse.up();
 expect(Number(await layer.getAttribute('x'))).toBeLessThan(start-100);
 const width=Number(await layer.getAttribute('width'));
 await page.locator('#photo-scale').press('ArrowRight');
 expect(Number(await layer.getAttribute('width'))).toBeGreaterThan(width);
 await page.locator('#photo-save').click();
 const image=page.locator('#preview [data-asset=photo]');
 await expect(image).toHaveAttribute('href',png);
 await open.click();
 await fixture(page,'jpeg');
 await page.keyboard.press('Escape');
 await expect(image).toHaveAttribute('href',png);
 await open.click();
 await page.locator('#photo-input').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('broken')});
 await expect(page.locator('#photo-error')).not.toBeEmpty();
 await expect(layer).toHaveAttribute('href',png);
 const jpeg=await fixture(page,'jpeg');
 await page.locator('#photo-save').click();
 await expect(image).toHaveAttribute('href',jpeg);
 const output=page.waitForEvent('download');await page.locator('#export-json').click();
 const [slide]=JSON.parse(await readFile(await(await output).path(),'utf8')).slides;
 expect(slide.title).toBe('Autumn');expect(slide.photo.image).toBe(jpeg);
 expect(slide.photo.x).toBeGreaterThanOrEqual(0);
 expect(slide.photo.y+slide.photo.h).toBeLessThanOrEqual(720);
 await open.click();await page.locator('#photo-remove').click();
 await expect(image).toHaveCount(0);
 await expect(page.locator('#slide-title')).toHaveValue('Autumn');
});

test('insert a photo from the design workflow in a phone viewport on Pages',async({page})=>{
 await page.setViewportSize({width:375,height:740});
 await page.goto(demo);
 await page.locator('#workflow-start').click();
 await page.locator('#brief-text').fill('Community garden. Volunteers. Spring harvest.');
 await page.locator('#brief-length').fill('2');
 await page.locator('#outline-create').click();
 await page.locator('#outline-approve').click();
 await page.locator('#studio-photo').click({timeout:3000});
 const png=await fixture(page);
 await expect(page.locator('#photo-save')).toBeInViewport();
 const dialog=page.locator('#photo-dialog');
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await page.locator('#photo-save').click();
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('[data-asset=photo]').first()).toHaveAttribute('href',png);
});
