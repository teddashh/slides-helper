import {composeSlide,compositionLabel,reviewDesign,sameProofContent} from './core/design.js';
import {renderSlide} from './render.js';

const legacy={title:'cover',bullets:'editorial',split:'comparison',quote:'quote',section:'section'};
const layoutKey=name=>Object.keys(legacy).find(key=>legacy[key]===name)||name;
const cover=name=>name==='cover'||name==='section';

export function canvasComposition(slide){
 return slide.design?.composition||legacy[slide.layout];
}
export function fixedLayout(slide){
 return Boolean(slide.image||slide.design?.nativeData||['table','bar-chart','image'].includes(canvasComposition(slide)));
}

// Compare the rendered copy and assets before exposing a manual change. The
// theme's cover art is decorative. A user-supplied photo must always survive.
function content(scene){
 return {...scene,nodes:scene.nodes.filter(node=>node.type!=='image'||!node.image.startsWith('templates/'))};
}
export function canvasLayouts(deck,index,theme,distinctOnly=false){
 const page=deck.slides[index];
 if(fixedLayout(page))return [];
 const render=slide=>composeSlide(slide,theme,index,deck.slides.length,deck.title);
 const original=render(page),source=content(original);
 const layouts=[];
 const shapes=new Set([JSON.stringify(original.nodes)]);
 const candidates=['editorial','comparison','process','timeline','icon-grid','cycle','quote','cover'];
 // The inspector retains both legacy slide roles. They share cover artwork,
 // so offer only one thumbnail in the visual picker.
 if(!distinctOnly)candidates.push('section');
 const count=original.source.items.length;
 for(const composition of candidates){
  if(composition===original.composition||distinctOnly&&cover(composition)&&cover(original.composition))continue;
  if(composition==='cycle'&&count<3||composition==='timeline'&&count<2)continue;
  const design={...original.source,composition};
  // Covers often store their subtitle in both summary and body. A content
  // layout already renders it as an item, so don't render a second footer.
  if(cover(original.composition)&&design.summary===page.body&&composition!=='quote'&&!cover(composition))design.summary='';
  const key=layoutKey(composition);
  const candidate={...page,layout:legacy[key]?key:'bullets',design};
  const scene=render(candidate);
  if(!reviewDesign(scene).pass||!sameProofContent(source,content(scene)))continue;
  const geometry=JSON.stringify(scene.nodes);
  if(shapes.has(geometry)&&(distinctOnly||!cover(composition)))continue;
  shapes.add(geometry);
  layouts.push({key,composition,slide:candidate});
 }
 return layouts;
}

export function fillLayoutSelect(select,slide,language,choices=[]){
 const id=canvasComposition(slide);
 select.replaceChildren(new Option(compositionLabel(id,language),layoutKey(id)));
 for(const choice of choices)select.add(new Option(compositionLabel(choice.composition,language),choice.key));
 select.disabled=fixedLayout(slide);
}

export function compareCanvasLayouts(deck,index,theme,language,apply){
 const zh=language==='zh';
 const dialog=document.createElement('dialog');dialog.id='editor-layouts';
 const heading=document.createElement('h2');heading.id='layout-heading';
 heading.textContent=zh?'比較這一頁的版型':'Compare layouts for this slide';
 dialog.setAttribute('aria-labelledby',heading.id);
 const close=document.createElement('button');
 close.textContent=zh?'取消':'Cancel';close.onclick=()=>dialog.close();
 const header=document.createElement('div');header.className='studio-head';header.append(heading,close);
 const grid=document.createElement('div');grid.className='canvas-choices';
 const info=document.createElement('p');
 const choices=canvasLayouts(deck,index,theme,true);
 info.textContent=choices.length
  ?(zh?'點選版型即可套用。文字、圖示與講稿會保留。':'Choose a layout to apply it. Text, icons and notes stay intact.')
  :(zh?'目前沒有其他能完整顯示內容的版型。可在設計流程中調整內容。':'No other layout fits all visible content. Adjust the content in the design workflow.');
 const card=(slide,title,button)=>{
  const frame=document.createElement('div');frame.className='slide-frame';frame.setAttribute('aria-hidden','true');
  const label=document.createElement('span');label.textContent=title;
  button.append(frame,label);grid.append(button);
  renderSlide(frame,slide,theme,index,deck.slides.length,deck.title);
 };
 const original=deck.slides[index];
 card(original,(zh?'目前版型 · ':'Current · ')+compositionLabel(canvasComposition(original),language),document.createElement('div'));
 for(const {slide,composition} of choices){
  const label=compositionLabel(composition,language);
  const button=document.createElement('button');button.dataset.composition=composition;
  button.onclick=()=>{dialog.close();apply(slide);};
  card(slide,label,button);
 }
 dialog.append(header,info,grid);
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
}
