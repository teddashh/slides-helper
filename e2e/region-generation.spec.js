import {test,expect} from '@playwright/test';
import {createDeck} from '../core/deck.js';

test('Revise with AI opens design for fresh visual imports without starting plain-text generation',async({page})=>{
  const deck=createDeck('Visual source');
  deck.slides[0].image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
  await page.locator('#ai-revise').click();
  await expect(page.locator('#generation-dialog')).toBeHidden();
  await expect(page.locator('#workflow')).toBeVisible();
  await expect(page.locator('#workflow')).toContainText('Visual source');
});
