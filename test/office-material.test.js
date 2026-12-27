import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractMaterial} from '../lib/material.js';
import {quoteDocument, prices} from './office-fixtures.js';

test('Word retains paragraph, run and table order without comments or tracked deletions', async()=>{
 const result=await extractMaterial({name:'報價.DOCX',bytes:await quoteDocument()});
 assert.equal(result.text,'採購報價 & 條款\n印刷\tNT$3,500');
});

test('Excel resolves visible sheets, shared strings and cached amounts while retaining empty columns',async()=>{
 const result=await extractMaterial({name:'prices.xlsx',bytes:await prices()});
 assert.equal(result.text,'價目\n品項\t\t金額\n裝訂\t\t210');
});

test('reject malformed Office files, expansion, DTDs, external parts and uncached calculations',async()=>{
 for(const [name,bytes] of [
  ['broken.docx',Buffer.from('word')],['bad.docx',await quoteDocument('<w:p>')],
  ['huge.docx',await quoteDocument(' '.repeat(9*1024*1024))],
  ['bad.docx',await quoteDocument('<!DOCTYPE w:document>')],
  ['error.xlsx',await prices({total:''})],['bad.xlsx',await prices({target:'https://example.invalid/sheet.xml'})]
 ])await assert.rejects(extractMaterial({name,bytes}),e=>[413,422].includes(e.statusCode),name);
});
