import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createDeck,createSlide} from '../core/deck.js';
import {designSlide} from '../core/design.js';
import {adoptWorkflow,finalizeWorkflow,saveSlideVersion,setLanguageVariant} from '../core/workflow.js';

function fixture(count=3){
 const deck=createDeck('Editable design');deck.slides=Array.from({length:count},(_,index)=>({...createSlide(`Slide ${index+1}`),body:`Evidence ${index+1}`,notes:`Explain ${index+1}`,sections:[{id:'talk',title:'Explain',script:`Evidence ${index+1}`,kind:'talk',duration:30}]}));
 deck.slides[0].design=designSlide(deck.slides[0],'editorial');deck.slides[0].icons=[{id:'book-icon',icon:'tabler-outline/book',x:80,y:70,w:8,h:8,color:'#123456'}];
 let result=adoptWorkflow(deck);for(let index=0;index<count;index++)result=saveSlideVersion(result,index,'Original');result=finalizeWorkflow(result);
 return setLanguageVariant(result,{language:'en',title:result.title,slides:result.slides.map(slide=>({...slide,items:slide.design?.items}))});
}
async function open(page,deck){await page.goto('/');await page.locator('#language').click();await page.locator('#file-input').setInputFiles({name:'editable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});await expect(page.locator('#slide-list li')).toHaveCount(deck.slides.length);
 await expect(page.locator('#add-slide')).toBeHidden();
 await expect(page.locator('#present')).toBeVisible();
 await page.locator('#reopen-design').click();
}
async function exported(page){const event=page.waitForEvent('download');await page.locator('#export-json').click();return JSON.parse(await readFile(await(await event).path(),'utf8'));}
function aligned(deck){expect(deck.workflow.outline.map(slide=>slide.id)).toEqual(deck.slides.map(slide=>slide.id));expect(deck.workflow.input.targetLength).toBe(deck.slides.length);expect(deck.workflow.reports.map(report=>report.slideId)).toEqual(deck.slides.map(slide=>slide.id));expect(deck.workflow.stage).toBe('design');expect(deck.workflow.variants).toEqual([]);}

test('workflow editor add duplicate reorder delete undo export and reload preserve aligned design artifacts',async({page})=>{
 const initial=fixture();await open(page,initial);await page.locator('#duplicate-slide').click();let deck=await exported(page);aligned(deck);
 const duplicate=deck.slides[1];expect({...duplicate,id:initial.slides[0].id}).toEqual(initial.slides[0]);expect(deck.workflow.versions[duplicate.id]).toBeUndefined();
 await page.locator('#move-down').click();deck=await exported(page);aligned(deck);expect(deck.slides[2].id).toBe(duplicate.id);expect(await page.locator('#slide-list button[aria-current=true]').innerText()).toContain('03');
 await page.locator('#add-slide').click();deck=await exported(page);aligned(deck);expect(deck.slides).toHaveLength(5);expect(deck.workflow.outline[3].title).toBe(deck.slides[3].title);
 await page.locator('#slide-list button').first().click();await page.locator('#remove-slide').click();await page.locator('#confirm-dialog [value=confirm]').click();deck=await exported(page);aligned(deck);expect(deck.workflow.versions[initial.slides[0].id]).toBeUndefined();
 await page.locator('#undo').click();let restored=await exported(page);aligned(restored);expect(restored.workflow.versions[initial.slides[0].id]).toHaveLength(1);await page.locator('#redo').click();expect((await exported(page)).slides).toEqual(deck.slides);
 await page.reload();await page.locator('#deck-list button').first().click();restored=await exported(page);aligned(restored);expect(restored.slides).toEqual(deck.slides);expect(restored.workflow.versions).toEqual(deck.workflow.versions);
 await expect(page.locator('#connection')).toContainText('connected');const download=page.waitForEvent('download');await page.locator('#export-pptx').click();expect((await readFile(await(await download).path())).subarray(0,2).toString()).toBe('PK');
});

test('workflow text and layout edits clear stale editions and keep rich content synchronized immediately on export',async({page})=>{
 const initial=fixture();await open(page,initial);await page.locator('#slide-title').fill('Revised title');await page.locator('#slide-body').fill('Decision: Keep 42 observations.\nAction: Review the evidence.');await page.locator('#author-notes summary').click();await page.locator('#slide-notes').fill('Revised speaker notes');
 let deck=await exported(page);aligned(deck);expect(deck.workflow.outline[0].title).toBe('Revised title');expect(deck.workflow.outline[0].intent).toBe('Revised speaker notes');expect(deck.workflow.outline[0].keyPoints.join(' ')).toContain('42 observations');expect(deck.slides[0].design.items.map(item=>item.label+' '+item.detail).join(' ')).toContain('42 observations');expect(deck.slides[0].icons).toEqual(initial.slides[0].icons);expect(deck.slides[0].sections).toEqual(initial.slides[0].sections);
 await page.locator('#layout').selectOption('split');deck=await exported(page);expect(deck.workflow.outline[0].layout).toBe('comparison');expect(deck.slides[0].design.composition).toBe('comparison');
 await page.locator('#workflow-resume').click();await page.getByRole('button',{name:'4 Review & deliver',exact:true}).click();await expect(page.locator('#workflow-finalize')).toBeEnabled();
});

test('workflow 30-slide cap visibly rejects additions without changing reopened state history or translations',async({page})=>{
 const initial=fixture(30);await open(page,initial);const before=await exported(page);
 for(const id of ['add-slide','duplicate-slide']){await page.locator('#'+id).click();await expect(page.locator('#toast')).toContainText('30');await expect(page.locator('#slide-list li')).toHaveCount(30);expect(await exported(page)).toEqual(before);await expect(page.locator('#undo')).toBeDisabled();}
 await page.reload();await page.locator('#deck-list button').first().click();expect(await exported(page)).toEqual(before);
});
