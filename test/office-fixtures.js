import JSZip from 'jszip';
export async function quoteDocument(body='<w:p><w:r><w:t>採購</w:t></w:r><w:r><w:t>報價 &amp; 條款</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>印刷</w:t></w:r></w:p></w:tc><w:tc><w:p><w:del><w:r><w:t>取消品項</w:t></w:r></w:del><w:r><w:t>NT$3,500</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'){
 const zip=new JSZip();
 zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>');
 zip.file('word/comments.xml','<w:t>Internal</w:t>');
 return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}
export async function prices({total='<v>210</v>',target='worksheets/sheet2.xml'}={}){
 const zip=new JSZip();
 zip.file('xl/workbook.xml','<workbook><sheets><sheet name="價目" r:id="rId2"/><sheet name="內部" state="hidden" r:id="rId1"/></sheets></workbook>');
 zip.file('xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="'+target+'"/></Relationships>');
 zip.file('xl/sharedStrings.xml','<sst><si><r><t>裝</t></r><r><t>訂</t></r></si></sst>');
 zip.file('xl/worksheets/sheet1.xml','<worksheet><sheetData><row><c r="A1" t="str"><v>Internal</v></c></row></sheetData></worksheet>');
 zip.file('xl/worksheets/sheet2.xml','<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>品項</t></is></c><c r="C1" t="str"><v>金額</v></c></row><row><c r="A2" t="s"><v>0</v></c><c r="C2"><f>SUM(70,140)</f>'+total+'</c></row><row hidden="1"><c t="str"><v>Internal</v></c></row></sheetData></worksheet>');
 return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}
