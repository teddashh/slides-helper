import {test,expect} from '@playwright/test';
async function outline(page){
 await page.goto('/');await page.locator('#workflow-start').click();
 await page.locator('#brief-text').fill('閱讀城市。開放社區圖書館。借書。還書。預約。與志工見面。每週工作坊。');
 await page.locator('#brief-length').fill('4');await page.locator('#outline-create').click();
}
test('compare real cover and body studies, change the sample and commit the direction',async({page})=>{
 await outline(page);
 await page.locator('#art-directions').click({timeout:2500});
 const dialog=page.locator('#art-studies');
 await expect(dialog.locator('svg')).toHaveCount(6);
 await dialog.locator('select').selectOption('2');
 await expect(dialog.locator('svg')).toHaveCount(6);
 await dialog.locator('[data-direction=diagram]').click();
 await expect(page.locator('#art-directions')).toHaveAttribute('data-selected','diagram');
 await page.locator('#outline-approve').click();
 await expect(page.locator('#studio-theme')).toContainText(/Bauhaus|包浩斯|包豪斯/i);
});
test('proof the PowerPoint output locally and download the same project without AI credentials',async({page})=>{
 await outline(page);await page.locator('#outline-approve').click();
 await page.locator('.workflow-steps button').last().click();
 await page.locator('#pptx-proof').click({timeout:2500});
 const images=page.locator('#proof-pages img');
 await expect(images).toHaveCount(4,{timeout:20000});
 await expect.poll(()=>images.evaluateAll(nodes=>nodes.every(n=>n.naturalWidth===1280))).toBeTruthy();
 const download=page.waitForEvent('download');
 await page.locator('#agent-project').click();
 expect((await download).suggestedFilename()).toBe('slides-project.zip');
 await expect(page.locator('#workflow-finalize')).toBeVisible();
});
test('selected page proof returns to review without touching delivery approval',async({page,request})=>{
 await request.delete('/__fixture__/calls');
 await outline(page);await page.locator('#outline-approve').click();
 await page.locator('.workflow-steps button').last().click();
 const box=page.locator('.ai-stage').filter({has:page.locator('#stage-status-proof')});
 await box.locator('summary').click({timeout:2500});
 await box.locator('#proof-scope').selectOption('1');
 await box.locator('input[type=password]').fill('test-only-key');
 await box.locator('button.primary').click();
 await expect(page.locator('.workflow-log')).toContainText('powerpoint',{timeout:20000});
 await expect(page.locator('#workflow-finalize')).toBeEnabled();
 const calls=await (await request.get('/__fixture__/calls')).json();
 expect(calls.map(c=>c.kind)).toEqual(['review']);expect(calls[0].multimodal).toBe(true);
});
test('compare six real examples and carry the chosen slide into an illustrated revision',async({page})=>{
 await outline(page);await page.locator('#outline-approve').click();
 await page.locator('[data-design-slide="1"]').click();
 await page.locator('#page-references').click({timeout:2500});
 await expect(page.locator('#page-studies [data-study] svg')).toHaveCount(6);
 const ref=page.locator('#page-studies [data-study]').first(),id=await ref.getAttribute('data-study');
 await ref.click();await expect(page.locator('#page-references')).toHaveAttribute('data-chosen',id);
 const box=page.locator('.ai-stage').filter({has:page.locator('#stage-status-redesign')});
 await box.locator('summary').click();await box.locator('input[type=password]').fill('test-example-key');
 const pending=page.waitForRequest(r=>r.url().endsWith('/api/generate'));
 await box.locator('button.primary').click();
 const {options}= (await pending).postDataJSON();
 expect(options.storyboard).toMatch(/^data:image\/jpeg/);expect(options.currentImage).toMatch(/^data:image/);expect(options.referenceImage).toMatch(/^data:image/);
 expect(options.takeFrom).toEqual(['layout']);expect(options.referenceImage).not.toEqual(options.currentImage);
 await expect(page.locator('.workflow-log')).toContainText('instruction');
 await page.locator('#forget-reference').click();await expect(page.locator('#forget-reference')).toHaveCount(0);
});
test('visual comparisons use the desktop space and fit a phone without horizontal scrolling',async({page})=>{
 await outline(page);
 for(const width of [1440,390,768]){
  await page.setViewportSize({width,height:900});
  await page.locator('#art-directions').click();
  const gallery=page.locator('#art-studies');
  expect(await gallery.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBeTruthy();
  expect((await gallery.locator('.slide-frame').first().boundingBox()).width).toBeGreaterThan(width===1440?310:230);
  await page.keyboard.press('Escape');
 }
});
test('closing the studio clears the AI key from the closed panel and the next deck',async({page})=>{
 await outline(page);await page.locator('#outline-approve').click();
 const box=page.locator('.ai-stage').first();
 await box.locator('summary').click();await box.locator('input[type=password]').fill('local-fixture-only');
 await page.locator('.workflow-heading button').click();
 expect(await page.locator('.ai-stage input[type=password]').evaluateAll(fields=>fields.every(field=>!field.value))).toBe(true);
 await page.locator('#workflow-resume').click();
 await expect(box.locator('input[type=password]')).toHaveValue('');
});
test('first redesign after a rejected review sees the problem, the page and neighboring images, then verifies PowerPoint',async({page,request})=>{
 await outline(page);await page.locator('#outline-approve').click();
 await page.locator('.workflow-steps button').last().click();
 await page.locator('#review-slide').selectOption('1');
 const review=page.locator('.ai-stage').filter({has:page.locator('#stage-status-review')});
 await review.locator('summary').click();await review.locator('input[type=password]').fill('test-resume-key');
 await review.locator('textarea').fill('MOCK_VISUAL_FAILURE');
 await review.locator('button.primary').click();
 await expect(page.locator('.review-card').nth(1)).toContainText('Move the crowded heading');
 await expect(page.locator('#workflow-finalize')).toBeDisabled();
 await page.locator('[data-edit-slide="1"]').click();
 const change=page.locator('.ai-stage').filter({has:page.locator('#stage-status-redesign')});
 await change.locator('summary').click();await change.locator('textarea').fill('Apply the previous finding to page two.');
 await change.locator('#verify-redesign').check();await request.delete('/__fixture__/calls');
 await change.locator('button.primary').click();
 await expect(page.locator('.workflow-log')).toContainText('powerpoint',{timeout:18000});
 await expect(page.locator('#workflow-finalize')).toBeEnabled();
 const calls=await (await request.get('/__fixture__/calls')).json();
 expect(calls.map(c=>c.kind)).toEqual(['design','review']);
 expect(calls[0].priorFinding).toBe(true);expect(calls[0].images).toBe(2);
 expect(calls[1].jpeg).toBe(true);
});
