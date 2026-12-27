import {ICONS} from './icons.js';
export const COMPOSITIONS=Object.freeze(['cover','editorial','comparison','process','timeline','metrics','bar-chart','table','image','quote','section','icon-grid','cycle','hub']);
export function compositionLabel(id,language){
  const names={cover:'封面',editorial:'重點條列',comparison:'並列比較',process:'步驟流程',timeline:'時間軸',metrics:'關鍵數字','bar-chart':'橫條圖',table:'表格',image:'圖文對照',quote:'引言',section:'章節頁','icon-grid':'圖示網格',cycle:'循環圖',hub:'中心關係圖'};
  return language==='zh'?(names[id]||id):id.charAt(0).toUpperCase()+id.slice(1).replaceAll('-',' ');
 }
const iconNames=new Set(ICONS.map(icon=>icon.id));
const imagePattern=/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
function textValue(value,name,max=12000){if(typeof value!=='string'||value.length>max||[...value].some(char=>char.charCodeAt(0)<32&&![9,10,13].includes(char.charCodeAt(0))))throw new Error(`Invalid ${name}`);return value;}
/** @returns {any} */
const pictureLayouts={
 left:{x:64,y:231,w:790,h:395,copyX:895,copyY:243,copyW:321,copyH:310},
 right:{x:426,y:231,w:790,h:395,copyX:64,copyY:243,copyW:321,copyH:310},
 portrait:{x:64,y:231,w:340,h:395,copyX:464,copyY:243,copyW:752,copyH:310},
 panorama:{x:64,y:222,w:1152,h:260,copyX:64,copyY:500,copyW:1152,copyH:75}
};
export function validateDesign(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||!COMPOSITIONS.includes(value.composition))throw new Error('Unsupported design composition');
 const result=/** @type {any} */({composition:value.composition,eyebrow:textValue(value.eyebrow??'','design eyebrow',300),summary:textValue(value.summary??'','design summary',8000),items:[]});
 if(value.items!==undefined&&!Array.isArray(value.items))throw new Error('Design items must be a list');
 if((value.items?.length||0)>24)throw new Error('A design supports at most 24 items');
 result.items=(value.items||[]).map(item=>{
  if(!item||typeof item!=='object'||Array.isArray(item))throw new Error('Invalid design item');
  const out=/** @type {any} */({label:textValue(item.label??'','item label',1000),detail:textValue(item.detail??'','item detail',6000)});
  if(item.value!==undefined){if(typeof item.value!=='number'||!Number.isFinite(item.value)||Math.abs(item.value)>1e12)throw new Error('Invalid chart value');out.value=item.value;}
  if(item.icon!==undefined){if(typeof item.icon!=='string'||!iconNames.has(item.icon))throw new Error('Unknown design icon');out.icon=item.icon;}
  return out;
 });
 if(value.columns!==undefined){if(!Array.isArray(value.columns)||value.columns.length>8)throw new Error('A table supports up to 8 columns');result.columns=value.columns.map(s=>textValue(s,'column',300));}
 if(value.rows!==undefined){if(!Array.isArray(value.rows)||value.rows.length>20)throw new Error('A table supports up to 20 rows');result.rows=value.rows.map(row=>{if(!Array.isArray(row)||row.length>8)throw new Error('Invalid table row');return row.map(cell=>textValue(cell,'table cell',1500));});}
 if(value.image!==undefined){if(typeof value.image!=='string'||value.image.length>3*1024*1024||!imagePattern.test(value.image))throw new Error('Design image must be a PNG or JPEG data URL under 3 MB');result.image=value.image;}
 if(value.pictureLayout!==undefined){
  if(typeof value.pictureLayout!=='string'||!Object.hasOwn(pictureLayouts,value.pictureLayout))throw new Error('Unknown picture layout');
  result.pictureLayout=value.pictureLayout;
 }
 if(value.caption!==undefined)result.caption=textValue(value.caption,'caption',1000);
 if(value.nativeData===true&&supportsNativeData(result))result.nativeData=true;
 if(value.footer!==undefined)result.footer=textValue(value.footer,'footer',300);
 return result;
}
export function dataBody(design){
 return design.composition==='table'?[design.columns,...design.rows].map(row=>row.join(' | ')).join('\n')
  :design.items.map(item=>item.label+'：'+(item.detail||String(item.value??''))).join('\n');
}

// Only explicit numeric details are chart inputs. Keep their source formatting.
const numericDetail=/^(-?\d+(?:\.\d+)?)(\s*[%％]?)$/;
export function supportsNativeData(design){
 const {composition,items,rows,columns}=design;
 if(composition==='table')return Boolean(columns?.length>=2&&columns.length<=6&&rows?.length&&rows.length<=10&&rows.every(row=>row.length===columns.length));
 if(composition!=='bar-chart'||!items?.length||items.length>10)return false;
 const percent=/%|％/.test(items[0].detail);
 return items.every(item=>{
  const match=item.detail?.match(numericDetail);
  return Boolean(item.label?.trim()&&Number.isFinite(item.value)&&
   (!item.detail?!percent:match&&Number(match[1])===item.value&&/%|％/.test(match[2])===percent));
 });
}
/** @type {Array<[RegExp,string]>} */
const visualCues=[
 [/預約|預訂|reserv|booking/i,'calendar-check'],[/歸還|還書|return/i,'book-upload'],[/借書|借閱|借出|borrow|loan/i,'book-download'],
 [/跨館|據點|社區|neighborhood|community/i,'building-community'],[/志工|協作|工作坊|volunteer|collaborat|workshop/i,'users-group'],
 [/資料庫|database/i,'database'],[/雲端|cloud/i,'cloud'],[/伺服器|server/i,'server'],[/報告|文件|report|document/i,'file-text'],
 [/公告|傳播|宣傳|announce|campaign/i,'speakerphone'],[/驗證|檢核|檢查|verify|checklist/i,'clipboard-list'],
 [/閱讀|圖書|書站|book|read|librar/i,'book'],[/團隊|夥伴|社群|team|people/i,'users'],
 [/時間|日期|季度|schedule|date|month/i,'calendar'],[/成長|比例|指標|growth|metric|%|％/i,'chart-line'],
 [/目標|策略|goal|target/i,'target'],[/位置|地圖|map|location/i,'map'],
 [/植物|永續|環境|plant|green/i,'plant'],[/教育|學習|school|learn/i,'school'],
 [/創意|靈感|idea/i,'bulb'],[/任務|完成|done|complete/i,'circle-check']
];
export function setComposition(design,composition){
 design.composition=composition;
 if(composition==='icon-grid'){
  for(const [index,item] of design.items.entries()){
   const cue=visualCues.find(([pattern])=>pattern.test(item.label))??visualCues.find(([pattern])=>pattern.test(item.detail));
   const number='tabler-outline/number-'+(index+1);
   item.icon??=cue?'tabler-outline/'+cue[1]:iconNames.has(number)?number:'tabler-outline/circle-dot';
  }
 }
 if(['metrics','bar-chart'].includes(composition)){
  for(const item of design.items){
   const source=item.detail.match(numericDetail);
   if(source&&item.value===undefined)item.value=Number(source[1]);
  }
 }
}
function printedMetric(item){
 const source=item.detail.match(numericDetail);
 if(!source)return String(item.value);
 return Number(source[1])===item.value?item.detail:String(item.value)+source[2];
}
export function editMetric(item,field,text){
 const source=item.detail.match(numericDetail);
 if(field==='value'){
  if(text===''){delete item.value;if(source)item.detail='';}
  else{item.value=Number(text);if(source)item.detail=printedMetric(item);}
 }else{
  item.detail=text;
  const next=text.match(numericDetail);
  if(next)item.value=Number(next[1]);else if(source)delete item.value;
 }
}
// A minus belongs to a number. Only strip an actual list or heading marker.
export const lineMarker=/^\s*(?:(?:[-*]|#{1,6})\s+|•\s*)?/;
export function designSlide(slide,composition='editorial'){
 const body=String(slide.body||'');
 let lines=body.split('\n').map(s=>s.replace(lineMarker, '').trim()).filter(Boolean);
 if(lines.length>24||lines.some(line=>line.length>1000))lines=body.match(/[\s\S]{1,900}/g)||[];
 const items=lines.map(line=>{const parsed=line.match(/^([^：:]{1,120})(?:：\s*|:\s+)([\s\S]*)$/);const match=parsed&&!( /\d$/.test(parsed[1])&&/^\d/.test(parsed[2]) )?parsed:null;return {label:match?match[1]:line.slice(0,120),detail:match?match[2]:line.slice(120)};});
 const result=/** @type {any} */({composition,eyebrow:'',summary:'',items:items.slice(0,24)});
 if(composition==='table'){
  const rows=lines.map(line=>{
   const cells=line.split('|').map(c=>c.trim());
   if(line.startsWith('|')&&line.endsWith('|')&&cells.length>2)return cells.slice(1,-1);
   return cells;
  });
  if(rows.length>1&&rows[0].length>1){result.columns=rows[0].slice(0,8);result.rows=rows.slice(1,21).map(row=>row.slice(0,8));}
 }
 setComposition(result,composition);
 if(slide.design?.image)result.image=slide.design.image;
 return validateDesign(result);
}
/** Keep the plain-text editor and editable design content in sync after a user edit. */
export function updateSlideBody(slide,body){
 if(slide.design?.nativeData){
  if(slide.body!==body)throw new Error('請使用試算表編輯資料。 / Edit the spreadsheet data instead of the generated text.');
  return slide;
 }
 const next={...slide,body};if(!slide.design)return next;
 const previous=slide.design,parsed=designSlide(next,previous.composition);
 next.design={...previous,...parsed,eyebrow:previous.eyebrow,summary:['cover','section'].includes(previous.composition)?body:previous.summary,
  items:parsed.items.map((item,index)=>({...item,...(previous.items[index]?.icon?{icon:previous.items[index].icon}:{})}))};
 if(previous.composition==='table'){next.design.columns=parsed.columns||[];next.design.rows=parsed.rows||[];}
 next.design=validateDesign(next.design);return next;
}
export function wrapText(text,width,size){
 const lines=[];
 const advance=ch=>size*(/[\u2e80-\uffff]/.test(ch)?1:/\s/.test(ch)?.3:/[MW@]/.test(ch)?.96:/[A-Z]/.test(ch)?.75:.60);
 for(const paragraph of String(text).split('\n')){
  if(!paragraph){lines.push('');continue;}
  let line='',used=0;
  // Reserve room for bold Latin fallback faces and wrap at word boundaries.
  // Break a single token only when it cannot fit on an empty line.
  for(const token of paragraph.match(/[A-Za-z0-9'’-]+[.,!?]?|./gsu)||[]){
   const span=token.length===1?advance(token):[...token].reduce((sum,ch)=>sum+advance(ch),0);
   if(used+span>width&&line&&!/^\s$/.test(token)){lines.push(line);line='';used=0;}
   if(span<=width){line+=token;used+=span;continue;}
   for(const ch of token){
    const w=advance(ch);
    if(line&&used+w>width){lines.push(line);line='';used=0;}
    line+=ch;used+=w;
   }
  }
  lines.push(line);
 }
 return lines;
}
function blend(a,b,t){return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');}
const hex=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value||'')?value:fallback;
/** Shared 1280 x 720 scene geometry for the browser, print and PowerPoint. */
/** @param {any} slide @param {any} theme */
export function composeSlide(slide,theme={},index=0,total=1,deckTitle=''){
 const bg=hex(theme.background,'#F5F2EB'),fg=hex(theme.foreground,'#242624'),accent=hex(theme.accent,'#AE392A');
 const brand=theme.brand;
 const muted=brand?fg:blend(bg,fg,.63),lineColor=brand?fg:blend(bg,fg,.18),panel=brand?bg:blend(bg,fg,.055);
 const font=/^[a-zA-Z0-9 ,'-]{1,100}$/.test(theme.font||'')?theme.font:'Georgia';
 const design=slide.design?validateDesign(slide.design):designSlide(slide,({title:'cover',section:'section',quote:'quote',split:'comparison'})[slide.layout]||'editorial');
 const scene={width:1280,height:720,background:bg,composition:design.composition,...(brand?{brand}:{}),nodes:[],source:design,foldedTitle:''};
 const add=(node)=>{node.id=`node-${scene.nodes.length}`;if(node.type!=='text'||node.text)scene.nodes.push(node);return node;};
 const rect=(x,y,w,h,fill=panel,stroke='',radius=0)=>add({type:'rect',x,y,w,h,fill,stroke,radius});
 const line=(x,y,w,h=0,color=lineColor,width=1)=>add({type:'line',x,y,w,h,color,width});
 const text=(content,x,y,w,h,size=24,options=/** @type {any} */({}))=>{
  if(brand){
   const role=options.edit==='title'||options.role==='title'?'titlePt':options.decoration||size<=18&&!options.edit||['eyebrow','footer','summary'].includes(options.edit)&&size<=18?'captionPt':'bodyPt';
   const ink=[accent,bg,fg].includes(options.color)?options.color:fg;
   return add({type:'text',text:String(content),x,y,w,h,bold:false,align:'left',...options,size:brand[role]/.75,font:brand.font,color:ink});
  }
  let fitted=size;const min=options.min||Math.min(size,18);
  while(fitted>min&&wrapText(content,w,fitted).length*fitted*1.25>h)fitted--;
  return add({type:'text',text:String(content),x,y,w,h,size:fitted,font:options.font||'Arial',color:options.color||fg,bold:false,align:'left',...options});
 };
 // Mark generated labels at the source. User data can be an identical number or quote.
 const decoration=(content,x,y,w,h,size,options)=>text(content,x,y,w,h,size,{...options,decoration:true});
 const icon=(name,x,y,w=54,h=54,color=accent,rotation=0,layerId='')=>{if(iconNames.has(name))add({type:'icon',icon:name,x,y,w,h,color:brand?accent:color,rotation,layerId});};
 const items=design.items.length?design.items:designSlide(slide,design.composition).items;
 const composition=design.composition,title=String(slide.title||'');
 // Bind editable text by source position. Values may repeat across cells, titles or decorations.
 const part=(item,key)=>design.items.length?'item.'+items.indexOf(item)+'.'+key:'body';
 const eyebrow=design.eyebrow||(deckTitle!==title?deckTitle:'');
 const footer=()=>{
  line(64,666,1152);
  const height=brand?28:20,counter=brand?128:88,offset=brand?.logo?168:0;
  text(deckTitle===title||deckTitle===eyebrow?'':deckTitle,64+offset,680,(design.footer?650:1138-counter)-offset,height,13,{color:muted});
  if(design.footer)text(design.footer,740,680,448-counter,height,12,{color:accent,align:'right'});
  decoration(String(index+1).padStart(2,'0')+' / '+String(total).padStart(2,'0'),1216-counter,680,counter,height,13,{color:muted,align:'right'});
 };
 const heading=()=>{text(eyebrow,64,42,1100,25,15,{edit:design.eyebrow?'eyebrow':undefined,color:accent,bold:true});text(title,64,90,1152,115,43,{edit:'title',font,bold:true,min:28});};
 if(brand?.master&&!slide.image)add({type:'image',image:brand.master,x:0,y:0,w:1280,h:720,fit:'contain',asset:'brand-master'});
 if(slide.image){
  add({type:'image',image:slide.image,x:0,y:0,w:1280,h:720,fit:'contain'});
  for(const [regionIndex,region] of (slide.regions||[]).entries()){
   const {text:content,x,y,w,h,size,font,color,bold,align}=region;
   if(!content)continue;
   // Find a fitting size without repeatedly laying out the same long string at every point size.
   let lo=4,hi=Math.min(size,Math.max(4,h/1.25));
   const fits=n=>wrapText(content,w,n).length*n*1.25<=h;
   if(fits(hi))lo=hi;
   else while(hi-lo>0.25){
    const mid=(lo+hi)/2;
    if(fits(mid))lo=mid;else hi=mid;
   }
   text(content,x,y,w,h,lo,{regionIndex,role:region.role,font,color,bold,align,min:lo});
  }
 }
 else if(['cover','section'].includes(composition)){
  const art=!brand&&typeof theme.cover==='string'&&/^templates\/assets\/[a-z0-9_-]+\.png$/.test(theme.cover)?theme.cover:null;
  if(brand?.master){
   text(eyebrow,80,122,1080,40,16,{edit:design.eyebrow?'eyebrow':undefined,color:accent,bold:true});
   text(title,80,212,1080,236,64,{edit:'title',bold:true});
   text(design.summary||slide.body||'',80,470,1000,148,24,{edit:design.summary?'summary':'body'});
  }else if(art){
   add({type:'image',image:art,x:0,y:0,w:1280,h:720,fit:'cover'});text(eyebrow,64,64,530,40,16,{edit:design.eyebrow?'eyebrow':undefined,color:accent,bold:true});line(64,130,75,0,accent,3);text(title,64,196,646,245,68,{edit:'title',font,bold:true,min:32});text(design.summary||slide.body||'',68,490,530,140,23,{edit:design.summary?'summary':'body',color:muted,min:18});
  }else if(theme.id==='swiss'||theme.id==='bauhaus'){
   rect(0,0,18,720,accent);text(eyebrow,64,52,850,34,19,{edit:design.eyebrow?'eyebrow':undefined,color:accent,bold:true});rect(952,0,328,720,accent);add({type:'ellipse',x:990,y:235,w:220,h:220,fill:bg,stroke:''});decoration(String(index+1).padStart(2,'0'),980,265,240,150,110,{color:accent,bold:true,align:'center'});text(title,64,220,820,240,68,{edit:'title',font,bold:true,min:34});text(design.summary||slide.body||'',68,483,810,126,25,{edit:design.summary?'summary':'body',color:muted,min:18});
  }else if(['deco','atlas','forest'].includes(theme.id)){
   rect(42,42,1196,602,'none',accent);line(92,122,95,0,accent,3);text(eyebrow,92,154,1080,40,18,{edit:design.eyebrow?'eyebrow':undefined,color:accent});text(title,92,240,1096,190,72,{edit:'title',font,bold:true,min:36});text(design.summary||slide.body||'',96,481,1020,110,26,{edit:design.summary?'summary':'body',color:muted,min:18});
  }else {
   line(64,76,1152,0,accent,2);text(eyebrow,64,99,1000,30,16,{edit:design.eyebrow?'eyebrow':undefined,color:accent,bold:true});if(!slide.photo){rect(1008,175,208,370,panel);line(1032,200,160,0,accent,3);decoration(String(index+1).padStart(2,'0'),1032,242,160,145,103,{font,color:accent});}text(title,64,220,860,240,68,{edit:'title',font,bold:true,min:34});text(design.summary||slide.body||'',68,483,810,126,25,{edit:design.summary?'summary':'body',color:muted,min:18});
  }
  footer();
 }else if(composition==='quote'){
  heading();decoration('“',64,232,100,140,96,{font,color:accent});text(slide.body||design.summary,180,252,1000,300,42,{edit:slide.body?'body':'summary',font,min:24});text(design.caption||'',180,583,960,36,20,{edit:'caption',color:muted});footer();
 }else{
  // Local outlines often promote the first source sentence to a headline.
  // Render that sentence once. Preserve every item in the editable model.
  const paired=['icon-grid','comparison'].includes(composition)&&items[0]?.label===title&&!items[0].detail&&items.length<=3;
  const repeat=composition==='editorial'&&items[0]?.label===title&&!items[0].detail;
  if(paired||repeat)scene.foldedTitle=title;
  const leads=repeat?items.slice(1):items;
  if(repeat&&leads.length===0){
   text(eyebrow,64,64,1100,32,18,{edit:design.eyebrow?'eyebrow':undefined,color:accent,bold:true});
   line(64,176,92,0,accent,4);
   text(title,64,238,1090,325,72,{edit:'title',font,bold:true,min:30});
  }else if(paired){
   text(eyebrow,64,54,1100,36,22,{edit:design.eyebrow?'eyebrow':undefined,color:accent,bold:true});
  }else heading();
  const dataStart=scene.nodes.length;
  const count=Math.max(1,items.length);
  if(composition==='editorial'){
   if(leads.length===1){
    const lead=leads[0];
    line(64,240,1152,0,accent,2);
    text(lead.label,64,288,1090,146,46,{edit:part(lead,'label'),font,bold:true,min:24});
    text(lead.detail,64,448,1090,152,29,{edit:part(lead,'detail'),color:muted,min:18});
   }else if(!repeat||leads.length){
   const first=leads[0];rect(64,244,4,350,accent);const lead=text(first?.label||design.summary||'',91,244,390,205,37,{edit:first?.label?part(first,'label'):'summary',font,bold:true,min:24});const detailY=244+Math.min(205,wrapText(lead.text,390,lead.size).length*lead.size*1.25)+28;text(first?.detail||'',91,detailY,390,610-detailY,23,{edit:part(first,'detail'),color:muted});
   const rest=leads.slice(1),rh=Math.min(125,360/Math.max(1,rest.length));
   rest.forEach((item,i)=>{
    const y=244+i*rh,gap=Math.min(14,rh*.1);
    line(550,y,666);
    // The lead is unnumbered. Let supporting copy use its full column and
    // reclaim the second line when there is no separate detail.
    text(item.label,550,y+gap,666,item.detail?rh*.5-gap:rh-2*gap,item.detail?26:30,{edit:part(item,'label'),bold:true,min:18});
    if(item.detail)text(item.detail,550,y+rh*.5,666,rh*.45,21,{edit:part(item,'detail'),color:muted,min:16});
   });
   }
  }else if(['comparison','icon-grid','metrics'].includes(composition)){
   if(paired){
    const column=1152/count;
    items.forEach((item,i)=>{
     const x=64+i*column,w=column-38;
     line(x,156,w,0,i===0?accent:lineColor,3);
     if(item.icon)icon(item.icon,x,210,100,100);
     else decoration(String(i+1).padStart(2,'0'),x,201,w,108,74,{font,color:accent});
     text(item.label,x,350,w,140,count===1?62:42,{edit:part(item,'label'),font,bold:true,min:23});
     text(item.detail,x,506,w,112,24,{edit:part(item,'detail'),color:muted,min:16});
    });
   }else{
   const columns=composition==='comparison'?2:Math.min(count,3),rows=Math.ceil(count/columns),cw=1152/columns,rh=385/rows;
   items.forEach((item,i)=>{const x=64+(i%columns)*cw,y=238+Math.floor(i/columns)*rh,w=cw-28;line(x,y,w,0,i%columns===0?accent:lineColor,i%columns===0?3:1);
    if(composition==='metrics'&&item.value!==undefined){
     text(item.label,x,y+rh*.48,w,rh*.22,25,{edit:part(item,'label'),bold:true,min:18});
     text(printedMetric(item),x,y+22,w,rh*.4,68,{edit:part(item,'value'),font,bold:true,color:accent,min:28});
     if(!numericDetail.test(item.detail))text(item.detail,x,y+rh*.73,w,rh*.2,19,{edit:part(item,'detail'),color:muted,min:16});
    }
    else {if(item.icon)icon(item.icon,x,y+22,48,48);const top=item.icon?86:24;const label=text(item.label,x,y+top,w,Math.max(30,rh*.38),31,{edit:part(item,'label'),font,bold:true,min:18});const detailY=top+Math.min(label.h,wrapText(label.text,w,label.size).length*label.size*1.25)+24;text(item.detail,x,y+detailY,w,Math.max(20,rh-detailY-12),22,{edit:part(item,'detail'),color:muted,min:16});}
   });
   }
  }else if(composition==='process'){
   const cw=1152/count;items.forEach((item,i)=>{const x=64+i*cw;if(i<count-1)line(x+35,286,cw-15,0,lineColor,2);add({type:'ellipse',x,y:256,w:60,h:60,fill:accent,stroke:''});decoration(String(i+1),x,269,60,34,24,{color:bg,bold:true,align:'center'});if(item.icon)icon(item.icon,x+4,345,48,48);text(item.label,x,407,cw-28,80,28,{edit:part(item,'label'),bold:true,min:18});text(item.detail,x,505,cw-28,127,21,{edit:part(item,'detail'),color:muted,min:16});});
  }else if(composition==='timeline'){
   const rh=380/count;line(285,244,0,Math.max(0,(count-1)*rh),lineColor,2);items.forEach((item,i)=>{const y=238+i*rh;add({type:'ellipse',x:277,y:y+9,w:16,h:16,fill:accent,stroke:''});text(item.label,64,y,190,rh-8,25,{edit:part(item,'label'),font,bold:true,min:17});text(item.detail,326,y,860,rh-8,25,{edit:part(item,'detail'),min:17});});
  }else if(composition==='bar-chart'){
   const valid=items.filter(item=>typeof item.value==='number');
   if(valid.length){const min=Math.min(0,...valid.map(item=>item.value)),max=Math.max(0,...valid.map(item=>item.value)),range=max-min||1,zero=344+760*(-min)/range,rh=358/valid.length;line(zero,245,0,358,lineColor,1);
    valid.forEach((item,i)=>{const y=246+i*rh,end=344+760*(item.value-min)/range;text(item.label,64,y,250,rh-4,22,{edit:part(item,'label'),min:16});rect(Math.min(zero,end),y+7,Math.abs(end-zero),Math.min(36,rh-12),accent);text(printedMetric(item),1120,y,96,rh-4,22,{edit:part(item,'value'),bold:true,align:'right',min:16});});
   }else text('請輸入有來源的數值／Add source values',64,280,1100,100,28,{color:muted});
  }else if(composition==='table'){
   const columns=design.columns?.length?design.columns:['項目 / Item','說明 / Detail'],rows=design.rows?.length?design.rows:items.map(item=>[item.label,item.detail]),cw=1152/columns.length,rh=Math.min(62,380/(rows.length+1));
   rect(64,238,1152,rh,fg);columns.forEach((label,i)=>text(label,78+i*cw,246,cw-28,rh-12,23,{edit:design.columns?.length?'column.'+i:undefined,color:bg,bold:true,min:15}));rows.forEach((row,r)=>{const y=238+(r+1)*rh;if(r%2===0)rect(64,y,1152,rh,panel);line(64,y+rh,1152);row.forEach((cell,c)=>text(cell,78+c*cw,y+8,cw-28,rh-12,21,{edit:design.rows?.length?'cell.'+r+'.'+c:part(items[r],c===0?'label':'detail'),min:14}));});
  }else if(composition==='image'){
   const {x,y,w,h,copyX,copyY,copyW,copyH}=pictureLayouts[design.pictureLayout||'left'];
   if(design.image)add({type:'image',image:design.image,x,y,w,h,fit:'contain'});
   else {rect(x,y,w,h,panel);text('加入你的圖片／Add your image',x+16,y+h/2-24,w-32,64,22,{color:muted,align:'center'});}
   text(design.summary||items.map(item=>[item.label,item.detail].filter(Boolean).join('：')).join('\n\n'),copyX,copyY,copyW,copyH,25,{edit:design.summary?'summary':'body',min:17});
   text(design.caption||'',copyX,copyY+copyH+12,copyW,58,17,{edit:'caption',color:muted,min:14});
  }else if(composition==='cycle'||composition==='hub'){
   const cx=325,cy=439,r=143,n=items.length,points=items.map((item,i)=>({item,x:cx+Math.cos(-Math.PI/2+i*Math.PI*2/n)*r,y:cy+Math.sin(-Math.PI/2+i*Math.PI*2/n)*r}));
   if(composition==='hub'){points.forEach(p=>add({type:'line',x:Math.min(cx,p.x),y:Math.min(cy,p.y),w:Math.abs(p.x-cx),h:Math.abs(p.y-cy),color:lineColor,width:2,flip:(p.x<cx)!==(p.y<cy)}));add({type:'ellipse',x:265,y:379,w:120,h:120,fill:accent,stroke:''});text('主題',275,418,100,42,23,{color:bg,align:'center',min:18});}
   else add({type:'ellipse',x:182,y:296,w:286,h:286,fill:'none',stroke:lineColor,strokeWidth:2});
   points.forEach((p,i)=>{add({type:'ellipse',x:p.x-27,y:p.y-27,w:54,h:54,fill:bg,stroke:accent,strokeWidth:2});decoration(String(i+1),p.x-27,p.y-17,54,36,25,{color:accent,bold:true,align:'center'});});
   const rh=376/Math.max(1,n);
   items.forEach((item,i)=>{const y=244+i*rh;line(626,y,590);decoration(String(i+1).padStart(2,'0'),626,y+15,50,30,18,{color:accent});text(item.label,698,y+12,510,rh*.42,25,{edit:part(item,'label'),bold:true,min:18});text(item.detail,698,y+rh*.46,510,rh*.45,22,{edit:part(item,'detail'),color:muted,min:16});});

  }
  if(design.nativeData){
   for(let i=dataStart;i<scene.nodes.length;i++)scene.nodes[i].dataObject=i===dataStart?composition:'part';
  }
  if(design.summary&&composition!=='image')text(design.summary,64,632,1152,25,16,{edit:'summary',color:muted,min:14});footer();
 }
 for(const item of slide.icons||[])icon(item.icon,item.x*12.8,item.y*7.2,item.w*12.8,item.h*7.2,item.color,item.rotation||0,item.id);
 if(slide.photo)add({...slide.photo,type:'image',fit:'contain',asset:'photo'});
 if(brand?.logo)add({type:'image',image:brand.logo,x:64,y:671,w:150,h:42,fit:'contain',asset:'brand-logo'});
 return scene;
}
export function reviewDesign(value){
 const scene=value.nodes?value:composeSlide(value),issues=[];
 const report=(code,message,severity='error')=>issues.push({code,message,severity});
 for(const node of scene.nodes){
  if(node.x<0||node.y<0||node.w<0||node.h<0||node.x+node.w>1280.1||node.y+node.h>720.1)report('bounds',`${node.id} is outside the slide`);
  if(node.type==='text'&&wrapText(node.text,node.w,node.size).length*node.size*1.25>node.h+2)report('text-overflow',`${node.id}: text needs more space or a different layout`);
  if(node.type==='text'&&/lorem ipsum|insert (?:text|title)|subtitle \(optional\)/i.test(node.text))report('placeholder',`${node.id}: replace template placeholder text`);
 }
 if(scene.composition==='bar-chart'&&scene.source.items.some(item=>item.value===undefined))report('chart-data','Every bar requires an explicit numeric value from source material');
 if(scene.composition==='image'&&!scene.source.image)report('image-missing','Add an actual source image before finalizing this image composition');
 return {pass:issues.every(i=>i.severity!=='error'),issues};
}

// Compare occurrences in both directions. A repeated label, asset or figure
// elsewhere on the page must not stand in for one that the new layout lost.
export function sameProofContent(before,after){
 const balance=new Map();
 function count(scene,delta){
  const add=key=>balance.set(key,(balance.get(key)||0)+delta);
  const text=value=>{for(const line of value.split('\n'))if(line)add('text:'+line);};
  // Some layouts show a title and an identical first item as one headline.
  if(scene.foldedTitle)text(scene.foldedTitle);
  for(const node of scene.nodes){
   if(node.type==='text'&&!node.decoration)text(node.text);
   if(node.type==='image')add('image:'+node.image);
   if(node.type==='icon')add('icon:'+node.icon);
  }
 }
 count(before,1);count(after,-1);
 return [...balance.values()].every(n=>n===0);
}
