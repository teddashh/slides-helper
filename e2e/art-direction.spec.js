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
 await box.locator('select').selectOption('1');
 await box.locator('input[type=password]').fill('test-only-key');
 await box.locator('button.primary').click();
 await expect(page.locator('.workflow-log')).toContainText('powerpoint',{timeout:20000});
 await expect(page.locator('#workflow-finalize')).toBeEnabled();
 const calls=await (await request.get('/__fixture__/calls')).json();
 expect(calls.map(c=>c.kind)).toEqual(['review']);expect(calls[0].multimodal).toBe(true);
});
