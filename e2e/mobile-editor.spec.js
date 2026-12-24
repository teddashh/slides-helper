import {test,expect} from '@playwright/test';

const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
test.use({isMobile:true,hasTouch:true});

async function checkWidth(page,width){
 const size=await page.evaluate(()=>({
  viewport:document.documentElement.clientWidth,
  page:document.documentElement.scrollWidth,
  body:document.body.scrollWidth
 }));
 expect(size).toEqual({viewport:width,page:width,body:width});
}

for(const width of [375,390])for(const language of ['zh-Hant','en']){
 test(`${width}px ${language} static editor and export controls fit the phone`,async({page})=>{
  await page.setViewportSize({width,height:812});
  const outside=[];
  await page.route('**/*',route=>{
   const request=route.request();
   if(request.method()==='GET'&&request.url().startsWith(demo)&&!request.url().includes('/api/'))return route.continue();
   outside.push(request.url());
   return route.abort();
  });
  await page.goto(demo);
  if(language==='en')await page.locator('#language').click();
  await page.locator('#templates button').first().click();
  await expect(page.locator('html')).toHaveAttribute('lang',language);
  await expect(page.locator('#export-audience-pptx')).toBeVisible();
  await page.locator('#save-version').click();
  await checkWidth(page,width);
  // A control can spill into the inspector padding before the page starts scrolling.
  const overflow=await page.locator('.inspector').evaluate(panel=>{
   const bounds=panel.getBoundingClientRect(),style=getComputedStyle(panel);
   const left=bounds.left+parseFloat(style.paddingLeft),right=bounds.right-parseFloat(style.paddingRight);
   return [...panel.querySelectorAll('button,select,input')].filter(node=>{
    const rect=node.getBoundingClientRect();
    return rect.width&&(rect.left<left-1||rect.right>right+1||node.scrollWidth>node.clientWidth+1);
   }).map(node=>node.id);
  });
  expect(overflow).toEqual([]);

  await page.locator('#export-audience-pptx').click();
  const dialog=page.locator('#export-options');
  await expect(dialog).toBeVisible();
  await page.locator('#export-range').fill('1,3-5');
  await expect(page.locator('#export-selected')).toBeEnabled();
  for(const speaker of [false,true]){
   await page.locator('#export-include-notes').setChecked(speaker);
   await checkWidth(page,width);
   const bounds=await dialog.evaluate(node=>{
    const box=node.getBoundingClientRect();
    return {left:box.left,right:box.right,overflow:node.scrollWidth-node.clientWidth};
   });
   expect(bounds.left).toBeGreaterThan(0);
   expect(bounds.right).toBeLessThan(width);
   expect(bounds.overflow).toBe(0);
   await expect(page.locator('#export-selected')).toBeInViewport({ratio:1});
  }
  await page.locator('#export-cancel').click();
  await expect(dialog).toBeHidden();
  expect(outside).toEqual([]);
 });
}
