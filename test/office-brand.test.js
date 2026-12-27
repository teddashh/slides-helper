import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {XMLParser} from 'fast-xml-parser';
import {officeBrand} from '../core/office-brand.js';

const theme=`<a:theme><a:themeElements>
 <a:clrScheme><a:dk1><a:sysClr val="windowText" lastClr="21272a"/></a:dk1>
 <a:lt1><a:srgbClr val="F4FBFF"/></a:lt1><a:accent1><a:srgbClr val="00A3EE"/></a:accent1></a:clrScheme>
 <a:fontScheme><a:majorFont><a:latin typeface="Georgia"/></a:majorFont>
 <a:minorFont><a:latin typeface="Noto Sans TC"/><a:font script="Hant" typeface="微軟正黑體"/></a:minorFont></a:fontScheme>
</a:themeElements></a:theme>`;
const rel=(type,target,id='r1',extra='')=>`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}" ${extra}/>`;
const pic=(name,id)=>`<p:pic><p:nvPicPr><p:cNvPr name="${name}"/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/></p:blipFill></p:pic>`;
const logo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADgAAAAYCAYAAACvKj4oAAAAYUlEQVR4AezYMQ4AIAhDUfT+d1YcmboW/IkMJgzQ5+SOiDO44i2Y+809LNjdFkEEzRPgiZoDyfEQlBGZNyBoDiTHQ1BGZN6AoDmQHA/BElHDC4IN0crIXwiuXHlqzf9VuwAAAP//b5oS2AAAAAZJREFUAwBXaDcxZ6Vm4wAAAABJRU5ErkJggg==','base64');
const read=async(zip,name='Rules.potx')=>officeBrand(name,await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),JSZip,XMLParser);

function presentation(extra=''){
 const zip=new JSZip();
 zip.file('ppt/theme/theme1.xml',theme.replace('00A3EE','FFFFFF'));
 zip.file('ppt/theme/theme2.xml',theme);
 zip.file('ppt/presentation.xml','<p:presentation><p:sldMasterIdLst><p:sldMasterId id="20" r:id="r2"/></p:sldMasterIdLst></p:presentation>');
 zip.file('ppt/_rels/presentation.xml.rels','<Relationships>'+rel('slideMaster','slideMasters/slideMaster2.xml','r2')+'</Relationships>');
 zip.file('ppt/slideMasters/slideMaster2.xml',`<p:sldMaster>
 <p:cSld><p:bg><p:bgPr><a:blipFill><a:blip r:embed="bg"/></a:blipFill></p:bgPr></p:bg>
 <p:spTree>${pic('Picture 1','other')}${extra}</p:spTree></p:cSld>
 <p:clrMap bg1="dk1" tx1="lt1" accent1="accent1"/>
 <p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="3500"/></a:lvl1pPr></p:titleStyle>
 <p:bodyStyle><a:lvl1pPr><a:defRPr sz="1700"/></a:lvl1pPr></p:bodyStyle></p:txStyles></p:sldMaster>`);
 zip.file('ppt/slideMasters/_rels/slideMaster2.xml.rels','<Relationships>'+rel('theme','../theme/theme2.xml')+rel('slideLayout','../slideLayouts/slideLayout3.xml','l')+rel('image','../media/other.png','other')+rel('image','../media/bg.png','bg')+'</Relationships>');
 zip.file('ppt/slideLayouts/slideLayout3.xml','<p:sldLayout><p:cSld><p:spTree>'+pic('原始標誌','logo')+'</p:spTree></p:cSld></p:sldLayout>');
 zip.file('ppt/slideLayouts/_rels/slideLayout3.xml.rels','<Relationships>'+rel('image','../media/mark.png','logo')+'</Relationships>');
 zip.file('ppt/media/mark.png',logo);
 zip.file('ppt/media/bg.png',logo);
 zip.file('ppt/media/other.png',Buffer.concat([logo,Buffer.from('OTHER')]));
 zip.file('ppt/slides/slide1.xml','never parse slide content');
 zip.file('ppt/notesSlides/notesSlide1.xml','confidential');
 return zip;
}

test('PowerPoint resolves the first linked master and its mapped theme, styles and exact named artwork',async()=>{
 const {fields,fonts}=await read(presentation());
 const image='data:image/png;base64,'+logo.toString('base64');
 assert.deepEqual(fields,{background:'#21272A',foreground:'#F4FBFF',accent:'#00A3EE',font:'Noto Sans TC',titlePt:35,bodyPt:17,logo:image,master:image});
 assert.deepEqual(fonts,['Noto Sans TC','微軟正黑體','Georgia']);
 const folio=await officeBrand('Folio.pptx',await readFile('docs/Folio.pptx'),JSZip,XMLParser);
 assert.equal(folio.fields.accent,'#C94425');
 assert.equal(folio.fields.font,'Noto Sans CJK TC');
 assert.equal(folio.fields.foreground,'#183C3C');
});

test('standalone Office themes leave unknown or transformed values for review',async()=>{
 const zip=new JSZip();
 zip.file('theme/theme/theme1.xml',theme.replace('val="00A3EE"/>','val="00A3EE"><a:tint val="30000"/></a:srgbClr>'));
 const {fields}=await read(zip,'Bright.thmx');
 assert.deepEqual(fields,{background:'#F4FBFF',foreground:'#21272A',font:'Noto Sans TC'});
});

test('ignore ambiguous logos, external resources and arbitrary photos',async()=>{
 const two=await read(presentation(pic('Logo','other')));
 assert.equal(two.fields.logo,undefined);
 const zip=presentation();
 zip.file('ppt/slideLayouts/_rels/slideLayout3.xml.rels','<Relationships>'+rel('image','../media/mark.png','logo','TargetMode="External"')+'</Relationships>');
 assert.equal((await read(zip)).fields.logo,undefined);
});

test('refuse unsafe, malformed, oversized and unrelated Office inputs',async()=>{
 for(const bad of ['https://invalid.example/theme.xml','../../private.xml','../theme/theme2.xml?x=1']){
  const zip=presentation();
  zip.file('ppt/slideMasters/_rels/slideMaster2.xml.rels','<Relationships>'+rel('theme',bad)+'</Relationships>');
  await assert.rejects(read(zip));
 }
 for(const xml of ['<!DOCTYPE theme>'+theme,'<theme>',' '.repeat(9*1024*1024)+theme,'<document/>']){
  const zip=presentation();zip.file('ppt/theme/theme2.xml',xml);await assert.rejects(read(zip));
 }
 await assert.rejects(read(presentation(),'virus.pptm'));
 await assert.rejects(officeBrand('huge.pptx',new Uint8Array(21*1024*1024),JSZip,XMLParser),e=>e.statusCode===413);
});
