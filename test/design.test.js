import test from 'node:test';
import assert from 'node:assert/strict';
import {editMetric,COMPOSITIONS,composeSlide,designSlide,validateDesign,reviewDesign,updateSlideBody} from '../core/design.js';
import {ICONS,iconSVG,validateIcons,searchIcons} from '../core/icons.js';

const base={id:'slide',title:'從研究走向實踐',body:'觀察：記錄使用者的實際操作\n整理：找出反覆出現的需求\n驗證：用原型確認改善方向',notes:'講稿',layout:'bullets',duration:60,drawings:[]};
test('editing rich slide text changes rendered content while retaining icons, imagery and speaker data',()=>{
 const slide={...base,design:{...designSlide(base,'comparison'),eyebrow:'Evidence',items:[{label:'Old',detail:'Old detail',icon:ICONS[0].id}]}};
 const next=updateSlideBody(slide,'New label: New detail');
 assert.equal(next.design.items[0].icon,ICONS[0].id);assert.equal(next.design.eyebrow,'Evidence');assert.equal(next.notes,slide.notes);
 const visible=composeSlide(next).nodes.filter(n=>n.type==='text').map(n=>n.text).join('\n');assert.match(visible,/New label/);assert.match(visible,/New detail/);assert.doesNotMatch(visible,/Old detail/);assert.equal(slide.design.items[0].label,'Old');
 const cover=updateSlideBody({...slide,design:{...slide.design,composition:'cover',summary:'Old subtitle'}},'New subtitle');assert.equal(cover.design.summary,'New subtitle');
 const table=updateSlideBody({...slide,design:{...slide.design,composition:'table',columns:['Old'],rows:[['Old']]}},'Name | Value\nSample | 42');assert.deepEqual(table.design.rows,[['Sample','42']]);
});
test('times ratios and URLs retain their punctuation in editable visual content',()=>{
 const slide={...base,body:'Saturday opens at 09:00.\nReference https://example.org/page\nRatio 8:1'};const scene=composeSlide({...slide,design:designSlide(slide,'comparison')});const visible=scene.nodes.filter(n=>n.type==='text').map(n=>n.text).join('\n');for(const text of ['09:00','https://example.org/page','8:1'])assert.ok(visible.includes(text),text);
});
test('every composition uses bounded editable scene nodes and preserves source wording',()=>{
 for(const composition of COMPOSITIONS){
  const slide={...base,design:designSlide(base,composition)};
  const scene=composeSlide(slide,{id:'editorial',background:'#F5F2EB',foreground:'#242624',accent:'#AE392A',font:'Georgia'},0,3,'設計研究');
  assert.equal(scene.width,1280);assert.equal(scene.height,720);
  assert.ok(scene.nodes.some(n=>n.type==='text'&&n.text===base.title));
  for(const n of scene.nodes){assert.ok(n.x>=0&&n.y>=0);assert.ok(n.x+n.w<=1280.1&&n.y+n.h<=720.1,composition+JSON.stringify(n));}
 }
});
test('review reports actual text capacity, missing data and image input without silently dropping content',()=>{
 const crowded={...base,title:'很長的標題'.repeat(45),design:{composition:'process',items:[{label:'資料'.repeat(150),detail:'完整保留'}]}};
 assert.ok(reviewDesign(crowded).issues.some(i=>i.code==='text-overflow'));
 assert.equal(crowded.design.items[0].label,'資料'.repeat(150));
 assert.ok(reviewDesign({...base,design:{composition:'bar-chart',items:[{label:'No number',detail:''}]}}).issues.some(i=>i.code==='chart-data'));
 assert.ok(reviewDesign({...base,design:{composition:'image',items:[]}}).issues.some(i=>i.code==='image-missing'));
});
test('design validates tables, finite data, bounded source images and unsupported input',()=>{
 assert.equal(validateDesign({composition:'table',columns:['項目','結果'],rows:[['甲','通過']]}).rows[0][1],'通過');
 assert.throws(()=>validateDesign({composition:'bar-chart',items:[{label:'x',value:Infinity}]}));
 assert.throws(()=>validateDesign({composition:'image',image:'https://private.invalid/file'}));
 assert.throws(()=>validateDesign({composition:'unknown'}));
});
test('local licensed catalog restores thousands of searchable icons with safe color substitution',async()=>{
 assert.ok(ICONS.length>6500);
 assert.ok(searchIcons('工作').length>0);
 assert.ok(searchIcons('chart').length>10);
 const svg=await iconSVG('tabler-outline/briefcase','#123456');
 assert.match(svg,/stroke="#123456"/);assert.doesNotMatch(svg,/script|javascript|onload|https?:\/\/(?!www.w3.org)/i);
 await assert.rejects(()=>iconSVG('tabler-outline/briefcase','red" onload="alert(1)'));
 assert.throws(()=>validateIcons([{id:'x',icon:'missing',x:0,y:0,w:10,h:10,color:'#000000'}]));
 const placed=validateIcons([{id:'x',icon:'tabler-outline/briefcase',x:20,y:30,w:8,h:12,color:'#123456'}]);
 assert.equal(placed[0].x,20);
 assert.throws(()=>validateIcons([{...placed[0],x:99}]));
});

test('all six illustrated themes render the complete 16:9 artwork and reserve the left text area',()=>{
 for(const id of ['architecture','deco','ink','atlas','botanical','bauhaus']){
  const cover='templates/assets/'+id+'.png';
  const scene=composeSlide({...base,body:'Content',layout:'title'},{id,cover},0,4,base.title);
  const art=scene.nodes.find(node=>node.type==='image');
  assert.deepEqual([art?.x,art?.y,art?.w,art?.h,art?.image],[0,0,1280,720,cover]);
  assert.equal(scene.nodes.filter(node=>node.text===base.title).length,1);
  assert.ok(scene.nodes.find(node=>node.text===base.title).w<=680);
 }
});
test('an editorial lead repeated as the headline appears once, preserving the editable source',()=>{
 const slide={...base,body:base.title+'\n訪談：提出具體問題'};
 const scene=composeSlide(slide,{},1,3,base.title);
 const text=scene.nodes.map(node=>node.text);
 assert.equal(text.filter(value=>value===base.title).length,1);
 assert.ok(text.includes('訪談'));assert.ok(text.includes('提出具體問題'));
 assert.equal(scene.source.items[0].label,base.title);
 const short=composeSlide({...base,body:base.title},{},1,2,base.title);
 assert.equal(short.nodes.filter(node=>node.text===base.title).length,1);
});

test('editorial supporting text uses the full column without orphan ordinals or losing source numbers',()=>{
 const request='Please approve the pilot by Friday so we can print the first copies.';
 for(const extra of [[],[{label:'02',detail:'A reader supplied this label'}]]){
  const items=[{label:base.title},{label:'借書流程'},...extra,{label:request}];
  const scene=composeSlide({...base,design:{composition:'editorial',items}}, {}, 1, 3);
  assert.deepEqual(scene.nodes.filter(n=>n.decoration).map(n=>n.text),['02 / 03']);
  assert.equal(scene.nodes.filter(n=>n.text==='02').length,extra.length);
  const action=scene.nodes.find(n=>n.text===request);
  assert.equal(action.edit,'item.'+(items.length-1)+'.label');
  assert.ok(action.size>=26);
  assert.ok(reviewDesign(scene).pass);
 }
});

test('numeric scenes retain printed units, trailing zeros and negatives with no duplicate or stale metrics',()=>{
 const slide={...base,body:'回訪：24.00%\n成長：-3.5％\n減少：0'};
 for(const composition of ['bar-chart','metrics']){
  const design=designSlide(slide,composition);
  const content=()=>composeSlide({...slide,design}).nodes.filter(n=>n.type==='text').map(n=>n.text);
  assert.deepEqual(design.items.map(i=>i.value),[24,-3.5,0]);
  for(const expected of ['24.00%','-3.5％','0'])assert.equal(content().filter(t=>t===expected).length,1);
  assert.ok(!content().includes('24'));
  design.items[0].value=18;
  assert.ok(!content().includes('24.00%'));assert.ok(content().includes('18%'));
 }
});
test('editing a numeric field keeps the linked detail in sync without changing unrelated prose',()=>{
 const item={label:'Trial',detail:'24.50％',value:24.5};
 editMetric(item,'value','-15');assert.equal(item.detail,'-15％');
 editMetric(item,'detail','27.2%');assert.equal(item.value,27.2);
 editMetric(item,'detail','Surveyed users');assert.equal(item.value,undefined);
 editMetric(item,'value','42');assert.equal(item.detail,'Surveyed users');
});

test('ranked icon pages prioritize the requested symbol without changing catalog order or dropping results',()=>{
 for(const [query,name] of [['tree','tree'],['植物','plant'],['book','book'],['arrow left','arrow left']]){
  const all=searchIcons(query,'',500);
  const ranked=searchIcons(query,'',500,0,true);
  assert.equal(ranked[0].name,name);
  assert.deepEqual(ranked.map(i=>i.id).sort(),all.map(i=>i.id).sort());
  assert.deepEqual(searchIcons(query,'',5,2,true),ranked.slice(2,7));
 }
});
test('short comparison and illustrated lists promote the opening item exactly once with usable semantic icons',()=>{
 const slide={...base,title:'借閱不必在櫃台排隊。',body:'借閱不必在櫃台排隊。\n自助借還書。\n預約取書。'};
 for(const composition of ['comparison','icon-grid']){
  const design=designSlide(slide,composition);
  const scene=composeSlide({...slide,design});
  assert.equal(scene.nodes.filter(n=>n.text===slide.title).length,1);
  assert.ok(reviewDesign(scene).pass);
  if(composition==='icon-grid'){
   const icons=scene.nodes.filter(n=>n.type==='icon');
   assert.equal(icons.length,3);assert.equal(new Set(icons.map(n=>n.icon)).size,3);
   assert.ok(icons.every(n=>n.w>=80&&!n.icon.endsWith('circle-dot')));
  }
 }
});
test('mixed-language wrapping preserves Latin words, CJK text and unbroken long tokens',async()=>{
 const {wrapText}=await import('../core/design.js');
 const lines=wrapText('Organize clear book categories.',538,42);
 assert.deepEqual(lines.map(line=>line.trim()),['Organize clear book','categories.']);
 const long='章節中文 ' + 'A'.repeat(80);
 assert.equal(wrapText(long,110,28).join(''),long);
});
test('a label is a stronger icon cue than a different action mentioned in the description',()=>{
 const design=designSlide({...base,body:'預約取書：先挑書\n自助借閱：確認歸還日期\n跨站還書：沿路歸還'},'icon-grid');
 assert.deepEqual(design.items.map(item=>item.icon),['tabler-outline/calendar-check','tabler-outline/book-download','tabler-outline/book-upload']);
});
