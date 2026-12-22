import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strings} from '../public/i18n.js';
test('all interface translations exist in both languages',async()=>{
 assert.deepEqual(Object.keys(strings.zh).sort(),Object.keys(strings.en).sort());
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 for(const [,key] of html.matchAll(/data-i18n="([^"]+)"/g)){
  assert.ok(strings.zh[key],key);assert.ok(strings.en[key],key);
 }
});
