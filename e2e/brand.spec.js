import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
const logo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADgAAAAYCAYAAACvKj4oAAAAYUlEQVR4AezYMQ4AIAhDUfT+d1YcmboW/IkMJgzQ5+SOiDO44i2Y+809LNjdFkEEzRPgiZoDyfEQlBGZNyBoDiTHQ1BGZN6AoDmQHA/BElHDC4IN0crIXwiuXHlqzf9VuwAAAP//b5oS2AAAAAZJREFUAwBXaDcxZ6Vm4wAAAABJRU5ErkJggg==','base64');
async function downloaded(page,selector){
 const download=page.waitForEvent('download');
 await page.locator(selector).click();
 return readFile(await(await download).path());
}
for(const mobile of [false,true]){
 test((mobile?'static mobile':'server')+' brand lock is portable, preserves artwork and keeps text editable',async({page})=>{
  if(mobile)await page.setViewportSize({width:390,height:828});
  await page.goto(mobile?demo:'/');
  await page.locator('#new-deck').click();
  await page.locator('#slide-title').fill('四個據點');
  await page.locator('#brand-open').click({timeout:4000});
  const dialog=page.locator('#brand-dialog');
  await expect(dialog).toBeVisible();
  await page.locator('#brand-name').fill('Paper');
  await page.locator('#brand-font').fill('Noto Sans TC');
  await page.locator('#brand-titlePt').fill('30');
  await page.locator('#brand-accent').fill('#1297AB');
  await page.locator('#brand-logo').setInputFiles({name:'unreadable.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')});
  await expect(dialog.getByRole('status')).toContainText('請檢查圖片');
  await expect(dialog.locator('[data-asset="brand-logo"]')).toHaveCount(0);
  await page.locator('#brand-logo').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:logo});
  await expect(dialog.locator('[data-asset="brand-logo"]')).toHaveCount(1);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  const kit=await downloaded(page,'#brand-export');
  expect(kit.toString()).not.toContain('四個據點');
  await page.locator('#brand-apply').click();
  await expect(page.locator('#theme')).toBeDisabled();
  await page.locator('#slide-title').fill('五個據點');
  await expect(page.locator('#preview text[font-size="40"]')).toContainText('五個據點');
  const backup=JSON.parse((await downloaded(page,'#export-json')).toString());
  expect(backup.brand.logo.split(',')[1]).toBe(logo.toString('base64'));
  await page.reload();
  await page.locator('#deck-list button').first().click();
  await expect(page.locator('#preview [data-asset="brand-logo"]')).toHaveCount(1);
  await page.locator('#brand-open').click();
  await expect(page.locator('#brand-font')).toBeDisabled();
  await page.locator('#brand-unlock').click();
  await page.locator('#brand-remove').click();
  await expect(page.locator('#theme')).toBeEnabled();
  await page.locator('#brand-open').click();
  await page.locator('#brand-import').setInputFiles({name:'kit.json',mimeType:'application/json',buffer:kit});
  await expect(page.locator('#brand-name')).toHaveValue('Paper');
  await page.locator('#brand-apply').click();
  const ppt=await downloaded(page,'#export-pptx');
  const zip=await JSZip.loadAsync(ppt),xml=await zip.file('ppt/slides/slide1.xml').async('string');
  expect(xml).toContain('五個據點');expect(xml).toContain('val="1297AB"');expect(xml).toContain('name="brand-logo"');
  expect(xml).toContain('sz="3000"');
 });
}
