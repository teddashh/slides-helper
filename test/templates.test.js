import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { validateDeck } from '../core/deck.js';
const themes=JSON.parse(await readFile(new URL('../templates/themes.json',import.meta.url)));
const examples=JSON.parse(await readFile(new URL('../templates/examples.json',import.meta.url)));
test('all twelve themes have distinct usable examples and local covers',async()=>{
 assert.equal(themes.length,12); assert.equal(new Set(themes.map(t=>t.id)).size,12);
 assert.equal(examples.length,12);
 for(const theme of themes){
  const example=validateDeck(examples.find(d=>d.theme===theme.id));
  assert.equal(example.slides.length,6);
  assert.ok(example.slides.every(s=>s.notes&&s.duration>0));
  for(const c of ['background','foreground','accent'])assert.match(theme[c],/^#[0-9A-F]{6}$/);
  if(theme.cover)assert.ok((await stat(new URL('../'+theme.cover,import.meta.url))).size>1000);
 }
});
