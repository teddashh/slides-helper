import {test,expect} from '@playwright/test';
import {requireFixture} from './require-fixture.js';
test.beforeEach(requireFixture);
import {readFile} from 'node:fs/promises';
import {validateDeck} from '../core/deck.js';

const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a11cAAAAASUVORK5CYII=';
const replacement=Buffer.concat([Buffer.from(pixel.split(',')[1],'base64'),Buffer.from('replacement')]);
function richDeck(){
 const slides=['comparison','table','image'].map((composition,index)=>({
  id:`source-${index}`,layout:'bullets',title:`Source ${index+1}`,body:'Observed 42 readers',notes:'Explain the 42 observations',duration:75,drawings:[],
  icons:[{id:`icon-${index}`,icon:'tabler-outline/book',x:80,y:70,w:8,h:12,color:'#123456'}],
  sections:[{id:`section-${index}`,title:'Evidence',script:'Describe 42 readers',kind:'talk',duration:30}],
  design:{composition,eyebrow:'Field notes',summary:'Observed in the library',caption:'Verified source',items:[{label:'Readers',detail:'42 visits',icon:'tabler-outline/book'}],...(composition==='table'?{columns:['Measure','Count'],rows:[['Readers','42']]}:{}),...(composition==='image'?{image:pixel}:{})},
 }));
 return validateDeck({schemaVersion:1,id:'parity-completion-fixture',title:'Evidence presentation',theme:'botanical',revision:0,slides});
}
async function openEnglish(page){await page.goto('/');await page.locator('#language').click();await expect(page.locator('#connection')).toContainText('connected');}
async function importDeck(page,deck){await openEnglish(page);await page.locator('#file-input').setInputFiles({name:'evidence.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});await expect(page.locator('#deck-title')).toHaveValue(deck.title);}
async function exportDeck(page){await expect(page.locator('#editor')).toBeVisible();const download=page.waitForEvent('download');await page.locator('#export-json').click();return JSON.parse(await readFile(await(await download).path(),'utf8'));}
async function leaveWorkflow(page){await page.getByRole('button',{name:'Back to editor',exact:true}).click();}
async function runStage(page,stage,instructions='Retain the verified source and its design.'){const box=page.locator('.ai-stage').filter({has:page.locator(`#stage-status-${stage}`)});await box.locator('summary').click();await box.locator('input[type=password]').fill('test-parity-free-key');await box.locator('textarea').fill(instructions);const response=page.waitForResponse(r=>r.url().endsWith('/api/generate')&&r.request().method()==='POST');await box.locator('button.primary').click();const result=await response;expect(result.status()).toBe(200);const stream=await result.text();expect(stream).toContain('event: complete');expect(stream).not.toContain('event: error');await expect(page.locator('#workflow input:disabled')).toHaveCount(0);return JSON.parse(result.request().postData());}
function expectTranslated(actual,original,prefix){
 expect(actual.theme).toBe(original.theme);expect(actual.slides).toHaveLength(original.slides.length);
 for(const [index,slide] of actual.slides.entries()){
  const source=original.slides[index];for(const field of ['title','body','notes'])expect(slide[field]).toBe(prefix+source[field]);
  expect(slide.icons).toEqual(source.icons);expect(slide.design.composition).toBe(source.design.composition);expect(slide.design.image).toBe(source.design.image);
  for(const field of ['eyebrow','summary','caption'])expect(slide.design[field]).toBe(prefix+source.design[field]);
  expect(slide.design.items).toEqual(source.design.items.map(item=>({...item,label:prefix+item.label,detail:prefix+item.detail})));
  if(source.design.columns){expect(slide.design.columns).toEqual(source.design.columns.map(value=>prefix+value));expect(slide.design.rows).toEqual(source.design.rows.map(row=>row.map(value=>prefix+value)));}
  expect(slide.sections).toEqual(source.sections.map(section=>({...section,title:prefix+section.title,script:prefix+section.script})));
 }
}

test('NotebookLM pasted notes remain required source material through outline and visible design',async({page})=>{
 await openEnglish(page);await page.locator('#workflow-start').click();await page.locator('#brief-text').fill('Library planning. Agree the next action.');await page.locator('#brief-length').fill('2');
 await page.locator('#notebook-import summary').click();await page.locator('#notebook-name').fill('Library research');await page.locator('#notebook-text').fill('The library served 42 readers. Saturday opens at 09:00.');await page.locator('#notebook-add').click();
 await expect(page.locator('#source-list')).toContainText('NotebookLM · Library research');await page.locator('#outline-create').click();await expect(page.locator('.outline-card')).toHaveCount(2);await page.locator('#outline-approve').click();
 await page.locator('[data-design-slide="1"]').click();await expect(page.locator('#workflow-preview')).toContainText('42 readers');await expect(page.locator('#workflow-preview')).toContainText('09:00');await leaveWorkflow(page);
 const deck=await exportDeck(page);expect(deck.workflow.input.sources[0]).toMatchObject({title:'NotebookLM · Library research',priority:'must',text:'The library served 42 readers. Saturday opens at 09:00.'});expect(deck.workflow.sourceCoverage.every(source=>source.covered)).toBe(true);
});

test('diagram and image component replacements retain other content and restore slide versions',async({page})=>{
 const original=richDeck();await importDeck(page,original);await page.locator('#ai-revise').click();await expect(page.locator('#workflow-preview')).toBeVisible();
 await page.getByRole('button',{name:'Save slide version',exact:true}).click();await page.locator('#component-layout').selectOption('process');await page.locator('#component-replace').click();await leaveWorkflow(page);
 const changed=await exportDeck(page);expect(changed.slides[0]).toEqual({...original.slides[0],design:{...original.slides[0].design,composition:'process'}});expect(changed.slides.slice(1)).toEqual(original.slides.slice(1));
 await page.locator('#workflow-resume').click();await page.locator('#slide-version-select').selectOption({index:0});await page.getByRole('button',{name:'Restore slide version',exact:true}).click();await leaveWorkflow(page);expect((await exportDeck(page)).slides).toEqual(original.slides);
 await page.locator('#workflow-resume').click();await page.locator('[data-design-slide="2"]').click();await page.locator('#component-image').setInputFiles({name:'replacement.png',mimeType:'image/png',buffer:replacement});await expect(page.locator('#workflow-preview image:not([data-icon])')).toHaveAttribute('href','data:image/png;base64,'+replacement.toString('base64'));await leaveWorkflow(page);
 const replaced=await exportDeck(page);expect(replaced.slides.slice(0,2)).toEqual(original.slides.slice(0,2));expect(replaced.slides[2]).toEqual({...original.slides[2],design:{...original.slides[2].design,image:'data:image/png;base64,'+replacement.toString('base64')}});
});

test('manual bilingual editions translate every visible and speaker field while retaining assets',async({page})=>{
 const original=richDeck();await importDeck(page,original);await page.locator('#ai-revise').click();await page.getByRole('button',{name:'Review and prepare delivery',exact:true}).click();
 await expect(page.locator('.ai-stage').filter({has:page.locator('#stage-status-review')})).toContainText('selected page images');
 await expect(page.locator('.ai-stage').filter({has:page.locator('#stage-status-translate')})).toContainText('speaker notes');
 const section=page.locator('.language-variants');await section.locator('select').selectOption('zh');await section.locator('summary').click();
 for(const input of await section.locator('details input,details textarea').all())await input.fill('ZH · '+await input.inputValue());
 await section.getByRole('button',{name:'Save translated edition',exact:true}).click();await page.locator('.language-variants select').selectOption('zh');await page.getByRole('button',{name:'Open language edition',exact:true}).click();
 expectTranslated(await exportDeck(page),original,'ZH · ');
});

test('staged free AI completes five outline calls, revision, design and targeted redesign through the UI',async({page,request})=>{
 test.setTimeout(90000);await request.delete('/__fixture__/calls');await openEnglish(page);await page.locator('#workflow-start').click();await page.locator('#brief-text').fill('Library planning. Compare current service. Agree the next action.');await page.locator('#brief-length').fill('3');
 await page.locator('#source-name').fill('Observed evidence');await page.locator('#source-text').fill('The library served 42 readers.');await page.locator('#source-add').click();
 expect((await runStage(page,'outline')).stage).toBe('outline');await expect(page.locator('.proposal')).toHaveCount(3);
 const calls=await(await request.get('/__fixture__/calls')).json();expect(calls.map(call=>call.kind)).toEqual(['proposal','proposal','critique','critique','synthesis']);expect(calls.every(call=>call.model==='openrouter/free'&&call.maxPrice.prompt===0&&call.maxPrice.completion===0)).toBe(true);
 expect((await runStage(page,'revise-outline')).stage).toBe('revise-outline');await expect(page.locator('#outline-approve')).toBeVisible();expect((await runStage(page,'design')).stage).toBe('design');await expect(page.locator('#workflow-preview')).toBeVisible();await leaveWorkflow(page);
 const designed=await exportDeck(page);await page.locator('#workflow-resume').click();await page.locator('[data-design-slide="1"]').click();expect((await runStage(page,'redesign')).slideIndex).toBe(1);await leaveWorkflow(page);
 const redesigned=await exportDeck(page);expect(redesigned.slides[0]).toEqual(designed.slides[0]);expect(redesigned.slides[2]).toEqual(designed.slides[2]);expect(redesigned.workflow.versions[redesigned.slides[1].id].length).toBeGreaterThan(designed.workflow.versions[designed.slides[1].id].length);expect(redesigned.workflow.sourceCoverage.every(source=>source.covered)).toBe(true);
});

test('rich template AI revision enters the design workflow and AI translation preserves every asset',async({page})=>{
 await openEnglish(page);await page.locator('#templates button').first().click();const template=await exportDeck(page);await page.locator('#ai-revise').click();await expect(page.locator('#workflow-preview')).toBeVisible();await expect(page.locator('#generation-dialog')).not.toBeVisible();await leaveWorkflow(page);const adopted=await exportDeck(page);expect(adopted.slides).toEqual(template.slides);expect(adopted.theme).toBe(template.theme);
 await page.locator('#slide-list button').nth(1).click();await page.locator('#slide-body').fill('Decision: Retain 42 verified observations.\nAction: Schedule the next review.');await expect(page.locator('#preview')).toContainText('42 verified observations');await page.locator('#layout').selectOption('split');const edited=await exportDeck(page);expect(edited.slides[1].design.composition).toBe('comparison');expect(edited.slides[1].notes).toBe(template.slides[1].notes);expect(edited.slides[0]).toEqual(template.slides[0]);expect(edited.theme).toBe(template.theme);
 // A second imported fixture exposes table labels, diagram labels, images and speaker sections together.
 const original=richDeck();await page.locator('#file-input').setInputFiles({name:'translation-source.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});await page.locator('#ai-revise').click();await page.getByRole('button',{name:'Review and prepare delivery',exact:true}).click();await page.locator('.language-variants select').selectOption('zh');
 expect((await runStage(page,'translate')).stage).toBe('translate');await page.locator('.language-variants select').selectOption('zh');await page.getByRole('button',{name:'Open language edition',exact:true}).click();expectTranslated(await exportDeck(page),original,'ZH · ');
});

test('editable photo arrangement and caption survive reopening, preserving source pixels and neighbors',async({page})=>{
 const original=richDeck();await importDeck(page,original);await page.locator('#ai-revise').click();
 await page.locator('[data-design-slide="2"]').click();
 await page.locator('#picture-layout').selectOption('right',{timeout:3000});
 await page.locator('#picture-caption').fill('From our field notes');
 await expect(page.locator('#workflow-preview image:not([data-icon])')).toHaveAttribute('x','426');
 await leaveWorkflow(page);
 const deck=await exportDeck(page);
 expect(deck.slides[2].design).toEqual({...original.slides[2].design,caption:'From our field notes',pictureLayout:'right'});
 expect(deck.slides.slice(0,2)).toEqual(original.slides.slice(0,2));
 await page.locator('#workflow-resume').click();await page.locator('[data-design-slide="2"]').click();
 await expect(page.locator('#picture-layout')).toHaveValue('right');
});
