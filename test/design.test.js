import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPOSITIONS,composeSlide,designSlide,validateDesign,reviewDesign} from '../core/design.js';
import {ICONS,iconSVG,validateIcons,searchIcons} from '../core/icons.js';

const base={id:'slide',title:'從研究走向實踐',body:'觀察：記錄使用者的實際操作\n整理：找出反覆出現的需求\n驗證：用原型確認改善方向',notes:'講稿',layout:'bullets',duration:60,drawings:[]};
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
