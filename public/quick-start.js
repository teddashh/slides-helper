import {brandTheme} from './core/brand.js';
import {brandChoices} from './brand.js';
import {approveOutline,adoptWorkflow,startWorkflow} from './core/workflow.js';
import {createDeck,createSlide} from './core/deck.js';
import {sheetDesign} from './core/sheet.js';
import {dataBody} from './core/design.js';
import {themeName,renderSlide} from './render.js';

// Questions are private writing aids. Only answered sections enter the brief.
const prompts={
 project_report:[['完成進度','Progress','這週完成了什麼？','What did you finish?'],['目前卡點','Blockers','哪裡需要協助？','Where do you need help?'],['下一步','Next steps','下一步要做什麼？','What will you do next?']],
 proposal:[['現況','Problem','誰遇到了什麼困難？','Who has a problem, and why?'],['提案','Proposal','你建議怎麼解決？','What do you recommend?'],['需要的決定','Decision','希望聽眾做什麼決定？','What decision do you need?']],
 training:[['學習目標','Learning goal','學完可以做什麼？','What will learners do?'],['操作步驟','Steps','要怎麼做？','How does it work?'],['練習','Practice','如何讓大家練習？','How will they practice?']]
};
const examples=[
 '週末，誰回來讀書？\n## 本月回訪變化\n河畔：25%\n松林：12.5%\n港邊：-10%\n## 下一步\n現場觀察：比較早上與下午的人次\n訪談讀者：了解借書時段需求\n追蹤成效：四週後再比較',
 'Who came back to read?\n## Change in repeat visits\nRiver: 25%\nPine: 12.5%\nHarbor: -10%\n## Next steps\nObserve: Compare mornings and afternoons\nAsk: Learn when people prefer to visit\nReview: Check counts again in four weeks'
];

export function setupQuickStart({themes,getLibrary,namespace,getLanguage,start,notify}){
 const get=id=>/** @type {any} */(document.getElementById('quick-'+id));
 const input=get('text'),theme=get('theme'),purpose=get('purpose'),format=get('format'),points=get('points');
 const preview=get('preview'),status=get('status'),create=get('create'),outline=get('outline');
 const previous=get('prev'),next=get('next'),sample=get('example'),clear=get('clear');
 const tr=(zh,en)=>getLanguage()==='zh'?zh:en;
 const storage=namespace+'.quick.v1';
 let brands=new Map();
 let page=0,timer,plan,draft,restored,warning=false;
 try{restored=JSON.parse(sessionStorage.getItem(storage)||'null');}catch{/* The composer also works without storage. */}
 input.value=typeof restored?.text==='string'?restored.text:'';
 let answers=Array.from({length:3},(_,i)=>typeof restored?.answers?.[i]==='string'?restored.answers[i]:'');
 // A later input invalidates the earlier write's right to clear these notes.
 let submitted=null;
 let formatPinned=restored?.formatPinned===true;
 function remember(){
  submitted=null;
  try{
   if(!input.value&&!answers.some(Boolean))sessionStorage.removeItem(storage);
   else sessionStorage.setItem(storage,JSON.stringify({text:input.value,answers,theme:theme.value,purpose:purpose.value,format:format.value,formatPinned}));
  }catch{
   if(!warning)notify(tr('無法暫存輸入，請保留一份原文。','Cannot save this input. Keep a copy of your notes.'));
   warning=true;
  }
 }
 function showFields(){
  points.replaceChildren();points.dataset.purpose=purpose.value;
  for(const [i,row] of (prompts[purpose.value]||[]).entries()){
   const label=document.createElement('label'),field=document.createElement('input');
   field.value=answers[i];field.placeholder=tr(row[2],row[3]);
   field.oninput=()=>{answers[i]=field.value;queue();};
   label.append(tr(row[0],row[1]),field);points.append(label);
  }
 }
 function readBrief(mode=purpose.value){
  const sections=[input.value.trim()];
  const lang=/\p{Script=Han}/u.test([input.value,...answers].join(''))?0:1;
  for(const [i,row] of (prompts[mode]||[]).entries()){
   if(answers[i].trim())sections.push('## '+row[lang],answers[i].trim());
  }
  return sections.join('\n');
 }
 function showPage(){
  const total=draft.slides.length;
  page=Math.min(Math.max(0,page),total-1);
  renderSlide(preview,draft.slides[page],brandTheme(themes.find(t=>t.id===draft.theme),draft.brand),page,total,draft.title);
  get('counter').textContent=(page+1)+' / '+total;
  previous.disabled=!page;next.disabled=page===total-1;
 }
 function refresh(detect=false){
  clearTimeout(timer);timer=undefined;
  const raw=input.value,empty=!raw.trim();
  const range=raw.length<=16000&&purpose.value==='general'&&(()=>{
   const [first,second]=raw.split('\n',2);
   return second!==undefined&&(first.includes('\t')||[first,second].every(row=>{
    const comma=row.indexOf(',',1);
    return comma>0&&comma<row.length-1;
   }));
  })();
  format.hidden=!range;
  if(!range){format.value='text';formatPinned=false;}
  else if(detect&&!formatPinned){
   try{sheetDesign(raw,'bar-chart');format.value='bar-chart';}
   catch{format.value=raw.includes('\t')?'table':'text';}
  }
  const sheet=format.value!=='text';
  sample.hidden=Boolean(input.value||answers.some(Boolean));clear.hidden=!sample.hidden;
  create.disabled=outline.disabled=true;outline.hidden=sheet;
  status.removeAttribute('data-error');plan=draft=null;
  try{
   if(raw.length>20000)throw new Error(tr('請將長文分成每份 20,000 字以內的素材。','Split the text into sources of at most 20,000 characters.'));
   if(empty&&answers.some(a=>a.trim()))throw new Error(tr('已保留回答，請在上方補上主題。','Answers saved here. Add a topic above.'));
   const brief=empty?tr(...examples):readBrief();
   const brand=brands.get(theme.value),style=brand?.theme||theme.value;
   if(sheet){
    const design=sheetDesign(raw,format.value,true,tr);
    const title=design.columns.join(' · ').slice(0,180);
    const deck=createDeck(title,style);if(brand)deck.brand=brand;
    deck.slides=[{...createSlide(title),body:dataBody(design),design}];
    draft=adoptWorkflow(deck);
   }else{
    if(brief.length>6000)throw new Error(tr('內容超過 6,000 字，請從「加入素材」分批加入。','More than 6,000 characters. Use Add sources to add separate documents.'));
    plan=startWorkflow({brief,purpose:purpose.value,targetLength:0},style);
    if(brand)plan.brand=brand;
    draft=approveOutline(plan);
   }
   showPage();
   const count=draft.slides.length;
   status.textContent=empty?tr('目前顯示範例。輸入內容後即時預覽。','Example preview. Type to see your own slides.'):
    sheet?tr('已辨識試算表，可在 PowerPoint 編輯資料。','Spreadsheet detected. Edit the data in PowerPoint.'):
    count===1&&purpose.value==='general'?tr('已排成單頁。換行補充重點，或選擇用途取得寫作提示。','One slide. Add lines or choose a purpose for writing prompts.'):
    tr('已排成 '+count+' 頁，可先檢查大綱。',count+' slides. You can review the outline first.');
   create.disabled=outline.disabled=empty;
  }catch(error){
   draft=plan=null;preview.replaceChildren();get('counter').textContent='—';
   previous.disabled=next.disabled=true;
   status.dataset.error='true';status.textContent=error.message;
  }
 }
 function queue(){
  clearTimeout(timer);create.disabled=outline.disabled=!input.value.trim();
  remember();timer=setTimeout(()=>refresh(true),140);
 }
 function reset(){
  page=0;input.value='';answers=['','',''];purpose.value='general';format.value='text';showFields();refresh();remember();
 }
 function begin(outlineOnly){
  if(timer)refresh(true);
  if(!input.value.trim()){input.focus();return;}
  const target=outlineOnly?plan:draft;
  if(target&&start(target,outlineOnly?0:page))submitted=target.id;
 }
 input.oninput=()=>{page=0;queue();};
 input.onkeydown=event=>{
  if(!event.isComposing&&event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();begin(false);}
 };
 previous.onclick=()=>{page--;showPage();};next.onclick=()=>{page++;showPage();};
 sample.onclick=()=>{input.value=tr(...examples);purpose.value='general';showFields();refresh();remember();input.focus();};
 clear.onclick=()=>{reset();input.focus();};
 purpose.onchange=()=>{
  if(answers.some(a=>a.trim())){
   // Never discard a typed answer or reinterpret it as an answer to a different question.
   input.value=readBrief(points.dataset.purpose);
   answers=['','',''];
  }
  showFields();refresh(true);remember();
 };
 theme.onchange=()=>{refresh(Boolean(timer));remember();};
 format.onchange=()=>{formatPinned=true;refresh();remember();};
 create.onclick=()=>begin(false);outline.onclick=()=>begin(true);
 function translate(){
  const selected=theme.value||restored?.theme||'botanical',mode=purpose.value||restored?.purpose,kind=format.value||restored?.format;
  theme.replaceChildren(...themes.map(t=>new Option(themeName(t,getLanguage()),t.id)));
  brands=brandChoices(theme,getLibrary(),getLanguage());
  theme.value=brands.has(selected)||themes.some(t=>t.id===selected)?selected:themes[0].id;
  theme.ariaLabel=tr('簡報風格','Slide theme');
  input.ariaLabel=tr('主題、筆記或試算表','Topic, notes or spreadsheet');
  input.placeholder=tr('例如：門市每週進度\n完成兩家門市試營運\n尖峰時段排隊超過十分鐘\n下週加開自助取貨櫃檯','For example, weekly store update\nTwo stores opened\nPeak waits exceed ten minutes\nTest self-service pickup next week');
  purpose.ariaLabel=tr('簡報用途','Presentation purpose');
  purpose.replaceChildren(...[['general','選用途，跟著寫','Choose writing prompts'],['project_report','工作進度','Progress report'],['proposal','提案','Proposal'],['training','教學','Training']].map(([v,z,e])=>new Option(tr(z,e),v)));
  if(Object.hasOwn(prompts,mode))purpose.value=mode;
  format.ariaLabel=tr('資料格式','Data format');
  format.replaceChildren(new Option(tr('橫條圖','Bar chart'),'bar-chart'),new Option(tr('表格','Table'),'table'),new Option(tr('文字','Text'),'text'));
  if(['table','text','bar-chart'].includes(kind))format.value=kind;
  previous.ariaLabel=tr('上一頁','Previous slide');next.ariaLabel=tr('下一頁','Next slide');
  sample.textContent=tr('試用範例','Try an example');clear.textContent=tr('清空','Clear');
  create.textContent=tr('編輯簡報 →','Edit slides →');outline.textContent=tr('先看大綱','Review outline');
  showFields();refresh(!formatPinned);
  restored=null;
 }
 function material(){
  if(timer)refresh(true);
  if(!input.value.trim()||format.value!=='text')return null;
  const brief=readBrief();
  const brand=brands.get(theme.value);
  const value={purpose:purpose.value,theme:brand?.theme||theme.value,brandSource:brand?theme.value:'',targetLength:0};
  if(brief.length<=6000)return {...value,brief};
  if(brief.length>20000)throw new Error(tr('一次最多匯入 20,000 字，請先分段。','Split notes into sources of up to 20,000 characters.'));
  return {...value,brief:'',sources:[{id:crypto.randomUUID(),title:brief.split('\n')[0].slice(0,80),priority:'must',text:brief}]};
 }
 function saved(id){
  if(submitted===id)reset();
 }
 return {translate,material,reset,saved};
}
