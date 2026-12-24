import {test,expect} from '@playwright/test';
import {createDeck} from '../core/deck.js';
test('an imported area is editable in studio and remains visible after returning to the canvas',async({page})=>{
 const data=createDeck('Community');
 Object.assign(data.slides[0],{title:'Visitors',body:'42',
  image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
  regions:['Visitors','42'].map((text,i)=>({role:i?'cell':'title',text,original:text,
   x:80,y:80+i*110,w:520,h:95,size:42,font:'Arial',color:'#121212',bold:true,align:'left'}))});
 await page.goto('/');
 await page.locator('#file-input').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await page.locator('#workflow-resume').click();
 await expect(page.locator('#design-title')).toHaveCount(0);
 await page.locator('#workflow-preview [data-region="1"]').click();
 await page.locator('#studio-region-input').fill('71');
 await expect(page.locator('#workflow-preview')).toContainText('71');
 await page.locator('#design-open-canvas').click();
 await expect(page.locator('#preview')).toContainText('71');
 await page.locator('#workflow-resume').click();
 await page.locator('#reflow-import').click();
 await expect(page.locator('#design-body')).toHaveValue('71');
 await expect(page.locator('#slide-version-select')).toContainText('Before reflow');
});
