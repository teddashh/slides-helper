import {test} from 'node:test';
import JSZip from 'jszip';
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

test('Word excludes hidden runs and respects explicit off values for every visibility flag',async()=>{
 const runs=['vanish','specVanish','webHidden'].flatMap(flag=>['','1','true','on','0','off','false'].map(value=>{
  const tag='<w:'+flag+(value?' w:val="'+value+'"':'')+'/>';
  return '<w:r><w:rPr>'+tag+'</w:rPr><w:t>'+(['0','off','false'].includes(value)?flag+' ':'Internal')+'</w:t></w:r>';
 }));
 const bytes=await quoteDocument('<w:p>'+runs.join('')+'</w:p>');
 const result=await extractMaterial({name:'private.docx',bytes});
 assert.equal(result.text,'vanish vanish vanish specVanish specVanish specVanish webHidden webHidden webHidden');
});

test('Word fails closed for hidden style inheritance instead of emitting a hidden note',async()=>{
 const zip=await JSZip.loadAsync(await quoteDocument('<w:p><w:pPr><w:pStyle w:val="Child"/></w:pPr><w:r><w:t>Internal</w:t></w:r></w:p>'));
 zip.file('word/styles.xml','<w:styles><w:style w:styleId="Base"><w:rPr><w:vanish/></w:rPr></w:style><w:style w:styleId="Child"><w:basedOn w:val="Base"/></w:style></w:styles>');
 const bytes=await zip.generateAsync({type:'nodebuffer'});
 await assert.rejects(extractMaterial({name:'styles.docx',bytes}),/hidden text/i);
});

test('Excel excludes hidden sheets, rows, columns and cells, including zero dimensions and masked numbers',async()=>{
 const zip=await JSZip.loadAsync(await prices());
 zip.file('xl/styles.xml','<styleSheet><numFmts><numFmt numFmtId="164" formatCode=";;;"/></numFmts><cellXfs><xf/><xf numFmtId="164"/><xf><protection hidden="1"/></xf></cellXfs></styleSheet>');
 zip.file('xl/worksheets/sheet2.xml','<worksheet><cols><col min="2" max="2" hidden="true"/><col min="3" max="3" width="0"/></cols><sheetData>'+
 '<row><c r="A1" t="str"><v>Public</v></c><c r="B1"><v>1234</v></c><c r="C1"><v>5678</v></c><c r="D1" hidden="1"><v>999</v></c><c r="E1" s="1"><v>888</v></c><c r="F1" s="2"><v>777</v></c></row>'+
 '<row ht="0"><c><v>789</v></c></row><row hidden="false"><c><v>43</v></c></row></sheetData></worksheet>');
 const bytes=await zip.generateAsync({type:'nodebuffer'});
 const result=await extractMaterial({name:'estimate.xlsx',bytes});
 assert.equal(result.text,'價目\nPublic\n43');
});
