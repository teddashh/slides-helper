import {ICONS,searchIcons,iconSVG,validateIcons} from './core/icons.js';
const make=(tag,text='',className='')=>{const node=/** @type {any} */(document.createElement(tag));node.textContent=text;node.className=className;return node;};
export function setupIcons({getSlide:canvasSlide,getLanguage,update:editCanvas,notify}){
 let studio=null;
 const getSlide=()=>studio?.slide||canvasSlide();
 const canvasHost=document.querySelector('.inspector');
 function mount(preview=null,slide=null,update=null){
  if(!preview&&!studio)return;
  studio=preview?{slide,update}:null;
  if(preview)preview.after(box);else canvasHost.prepend(box);
  render();
 }
 function editable(){
  if(!box.isConnected||box.querySelector('#icon-open:disabled')||box.closest('[hidden],[inert]')||document.querySelector('dialog[open]'))return false;
  return studio?Boolean(box.closest('#workflow')):document.getElementById('editor').dataset.stage==='design';
 }

 const tr=(zh,en)=>getLanguage()==='zh'?zh:en;let selected='',offset=0,generation=0,clipboard=null,pick=null;
 const box=make('section','','icon-inspector');box.id='icon-inspector';canvasHost.prepend(box);
 const dialog=make('dialog','','icon-dialog');dialog.id='icon-dialog';document.body.append(dialog);
 const heading=make('div','','section-head');heading.append(make('h2',tr('圖示素材庫','Icon library')));const close=make('button','×','quiet');close.ariaLabel='Close';close.onclick=()=>dialog.close();heading.append(close);
 const search=make('input');search.type='search';search.id='icon-search';search.placeholder=tr('搜尋：人物、箭頭、圖表、cloud…','Search: people, arrow, chart, cloud…');search.ariaLabel=tr('搜尋圖示','Search icons');
 const library=make('select');library.id='icon-library';library.ariaLabel=tr('圖示來源','Icon collection');for(const id of ['',...new Set(ICONS.map(i=>i.library))]){const o=make('option',id||tr('所有圖示','All icons'));o.value=id;library.append(o);}
 const grid=make('div','','icon-grid');grid.id='icon-grid';const status=make('p','','small');status.role='status';
 const pagination=make('div','','dialog-actions');const previous=make('button',tr('上一頁','Previous')),next=make('button',tr('下一頁','Next'));pagination.append(previous,next);
 dialog.append(heading,search,library,make('p',tr(`${ICONS.length.toLocaleString()} 個本機圖示 · Tabler / Phosphor · MIT 授權`,`${ICONS.length.toLocaleString()} local icons · Tabler / Phosphor · MIT license`),'small'),grid,status,pagination);
 function current(){return getSlide()?.icons?.find(i=>i.id===selected);}
 function apply(icons){
  const patch={icons:validateIcons(icons)};
  if(studio)studio.update(patch);else editCanvas(patch);
  render();
 }
 function choose(callback=null){
  pick=callback;offset=0;
  heading.querySelector('h2').textContent=tr('圖示素材庫','Icon library');
  close.ariaLabel=tr('關閉圖示庫','Close icon library');
  search.placeholder=tr('搜尋人物、箭頭、圖表…','Search people, arrows, charts…');
  search.ariaLabel=tr('搜尋圖示','Search icons');
  library.ariaLabel=tr('圖示來源','Icon collection');
  library.options[0].textContent=tr('所有圖示','All icons');
  previous.textContent=tr('上一頁','Previous');next.textContent=tr('下一頁','Next');
  dialog.querySelector('p').textContent=tr(`${ICONS.length.toLocaleString()} 個本機圖示 · Tabler / Phosphor · MIT 授權`,`${ICONS.length.toLocaleString()} local icons · Tabler / Phosphor · MIT license`);
  dialog.showModal();search.focus();void results();
 }
 dialog.addEventListener('close',()=>{clearTimeout(timer);generation++;pick=null;});
 function insert(icon){if(pick){const callback=pick;pick=null;callback(icon);dialog.close();return;}const list=getSlide()?.icons||[];const item={id:crypto.randomUUID(),icon,x:75,y:20,w:10,h:10,color:'#242624',rotation:0};selected=item.id;apply([...list,item]);dialog.close();}
 async function results(){const token=++generation;const rows=searchIcons(search.value,library.value,61,offset,true);grid.replaceChildren();status.textContent=tr('載入圖示…','Loading icons…');previous.disabled=offset===0;next.disabled=rows.length<=60;if(!next.disabled)rows.pop();
  try{const nodes=await Promise.all(rows.map(async icon=>{const button=make('button','','icon-choice');button.title=icon.name;button.setAttribute('aria-label',icon.name);button.dataset.icon=icon.id;const image=make('img');image.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(await iconSVG(icon.id,'#242624'))}`;image.alt='';button.append(image,make('span',icon.name));button.onclick=()=>{try{insert(icon.id);}catch(e){notify(e.message);}};return button;}));if(token!==generation)return;grid.replaceChildren(...nodes);status.textContent=rows.length?tr(`第 ${offset+1}–${offset+rows.length} 個結果`,`${offset+1}–${offset+rows.length} results`):tr('找不到圖示，試試其他關鍵字。','No icons found. Try another term.');}
  catch(e){if(token===generation)status.textContent=e.message;}
 }
 let timer;search.oninput=()=>{
  clearTimeout(timer);generation++;offset=0;grid.replaceChildren();
  previous.disabled=next.disabled=true;status.textContent=tr('搜尋中…','Searching…');
  timer=setTimeout(results,120);
 };library.onchange=()=>{clearTimeout(timer);offset=0;void results();};previous.onclick=()=>{offset=Math.max(0,offset-60);void results();};next.onclick=()=>{offset+=60;void results();};
 function copy(){const item=current();if(!item)return;clipboard=structuredClone(item);void navigator.clipboard?.writeText('slides-helper-icon:'+JSON.stringify(item)).catch(()=>{});notify(tr('圖示已複製，可貼到其他投影片。','Icon copied. Paste it onto another slide.'));render();}
 function paste(value=clipboard){if(!value)return;const icon={...value,id:crypto.randomUUID()};selected=icon.id;apply([...(getSlide()?.icons||[]),icon]);}
 function render(){
  box.replaceChildren(make('h2',tr('圖示與素材','Icons and assets')));const add=make('button',tr('挑選圖示 ＋','Insert icon +'));add.id='icon-open';add.onclick=()=>choose();box.append(add);
  const icons=getSlide()?.icons||[];if(!icons.some(i=>i.id===selected))selected=icons[0]?.id||'';
  const list=make('select');list.id='icon-layer';list.ariaLabel=tr('圖示圖層','Icon layer');for(const icon of icons){const o=make('option',icon.icon.split('/').at(-1));o.value=icon.id;list.append(o);}list.value=selected;list.onchange=()=>{selected=list.value;render();};box.append(list);
  const item=current();
  if(item){const fields=make('div','','icon-controls');for(const [property,label] of [['x','X'],['y','Y'],['w',tr('寬','Width')],['h',tr('高','Height')],['rotation',tr('旋轉','Rotate')],['color',tr('顏色','Color')]]){const wrap=make('label');wrap.append(make('span',label));const input=make('input');input.id=`icon-${property}`;input.type=property==='color'?'color':'number';input.min='0';input.max=property==='rotation'?'360':'100';input.value=item[property];input.onchange=()=>{try{const next={...item,[property]:property==='color'?input.value:Number(input.value)};apply(icons.map(i=>i.id===item.id?next:i));}catch(e){input.value=item[property];notify(e.message);}};wrap.append(input);fields.append(wrap);}box.append(fields);}
  const actions=make('div','','compact-actions');for(const [id,label,fn] of [['icon-copy',tr('複製','Copy'),copy],['icon-paste',tr('貼上','Paste'),()=>paste()],['icon-delete',tr('移除','Remove'),()=>apply(icons.filter(i=>i.id!==selected))]]){const b=make('button',label);b.id=id;b.disabled=id==='icon-paste'?!clipboard:!item;b.onclick=()=>{try{fn();}catch(e){notify(e.message);}};actions.append(b);}box.append(actions);
 }
 // Preview the move in SVG. Only the release commits a slide edit.
 document.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0||!(event.target instanceof SVGImageElement))return;
  const layer=event.target;
  if(!layer.dataset.iconLayer||!editable()||!layer.closest(studio?'#workflow-preview':'#preview'))return;
  const slide=getSlide(),item=slide?.icons?.find(icon=>icon.id===layer.dataset.iconLayer);
  const rect=layer.ownerSVGElement?.getBoundingClientRect();
  if(!item||!rect?.width||!rect.height)return;
  event.preventDefault();
  const gesture=new AbortController(),options={signal:gesture.signal},initial=layer.getAttribute('transform')||'';
  const clamp=(n,size)=>Math.max(0,Math.min(100-size,Math.round(n*10)/10));
  function position(move){
   return {
    x:clamp(item.x+100*(move.clientX-event.clientX)/rect.width,item.w),
    y:clamp(item.y+100*(move.clientY-event.clientY)/rect.height,item.h)
   };
  }
  function reset(){
   gesture.abort();
   layer.setAttribute('transform',initial);
  }
  layer.setPointerCapture(event.pointerId);
  layer.addEventListener('pointermove',move=>{
   if(move.pointerId!==event.pointerId)return;
   const {x,y}=position(move);
   layer.setAttribute('transform',`translate(${(x-item.x)*12.8} ${(y-item.y)*7.2}) ${initial}`);
  },options);
  layer.addEventListener('pointerup',move=>{
   if(move.pointerId!==event.pointerId)return;
   reset();
   if(!editable()||getSlide()?.id!==slide.id||!layer.isConnected)return;
   const {x,y}=position(move);
   selected=item.id;
   if(x!==item.x||y!==item.y)apply(getSlide().icons.map(icon=>icon.id===item.id?{...icon,x,y}:icon));
   else render();
  },options);
  layer.addEventListener('pointercancel',reset,options);
  layer.addEventListener('lostpointercapture',reset,options);
 });
 document.addEventListener('paste',event=>{const target=event.target;if(target instanceof HTMLElement&&(['INPUT','TEXTAREA'].includes(target.tagName)||target.isContentEditable))return;if(!editable())return;const text=event.clipboardData?.getData('text/plain');if(!text?.startsWith('slides-helper-icon:'))return;try{const [item]=validateIcons([JSON.parse(text.slice(19))]);paste(item);event.preventDefault();}catch(e){notify(e.message);}});
 document.addEventListener('keydown',event=>{const target=event.target;if(target instanceof HTMLElement&&(['INPUT','TEXTAREA','SELECT'].includes(target.tagName)||target.isContentEditable))return;if(!editable()||!(event.ctrlKey||event.metaKey))return;if(event.key.toLowerCase()==='c'&&current()){copy();event.preventDefault();}if(event.key.toLowerCase()==='v'&&clipboard){event.preventDefault();try{paste();}catch(error){notify(error.message);}}});
 render();return {render,choose,mount};
}
