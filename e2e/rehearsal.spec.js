import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
async function prepareTalk(page){
 await page.locator('#new-deck').click();
 await page.locator('#slide-title').fill('Project results');
 await page.locator('#review-deck').click();
 await page.locator('#workflow-finalize').click();
 await page.locator('#rehearse').click();
}
test('talk and live-demo sections persist with separate scripts and timing',async({page})=>{
 await page.goto('/');await prepareTalk(page);await page.locator('#slide-notes').fill('Explain the measured results.');await page.locator('#slide-notes').blur();await page.locator('#speaker-sections summary').click();await page.locator('#section-add-pair').click();await expect(page.locator('[data-section-id]')).toHaveCount(2);
 const script=page.locator('[data-section-index="1"][data-section-field="script"]');await script.fill('Demonstrate the working system.');await script.blur();const duration=page.locator('[data-section-index="1"][data-section-field="duration"]');await duration.fill('150');await duration.blur();
 const download=page.waitForEvent('download');await page.locator('#export-json').click();const saved=JSON.parse(await readFile(await(await download).path(),'utf8'));expect(saved.slides[0].sections.map(section=>section.kind)).toEqual(['talk','demo']);expect(saved.slides[0].sections[1].duration).toBe(150);
 await page.reload();await page.locator('#deck-list button').first().click();await page.locator('#present').click();await page.locator('#live-section').selectOption('1');await expect(page.locator('#live-notes')).toHaveText('Demonstrate the working system.');await expect(page.locator('#live-section-kind')).toHaveText('現場示範');await expect(page.locator('#target')).toContainText('02:30');await page.locator('#section-previous').click();await expect(page.locator('#live-notes')).toHaveText('Explain the measured results.');
});
test('CPU section narration plays as finite WAV, downloads and reuses the browser cache',async({page})=>{
 test.setTimeout(60000);await page.goto('/');await prepareTalk(page);await page.locator('#slide-notes').fill('Explain the project results in one clear sentence.');await page.locator('#slide-notes').blur();await page.locator('#speaker-sections summary').click();await page.locator('#section-add').click();await page.locator('#narration-voice').selectOption('en-us');await expect(page.locator('#section-narrate')).toBeEnabled();await page.locator('#section-narrate').click();await expect(page.locator('#section-audio')).toBeVisible({timeout:20000});
 await expect.poll(()=>page.locator('#section-audio').evaluate(audio=>Number.isFinite(audio.duration)&&audio.duration>0)).toBe(true);
 const download=page.waitForEvent('download');await page.locator('#section-audio-download').click();const bytes=await readFile(await(await download).path());expect(bytes.subarray(0,4).toString()).toBe('RIFF');expect(bytes.readUInt32LE(4)).toBe(bytes.length-8);
 let posts=0;page.on('request',request=>{if(request.url().endsWith('/api/narration')&&request.method()==='POST')posts++;});await page.reload();await page.locator('#deck-list button').first().click();await page.locator('#rehearse').click();await page.locator('#speaker-sections summary').click();await page.locator('#narration-voice').selectOption('en-us');await expect(page.locator('#section-audio')).toBeVisible();expect(posts).toBe(0);
 const script=page.locator('[data-section-field="script"]').first();await script.fill('An updated script must not play an older recording.');await script.blur();await expect(page.locator('#section-audio')).toBeHidden();
});
test('slides without sections retain their original notes and timer',async({page})=>{
 await page.goto('/');await prepareTalk(page);await page.locator('#slide-notes').fill('Original whole-slide notes');await page.locator('#slide-notes').blur();await page.locator('#duration').fill('90');await page.locator('#duration').blur();await page.locator('#end-rehearsal').click();await page.locator('#present').click();await expect(page.locator('#live-notes')).toHaveText('Original whole-slide notes');await expect(page.locator('#target')).toContainText('01:30');
});
