import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

async function outline(page){
 await page.goto('/');
 await page.locator('#workflow-start').click();
 await page.fill('#brief-text','城市閱讀地圖。讓圖書館走進社區。週末閱讀活動吸引更多家庭。新增三個流動書站。讀者回訪率提升 24%。下季開放線上預約。');
 await page.fill('#brief-length','4');
 await page.click('#outline-create');
 await expect(page.locator('.outline-card')).toHaveCount(4);
}
async function json(page){
 const file=page.waitForEvent('download');
 await page.click('#export-json');
 return JSON.parse(await readFile(await (await file).path(),'utf8'));
}
test('outline edits survive immediate reload, proposal switching and a round trip from the design studio',async({page})=>{
 await outline(page);
 await page.fill('#outline-title','社區共讀');
 await page.locator('.outline-card').first().locator('input[type=text],input:not([type])').first().fill('圖書館提案');
 await page.reload();const card=page.locator('#deck-list button').first();
 await expect(card).toContainText('社區共讀');
 await expect(card).toContainText('4 張');
 await card.click();
 await expect(page.locator('#outline-title')).toHaveValue('社區共讀');
 await page.locator('.proposal').nth(1).click();await page.locator('.proposal').first().click();
 await expect(page.locator('.outline-card').first()).toContainText('圖書館提案');
 await page.click('#outline-approve');
 await page.locator('.workflow-steps button').nth(1).click();
 await expect(page.locator('.proposal')).toHaveCount(0);
 await page.fill('#outline-title','圖書館第二版');
 await page.click('#outline-approve');await page.click('#design-open-canvas');
 const saved=await json(page);
 expect(saved.title).toBe('圖書館第二版');expect(saved.slides[0].title).toBe('圖書館提案');
 expect(saved.workflow.versions[saved.slides[0].id]).toHaveLength(1);
});
test('studio renders the draft as you type and protects the latest page across navigation and reload',async({page})=>{
 await outline(page);await page.click('#outline-approve');await page.click('[data-design-slide="1"]');
 await page.fill('#design-title','現場驗證');
 await expect(page.locator('#workflow-preview')).toContainText('現場驗證');
 await page.fill('#design-body','觀察：四個書站\n成效：服務人數增加');
 await expect(page.locator('#workflow-preview')).toContainText('四個書站');
 await page.click('[data-design-slide="2"]');
 await page.fill('#design-title','重整前的最後修改');
 await page.reload();await page.locator('#deck-list button').first().click();
 const saved=await json(page);
 expect(saved.slides[1].title).toBe('現場驗證');expect(saved.slides[1].design.items[0].detail).toBe('四個書站');
 expect(saved.slides[2].title).toBe('重整前的最後修改');
});

test('the outline follows one selected page through insertion, edits, reorder and removal on a phone',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await outline(page);
 const visible=page.locator('.outline-card:visible');
 await expect(visible).toHaveCount(1,{timeout:1800});
 await page.click('[data-outline-page="1"]');
 await page.click('#outline-add');
 await expect(page.locator('[data-outline-page]')).toHaveCount(5);
 await visible.locator('.plan-title').fill('社區走讀');
 await expect(page.locator('[data-outline-page="2"]')).toContainText('社區走讀');
 await visible.locator('[data-move="1"]').click();
 await expect(page.locator('[data-outline-page="3"]')).toHaveAttribute('aria-current','page');
 await expect(visible.locator('.plan-title')).toHaveValue('社區走讀');
 await page.click('[data-outline-page="4"]');await visible.locator('.danger').click();
 await expect(page.locator('[data-outline-page]')).toHaveCount(4);
 await expect(visible.locator('.plan-title')).toHaveValue('社區走讀');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBeLessThan(2450);
 await page.click('#outline-approve');
 await expect(page.locator('#design-title')).toHaveValue('社區走讀');
});

test('a page can use an original source image and compare real content in layout previews',async({page})=>{
 await page.goto('/');await page.click('#workflow-start');
 await page.fill('#brief-text','展演季。讀者參與。社區策展。合作活動。');
 await page.fill('#brief-length','4');
 await page.setInputFiles('#source-upload',{name:'reader.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=','base64')});
 await expect(page.locator('#source-list')).toContainText('reader.png');
 await page.click('#outline-create');await page.click('[data-outline-page="1"]');
 const card=page.locator('.outline-card:visible');
 await card.locator('.plan-title').fill('閱讀現場');
 await expect(card.locator('[data-layout]').first()).toContainText('閱讀現場',{timeout:2200});
 await card.locator('.plan-image').selectOption({label:'reader.png'});
 await expect(card.locator('[data-layout=image] image[href^="data:image/png"]')).toHaveCount(1);
 await page.click('#outline-approve');
 await expect(page.locator('#workflow-preview image[href^="data:image/png"]')).toHaveCount(1);
 await page.click('#design-open-canvas');const deck=await json(page);
 expect(deck.slides[1].design.image).toBe(deck.workflow.input.sources[0].image);
});

test('compare twelve real themes, cancel safely, apply to all pages and preview without rehearsal',async({page})=>{
 await outline(page);await page.click('#outline-approve');await page.click('[data-design-slide="1"]');
 await page.fill('#design-title','試閱的實際標題');
 await expect(page.locator('#studio-theme')).toBeVisible({timeout:1600});
 await page.click('#studio-theme');
 const choice=page.locator('[data-studio-theme="swiss"]');
 await expect(page.locator('[data-studio-theme]')).toHaveCount(12);
 await expect(choice).toContainText('試閱的實際標題');
 await choice.click();await page.keyboard.press('Escape');
 await expect(page.locator('#studio-theme')).not.toContainText('瑞士網格');
 await page.click('#studio-theme');await choice.click();await page.click('#style-apply');
 await expect(page.locator('#studio-theme')).toContainText('瑞士網格');
 await expect(page.locator('.design-rail svg')).toHaveCount(4);
 await page.click('#design-preview');await expect(page.locator('#design-proof')).toContainText('試閱的實際標題');
 await page.keyboard.press('Escape');await page.click('#design-open-canvas');
 const deck=await json(page);expect(deck.theme).toBe('swiss');expect(deck.workflow.stage).toBe('design');
 expect(deck.slides[1].title).toBe('試閱的實際標題');expect(deck.workflow.versions[deck.slides[1].id]).toHaveLength(1);
 await page.reload();await page.locator('#deck-list button').first().click();await expect(page.locator('#theme')).toHaveValue('swiss');
});

test('local redesign shortcuts use real icons, honor the layout and keep condensed source in notes',async({page})=>{
 await outline(page);await page.click('#outline-approve');await page.click('[data-design-slide="1"]');
 await page.fill('#design-body','閱讀活動，擴大服務範圍\n社區團隊，負責志工招募');
 await page.getByText('使用圖示',{exact:true}).click();
 await page.click('#slide-redesign');
 await expect(page.locator('#workflow-preview [data-icon]')).toHaveCount(2,{timeout:2000});
 await expect(page.locator('#redesign-layout')).toHaveValue('icon-grid');
 await page.getByText('改成流程圖',{exact:true}).click();
 await page.getByText('精簡視覺密度',{exact:true}).click();
 await page.click('#slide-redesign');
 await expect(page.locator('#redesign-layout')).toHaveValue('process');
 await expect(page.locator('#design-body')).toHaveValue('閱讀活動\n社區團隊');
 await page.click('#design-open-canvas');const deck=await json(page);
 expect(deck.slides[1].notes).toContain('擴大服務範圍');expect(deck.slides[1].notes).toContain('負責志工招募');
 expect(deck.slides[1].design.items[0].icon).toBe('tabler-outline/book');
});

test('recover an unfinished brief and pending sources, never a credential, then clear on creation',async({page})=>{
 await page.goto('/');await page.click('#workflow-start');
 await page.fill('#brief-text','閱讀空間調查。社區訪談。改善動線。');await page.fill('#brief-length','3');
 await page.fill('#source-text','現場已訪談五位讀者。');await page.click('#source-add');
 await page.fill('#source-name','尚未加入的素材');await page.fill('#source-text','可在重整後補完');
 const ai=page.locator('.ai-stage').first();await ai.locator('summary').click();await ai.locator('input[type=password]').fill('NEVER-STASH');
 await page.click('#language');await expect(page.locator('#brief-text')).toHaveValue(/社區訪談/,{timeout:1700});
 await page.fill('#brief-audience','社區圖書館');await page.reload();
 await page.click('#workflow-start');
 await expect(page.locator('#brief-audience')).toHaveValue('社區圖書館');
 await expect(page.locator('#source-list .source-row')).toHaveCount(1);
 await expect(page.locator('#source-text')).toHaveValue('可在重整後補完');
 await expect(page.locator('.ai-stage input[type=password]')).toHaveValue('');
 await page.click('#source-add');
 await page.click('#outline-create');await expect(page.locator('#outline-title')).toBeVisible();
 await page.locator('.workflow-heading button').click();await page.reload();await page.click('#workflow-start');
 await expect(page.locator('#brief-text')).toHaveValue('');await expect(page.locator('.source-row')).toHaveCount(0);
 await page.fill('#brief-text','清除測試');await page.click('#brief-discard');await expect(page.locator('#brief-text')).toHaveValue('');
});

test('module editing updates complete text and survives another autosave before a canvas handoff',async({page})=>{
 await outline(page);await page.click('#outline-approve');await page.click('[data-design-slide="1"]');
 await page.fill('#design-body','讀者：18 人\n回訪：24%');
 const detail=page.locator('.design-items textarea').first();
 await detail.fill('');
 await detail.pressSequentially('32 人');
 await expect(page.locator('#design-body')).toHaveValue('讀者：32 人\n回訪：24%',{timeout:2500});
 await page.fill('#design-title','現場回饋');
 await page.click('#design-open-canvas');
 const deck=await json(page);
 expect(deck.slides[1].body).toBe('讀者：32 人\n回訪：24%');
 expect(deck.workflow.outline[1].keyPoints).toEqual(['讀者：32 人','回訪：24%']);
});

test('the first action waits until the library can receive it even when templates arrive late',async({page})=>{
 let release;
 const blocked=new Promise(resolve=>{release=resolve;});
 await page.route('**/templates/themes.json',async route=>{await blocked;await route.continue();});
 const started=page.waitForRequest('**/templates/themes.json');
 await page.goto('/',{waitUntil:'domcontentloaded'});await started;
 const create=page.locator('#new-deck');
 try{
  expect(await create.isDisabled()).toBe(true);
  expect(await page.locator('#language').isDisabled()).toBe(true);
 }finally{release();}
 await create.click();await expect(page.locator('#slide-title')).toBeVisible();
 await expect(page.locator('#language')).toBeEnabled();
});

test('the studio icon inspector inserts, edits and pastes on the selected slide without opening the canvas',async({page})=>{
 await page.setViewportSize({width:390,height:844});await outline(page);
 await page.click('#outline-approve');await page.click('[data-design-slide="1"]');
 const insert=page.locator('#workflow #icon-open');
 await expect(insert).toBeVisible({timeout:1600});
 await insert.click();await page.fill('#icon-search','book');
 await page.locator('#icon-grid button[data-icon*="/book"]').first().click();
 await expect(page.locator('#workflow-preview [data-icon-layer]')).toHaveCount(1);
 await page.fill('#icon-x','22');await page.locator('#icon-x').blur();
 await page.click('#icon-copy');
 await page.click('[data-design-slide="2"]');await page.click('#icon-paste');
 await expect(page.locator('#workflow-preview [data-icon-layer]')).toHaveCount(1);
 await expect(page.locator('#icon-x')).toHaveValue('22');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 await page.click('#design-open-canvas');await expect(page.locator('#editor #icon-open')).toBeVisible();
 const deck=await json(page);
 expect(deck.slides[0].icons||[]).toHaveLength(0);
 expect(deck.slides[1].icons[0].icon).toBe(deck.slides[2].icons[0].icon);
 expect(deck.slides[1].icons[0].id).not.toBe(deck.slides[2].icons[0].id);
});

test('dragging moves only the picked icon and clamps it to the page in both editors',async({page})=>{
 await outline(page);await page.click('#outline-approve');
 await page.click('#icon-open');await page.fill('#icon-search','book');
 await page.locator('#icon-grid button[data-icon*="/book"]').first().click();
 const drag=async host=>{
  const frame=page.locator(host);
  await frame.scrollIntoViewIfNeeded();
  const icon=frame.locator('[data-icon-layer]');
  const box=await icon.boundingBox(),bounds=await frame.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
  await page.mouse.move(bounds.x+1,bounds.y+1,{steps:4});await page.mouse.up();
  await expect(page.locator('#icon-x')).toHaveValue('0',{timeout:2000});
  await expect(page.locator('#icon-y')).toHaveValue('0');
 };
 await drag('#workflow-preview');
 await page.click('#design-open-canvas');await page.fill('#icon-x','50');await page.locator('#icon-x').blur();
 await drag('#preview');
 const deck=await json(page);expect(deck.slides[0].icons[0]).toMatchObject({x:0,y:0});
 expect(deck.slides[1].icons||[]).toHaveLength(0);
});

test('outline navigation keeps the unsent instruction, page edits and only the active layout previews',async({page})=>{
 await outline(page);
 const stage=page.locator('.ai-stage').first();
 await stage.locator('summary').click();
 const prompt=stage.locator('textarea');
 await prompt.fill('Keep the evidence on page two.');
 await page.click('[data-outline-page="1"]');
 const visible=page.locator('.outline-card:visible');
 await visible.locator('.plan-title').fill('移動書站');
 await page.click('[data-outline-page="3"]');
 await expect(prompt).toHaveValue('Keep the evidence on page two.');
 await expect(prompt).toBeVisible();
 await expect(page.locator('.outline-card[hidden] [data-layout]')).toHaveCount(0);
 await page.click('[data-outline-page="1"]');
 await expect(visible.locator('.plan-title')).toHaveValue('移動書站');
 await expect(visible.locator('[data-layout]').first()).toContainText('移動書站');
 await page.click('#outline-approve');
 await expect(page.locator('#design-title')).toHaveValue('移動書站');
});

test('one tab can finish its outline without erasing another tab’s material or clearing older drafts',async({page,context})=>{
 const other=await context.newPage();
 for(const tab of [page,other]){
  await tab.goto('/');
  await tab.click('#workflow-start');
 }
 await page.fill('#brief-text','A field guide');
 await page.fill('#source-text','Rare plant observations');
 await page.click('#source-add');
 await page.locator('.workflow-heading button').click();
 await other.fill('#brief-text','Independent field notes. Next steps.');
 await other.click('#outline-create');
 await expect(other.locator('#outline-title')).toBeVisible();
 await page.reload();
 await page.click('#workflow-start');
 await expect(page.locator('#brief-text')).toHaveValue('A field guide');
 await expect(page.locator('.source-row')).toHaveCount(1);
 await other.reload();await other.click('#workflow-start');
 await expect(other.locator('#brief-text')).toHaveValue('');
 await other.selectOption('#brief-resume',{label:'A field guide'});
 await expect(other.locator('#brief-text')).toHaveValue('A field guide');
 await other.fill('#brief-text','A second field guide');
 await other.locator('.workflow-heading button').click();
 await page.fill('#brief-text','Original guide updated');
 await page.locator('.workflow-heading button').click();
 for(const [tab,title] of [[other,'A second field guide'],[page,'Original guide updated']]){
  await tab.reload();await tab.click('#workflow-start');
  await expect(tab.locator('#brief-text')).toHaveValue(title);
  await expect(tab.locator('.source-row')).toHaveCount(1);
 }
 await other.click('#brief-discard');
 await page.reload();await page.click('#workflow-start');
 await expect(page.locator('#brief-text')).toHaveValue('Original guide updated');
 await other.close();
});

test('long imported page keeps its final lines through outline autosave and reload',async({page})=>{
 await page.goto('/');
 await page.click('#new-deck');
 await page.fill('#slide-title','Field notes');
 const body=Array.from({length:91},(_,i)=>'Item '+(i+1)).join('\n');
 await page.fill('#slide-body',body);
 await page.click('#workflow-resume');
 await page.locator('.workflow-steps button').nth(1).click();
 const points=page.locator('.outline-card:visible > label textarea').first();
 await expect(points).toHaveValue(body);
 const revised=body.replace('Item 1','Updated');
 await points.fill(revised);
 await page.reload();
 await page.locator('#deck-list button').first().click();
 await expect(page.locator('#slide-body')).toHaveValue(revised);
});

test('icon search clears stale choices and ranks exact names before matching tags',async({page})=>{
 await outline(page);
 await page.click('#outline-approve');
 await page.click('#icon-open');
 const first=page.locator('#icon-grid button').first();
 await expect(first).toBeVisible();
 for(const [term,name] of [['植物','plant'],['tree','tree'],['book','book']]){
  const count=await page.locator('#icon-search').evaluate((input,value)=>{
   input.value=value;
   input.dispatchEvent(new Event('input',{bubbles:true}));
   return document.querySelectorAll('#icon-grid button').length;
  },term);
  expect(count).toBe(0);
  await expect(first).toHaveAttribute('aria-label',name);
 }
 await first.click();
 await expect(page.locator('#workflow-preview [data-icon]')).toHaveCount(1);
});
