import {brandChoices} from './brand.js';
import {compareLayouts} from './layout-dialog.js';
import {layoutTemplate} from './core/personal-layouts.js';
import {editData} from './sheet-dialog.js';
import {studioText} from './studio-text.js';
import {regionEditor} from './regions.js';
import {openRevisionDialog} from './revision-dialog.js';
import {planReferences,studyPages,storyboardPages} from './core/direction.js';
import {generationEvents} from './generation.js';
import {packOutlinePoints,completeOutlinePoints,syncItemText,revisePlannedSlide,adoptWorkflow,replaceWorkflowSlides,startWorkflow,selectProposal,chooseDirection,updateOutline,approveOutline,deliveryReports,reviewDeck,redesignSlide,saveSlideVersion,restoreSlideVersion,finalizeWorkflow,reopenWorkflow,getLanguageVariant,setLanguageVariant,availableLayouts,recordWorkflowFailure,resumeWorkflow} from './core/workflow.js';
import {fileSources,longText,excerpt} from './source-files.js';
import {WORKFLOW_LIMITS,validateInput} from './core/workflow-schema.js';
import {lineMarker,dataBody,supportsNativeData,compositionLabel,setComposition,editMetric,COMPOSITIONS,updateSlideBody} from './core/design.js';
import {setupNotebooks} from './notebooks-ui.js';
import {captureSlide,captureStoryboard} from './studio-tools.js';
import {renderSlide,themeName} from './render.js';
const make=(tag,text='',className='')=>{const n=/** @type {any} */(document.createElement(tag));n.textContent=text;n.className=className;return n;};
const clone=value=>structuredClone(value);
export function setupWorkflow({editBrand,editPhoto,pageHistory,quickStart,openExport,getLibrary,download,getExamples,canRender,briefStore,getThemes,selectSlide,onFinalized,externalServices=true,notebooksEnabled=externalServices,getDeck,getSelected,getTheme,getLanguage,commit,notify,available,iconUI}){
 const panel=make('section','','workflow');panel.id='workflow';panel.hidden=true;document.getElementById('main').append(panel);
 const tr=(zh,en)=>getLanguage()==='zh'?zh:en;
 let planId=null,creating=false,saveDraft=null,draftTimer=0;
 function queueEdit(save){
  saveDraft=save;
  clearTimeout(draftTimer);
  draftTimer=window.setTimeout(()=>{
   try{flushEdits();}catch(error){notify(error.message);}
  },350);
 }
 let exportController=null,materialController=null,notebookPanel=null;
 let sources=[],busy=false,controller=null,view='material',active=false,referenceImage='',key='';
 const field=(label,value='',kind='input')=>{const wrap=make('label'),input=make(kind);wrap.append(make('span',label),input);input.value=value;if(kind==='textarea')input.rows=4;return {wrap,input};};
 const button=(label,fn,className='')=>{const b=make('button',label,className);b.type='button';b.addEventListener('click',()=>{try{const r=fn();if(r?.catch)r.catch(e=>notify(e.message));}catch(e){notify(e.message);}});return b;};
 let submitted=null;
 function saved(id){
  if(submitted?.id!==id)return;
  if(!creating&&submitted.material===briefStore.read())briefStore.write(null);
  submitted=null;
 }
 function accept(next){
  commit(next);
  if(creating)submitted={id:next.id,material:briefStore.read()};
  creating=false;
 }
 function apply(next){accept(next);render();}
 function close(){
  flushEdits();
  key='';referenceImage='';
  for(const input of panel.querySelectorAll('input[type=password]'))input.value='';
  iconUI.mount();notebookPanel?.dispose();notebookPanel=null;exportController?.abort();materialController?.abort();controller?.abort();active=false;panel.hidden=true;document.getElementById('editor').hidden=!getDeck();document.getElementById('library').hidden=Boolean(getDeck());}
 function open(fresh=false,reviewOnly=false){if(!fresh&&!reviewOnly&&getDeck()&&!getDeck().workflow)commit(adoptWorkflow(getDeck()));creating=fresh;planId=null;referenceImage='';sources=clone((fresh?briefStore.read()?.sources:getDeck()?.workflow?.input.sources)||[]);designIndex=getSelected();active=true;panel.hidden=false;document.getElementById('editor').hidden=true;document.getElementById('library').hidden=true;view=reviewOnly?'review':fresh?'material':getDeck()?.workflow?.stage==='outline'?'outline':getDeck()?.workflow?'design':'material';render();}
 const launch=button(tr('加入素材與設定','Add sources & settings'),()=>{
  const quick=quickStart(),notes=quick.material();
  if(notes){
   if(briefStore.start(notes))quick.reset();
   else notify(tr('先接續未完成的草稿。首頁筆記仍保留。','Resuming your existing draft. Your new notes are still on the home screen.'));
  }
  open(true);window.scrollTo(0,0);
 },'primary');launch.id='workflow-start';document.querySelector('.intro-actions').prepend(launch);
 const resume=button(tr('設計流程','Design workflow'),open);resume.id='workflow-resume';document.querySelector('.editor-actions').prepend(resume);
 function openData(){
  flushEdits();
  editData({make,field,tr,getDeck,getTheme,index:designIndex,apply:(next,page)=>{designIndex=page;apply(next);}});
 }
 const editSheet=button(tr('編輯試算表資料','Edit spreadsheet data'),()=>{open();openData();});
 editSheet.id='edit-data';editSheet.hidden=true;
 document.getElementById('slide-body').closest('label').after(editSheet);
 function flushEdits(){
  clearTimeout(draftTimer);
  if (!saveDraft) return;
  const next=saveDraft();
  saveDraft=null;
  if(next)commit(next);
 }
 function header(){
  const top=make('div','','workflow-heading');top.append(make('div',tr('簡報設計工作室','Presentation design studio'),'workflow-title'),button(creating||getDeck()?.workflow?.stage==='outline'?tr('回到簡報庫','Back to library'):tr('返回編輯器','Back to editor'),()=>{close();if(getDeck()?.workflow?.stage==='outline')document.getElementById('back').click();},'quiet'));panel.append(top);
  if(view==='review'&&!getDeck()?.workflow)return;
  const nav=make('nav','','workflow-steps');nav.ariaLabel=tr('設計步驟','Design steps');
  for(const [id,zh,en] of [['material','1 素材與目標','1 Material & brief'],['outline','2 大綱與提案','2 Outline & proposals'],['design','3 逐頁設計','3 Slide design'],['review','4 審查與交付','4 Review & deliver']]){
   const b=button(tr(zh,en),()=>{flushEdits();if(view==='design'&&id==='outline')planId=getDeck().slides[designIndex]?.id;view=id;render();},id===view?'active':'');b.disabled=busy||(getDeck()?.workflow?.stage==='ready'&&!creating&&['outline','material'].includes(id))||(id!=='material'&&(creating||!getDeck()?.workflow))||(id==='design'||id==='review')&&getDeck()?.workflow?.stage==='outline';b.setAttribute('aria-current',id===view?'step':'false');nav.append(b);
  }panel.append(nav);
  const failure=getDeck()?.workflow?.failure;if(failure){const notice=make('div','','stage-failure');notice.append(make('p',failure.message),button(tr('從保留的進度繼續','Resume saved progress'),()=>apply(resumeWorkflow(getDeck()))));panel.append(notice);}
  const log=getDeck()?.workflow?.log;if(log?.length){const details=make('details','','workflow-log');details.append(make('summary',tr('處理紀錄','Workflow activity')));for(const row of log.slice(-12))details.append(make('p',`${row.stage} · ${row.message}`));panel.append(details);}
 }
 async function imageFile(file){
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>2*1024*1024)throw new Error(tr('圖片須為 2 MiB 以下的 PNG／JPEG。','Use a PNG or JPEG under 2 MiB.'));
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Image could not be read'));reader.readAsDataURL(file);});
 }
 function sourceList(host){
  host.replaceChildren();
  sources.forEach((s,i)=>{
   const row=make('div','','source-row');row.append(make('strong',s.title));const priority=make('select');priority.ariaLabel=tr('資料優先級','Source priority');
   for(const [v,label] of [['must',tr('必須保留','Must include')],['reference',tr('參考','Reference')]]){const o=make('option',label);o.value=v;priority.append(o);}priority.value=s.priority;priority.onchange=()=>{s.priority=priority.value;};
   row.append(priority,make('span',s.image?tr('原圖保留','Original image'):tr(`${s.text.length} 字元`,`${s.text.length} characters`)),button(tr('移除','Remove'),()=>{sources.splice(i,1);sourceList(host);host.dispatchEvent(new Event('input'));},'quiet'));
   if(s.image){const img=make('img');img.src=s.image;img.alt=s.title;row.prepend(img);}host.append(row);
   if(s.text){
    const preview=make('details'),read=make('textarea');
    read.value=s.text;read.readOnly=true;read.rows=5;read.ariaLabel=s.title;
    preview.append(make('summary',tr('核對原文','Preview source text')),read);host.append(preview);
   }
  });
 }
 function materialView(){
  const input=(creating?briefStore.read():getDeck()?.workflow?.input)||{};
  if(creating){
   const head=make('div','','brief-status');
   const clear=button(tr('清除這份素材草稿','Discard material draft'),()=>{
    briefStore.write(null);sources=[];render();
   },'quiet');
   clear.id='brief-discard';
   head.append(make('span',tr('未完成的素材保留在這個瀏覽器，建立大綱後移入簡報。','Unfinished material stays in this browser until you create the outline.'),'small'),clear);
   const chooser=make('select');
   chooser.id='brief-resume';
   chooser.ariaLabel=tr('開啟其他素材草稿','Resume another material draft');
   briefStore.alternatives().then(rows=>{
    if(!rows.length||!head.isConnected)return;
    const initial=make('option',chooser.ariaLabel);initial.value='';chooser.append(initial);
    for(const row of rows){
     const option=make('option',row.title||new Date(row.at).toLocaleString());
     option.value=row.id;chooser.append(option);
    }
    head.insertBefore(chooser,clear);
   }).catch(error=>notify(error.message));
   chooser.onchange=async()=>{
    if(!chooser.value)return;
    chooser.disabled=true;
    try{
     flushEdits();
     const ok=await briefStore.resume(chooser.value,()=>head.isConnected&&active&&!saveDraft&&!materialController);
     if(ok){sources=clone(briefStore.read().sources||[]);render();}
     else notify(tr('草稿已變動，請重新開啟。','The draft changed. Reopen the material list.'));
    }catch(error){notify(error.message);}
    finally{chooser.value='';chooser.disabled=false;}
   };
   panel.append(head);
  }
  const form=make('div','','brief-grid');
  const brief=field(tr('主題與重點','Topic and key points'),input.brief||'','textarea');brief.input.id='brief-text';brief.input.maxLength=6000;brief.input.placeholder=tr('第一行寫主題，接著列出重點。也可在下方加入檔案。','Start with a title, then add your points or upload files below.');
  const audience=field(tr('對誰簡報？','Audience'),input.audience||'');audience.input.id='brief-audience';
  const purpose=field(tr('簡報類型','Presentation purpose'),input.purpose||'general','select');
  for(const [id,zh,en] of [['general','一般簡報','General'],['proposal','提案','Proposal'],['research','研究報告','Research'],['training','教學訓練','Training'],['project_report','專案報告','Project report'],['strategy','策略規劃','Strategy'],['executive_report','決策簡報','Executive report'],['monthly_report','月報','Monthly report'],['quarterly_report','季報','Quarterly report'],['case_study','案例研究','Case study'],['instruction','操作指引','Instructions'],['manual','手冊','Manual'],['townhall','全員會議','Town hall'],['product_launch','產品發表','Product launch'],['board_deck','董事會報告','Board deck']]){const o=make('option',tr(zh,en));o.value=id;purpose.input.append(o);}purpose.input.value=input.purpose||'general';purpose.input.id='brief-purpose';
  const length=field(tr('自訂頁數','Slide count'),String(input.lengthMode==='auto'?0:input.targetLength||0));length.input.type='number';length.input.min='0';length.input.max='30';length.input.id='brief-length';
  const language=field(tr('內容語言','Content language'),input.language||'auto','select');for(const [v,l] of [['auto',tr('沿用素材語言','Source language')],['zh','繁體中文'],['en','English'],['both',tr('英文＋繁中兩份','English + Traditional Chinese')]]){const o=make('option',l);o.value=v;language.input.append(o);}language.input.value=input.language||'auto';
  const author=field(tr('報告人','Prepared by'),input.author||'');const date=field(tr('報告日期','Report date'),input.reportDate||'');date.input.type='date';
  const confidentiality=make('input');confidentiality.type='checkbox';confidentiality.checked=Boolean(input.confidential);const confidentialityLabel=make('label','','inline-label');confidentialityLabel.append(confidentiality,make('span',tr('加入保密註記','Add confidentiality label')));const footer=field(tr('自訂頁尾','Custom footer'),input.footer||'');
  const presets=make('div','','brief-presets');
  const choices=[[0,'自動','Auto'],[1,'單頁','One page'],[4,'4 頁','4 slides']];
  for(const [n,zh,en] of choices){
   const b=button(tr(zh,en),()=>{length.input.value=String(n);length.input.dispatchEvent(new Event('input',{bubbles:true}));});
   b.dataset.length=String(n);presets.append(b);
  }
  const updatePresets=()=>{for(const b of presets.children)b.setAttribute('aria-pressed',String(Number(b.dataset.length)===Number(length.input.value)));};
  length.input.addEventListener('input',updatePresets);updatePresets();
  const count=make('div','','brief-count');count.append(presets,length.wrap);
  const more=make('details','','brief-more');
  const meta=make('div','','brief-meta');
  meta.append(language.wrap,author.wrap,date.wrap,confidentialityLabel,footer.wrap);
  more.append(make('summary',tr('語言、署名與頁尾','Language, byline & footer')),meta);
  form.append(brief.wrap,audience.wrap,purpose.wrap,count,more);panel.append(form);
  const identity=field(tr('品牌規範','Brand standards'),'','select');
  identity.input.id='brief-brand';
  const kits=brandChoices(identity.input,getLibrary(),getLanguage());
  if(kits.size){
   identity.input.prepend(new Option(tr('使用一般風格','Use regular theme'),''));
   const key=creating?input.brandSource:'brand:'+getDeck().id;
   identity.input.value=kits.has(key)?key:'';
   form.insertBefore(identity.wrap,more);
  }
  const chosen=()=>kits.get(identity.input.value);
  const sourceHost=make('div','','source-list');sourceHost.id='source-list';sourceList(sourceHost);
  const text=field(tr('貼上素材文字','Paste source text'),'','textarea');text.input.id='source-text';text.input.maxLength=20000;
  const name=field(tr('素材名稱','Source name'),'');name.input.id='source-name';
  const upload=make('input');upload.type='file';upload.multiple=true;upload.accept='.docx,.xlsx,.pdf,.pptx,.txt,.md,.markdown,.csv,.tsv,.png,.jpg,.jpeg';upload.id='source-upload';upload.ariaLabel=tr('上傳素材','Upload source material');
  function addSources(newSources){
   if(!sourceHost.isConnected)return;
   const combined=[...sources,...newSources];
   if(combined.length>WORKFLOW_LIMITS.sources)throw new Error(tr('最多 24 份素材。請先移除其他素材。','Limit of 24 sources. Remove another source first.'));
   if(combined.reduce((sum,s)=>sum+s.text.length,0)>WORKFLOW_LIMITS.totalSourceText)throw new Error(tr('素材合計上限 120,000 字元。','Limit of 120,000 characters across all sources.'));
   validateInput({sources:combined,targetLength:1});
   sources=combined;sourceList(sourceHost);sourceHost.dispatchEvent(new Event('input'));
  }
  const cancelUpload=button(tr('取消素材匯入','Cancel material import'),()=>materialController?.abort());cancelUpload.id='material-cancel';cancelUpload.hidden=true;
  const meter=make('p','','small'),errors=make('div','','small');
  meter.setAttribute('role','status');meter.id='source-status';errors.id='source-errors';errors.style.overflowWrap='anywhere';
  const failed=new Map();
  const retry=button(tr('重試未完成的檔案','Retry unfinished files'),()=>ingest([...failed.keys()]));
  retry.id='source-retry';retry.hidden=true;
  async function ingest(files){
   if(!files.length||materialController)return;
   const operation=new AbortController();materialController=operation;upload.disabled=true;cancelUpload.hidden=false;retry.hidden=true;
   let count=0;
   try{
    for(const [index,file] of files.entries()){
     meter.textContent=`${index+1} / ${files.length} · ${file.name}`;
     try{
      if(sources.length===WORKFLOW_LIMITS.sources)throw new Error(tr('最多 24 份素材。','Up to 24 sources.'));
      const signal=AbortSignal.any([operation.signal,AbortSignal.timeout(35000)]);
      const entries=await fileSources(file,{available,imageFile,signal,tr});
      signal.throwIfAborted();addSources(entries);count++;failed.delete(file);
     }catch(error){
      if(operation.signal.aborted){
       for(const pending of files.slice(index))failed.set(pending,tr('已取消','Cancelled'));
       break;
      }
      failed.set(file,error.message);
     }
    }
    meter.textContent=tr(`本次匯入 ${count} 個檔案，目前共 ${sources.length} 份素材。`,`Imported ${count} files. ${sources.length} sources in total.`);
    errors.replaceChildren(...[...failed].map(([file,error])=>make('p',file.name+' · '+error)));
   }finally{
    if(materialController===operation)materialController=null;
    upload.disabled=false;upload.value='';cancelUpload.hidden=true;retry.hidden=!failed.size;
   }
  }
  upload.onchange=()=>ingest(Array.from(upload.files||[]));
  const add=button(tr('加入必須保留的素材','Add required source'),()=>{if(!text.input.value.trim())return;addSources([{id:crypto.randomUUID(),title:name.input.value.trim()||tr('貼上的素材','Pasted source'),text:text.input.value,priority:'must'}]);text.input.value='';name.input.value='';});add.id='source-add';
  const box=make('details','','source-input');box.open=true;box.append(make('summary',tr('加入報價單、文件、圖片或 AI 對話','Add quotes, documents, images or AI chats')),upload,cancelUpload,meter,errors,retry,sourceHost,name.wrap,text.wrap,add);panel.append(box);
  box.ondragover=event=>{if(event.dataTransfer.types.includes('Files'))event.preventDefault();};
  box.ondrop=event=>{
   if(!event.dataTransfer.files.length)return;
   event.preventDefault();box.open=true;
   if(materialController){notify(tr('請等候本次匯入完成。','Wait for the current import to finish.'));return;}
   void ingest(Array.from(event.dataTransfer.files));
  };
  const notebook=make('details','','source-input');notebook.id='notebook-import';notebook.append(make('summary',tr('從 NotebookLM 筆記或來源匯入','Import NotebookLM notes or sources')),make('p',tr('在 NotebookLM 開啟筆記或來源，複製文字後貼到下方；下載的 PDF 或文字檔可用上方的上傳功能。此匯入不連接帳號，也不讀取登入憑證。','Open a note or source in NotebookLM and paste its exported text below. Downloaded PDF or text files can use the uploader above. This import does not connect your account or read login credentials.')));
  const notebookName=field(tr('筆記本與來源名稱','Notebook and source name'),'');notebookName.input.id='notebook-name';const notebookText=field(tr('匯出的筆記或來源文字','Exported note or source text'),'','textarea');notebookText.input.id='notebook-text';notebookText.input.maxLength=20000;
  const notebookAdd=button(tr('匯入為必須保留的來源','Import as a required source'),()=>{if(!notebookName.input.value.trim()||!notebookText.input.value.trim())throw new Error(tr('請填入來源名稱與文字。','Enter the source name and text.'));addSources([{id:crypto.randomUUID(),title:'NotebookLM · '+notebookName.input.value.trim(),text:notebookText.input.value,priority:'must'}]);notebookText.input.value='';});notebookAdd.id='notebook-add';notebook.append(notebookName.wrap,notebookText.wrap,notebookAdd);panel.append(notebook);
  if(notebooksEnabled){notebookPanel=setupNotebooks({addSources,available,notify,getLanguage});panel.append(notebookPanel);}
  const gather=()=>({brief:brief.input.value,audience:audience.input.value,purpose:purpose.input.value,targetLength:Number(length.input.value),language:language.input.value,author:author.input.value,reportDate:date.input.value,confidential:confidentiality.checked,footer:footer.input.value||(confidentiality.checked?tr('保密資料','Confidential'):''),sources:clone(sources)});
  if(creating){
   name.input.value=input.sourceName||'';text.input.value=input.sourceText||'';
   notebookName.input.value=input.notebookName||'';notebookText.input.value=input.notebookText||'';
   const capture=()=>{
    briefStore.write({...gather(),theme:input.theme,brandSource:identity.input.value,footer:footer.input.value,sourceName:name.input.value,sourceText:text.input.value,
     notebookName:notebookName.input.value,notebookText:notebookText.input.value});
   };
   for(const el of [form,name.input,text.input,notebookName.input,notebookText.input,sourceHost]){
    el.addEventListener('input',()=>queueEdit(capture));
   }
  }
  function readyInput(includePending=false){
   if(materialController||notebookPanel?.importing)throw new Error(tr('素材仍在匯入，請等候完成或取消。','Finish or cancel the material import first.'));
   const data=gather();
   const pending=text.input.value.trim(),notes=notebookText.input.value.trim();
   if((pending||notes)&&!includePending)throw new Error(tr('請先加入或清除尚未匯入的文字。','Add or clear pending source text before continuing.'));
   if(pending)data.sources.push({id:crypto.randomUUID(),title:name.input.value.trim()||tr('貼上的素材','Pasted source'),text:text.input.value,priority:'must'});
   if(notes){
    if(!notebookName.input.value.trim())throw new Error(tr('請填入筆記本名稱。','Enter the notebook name.'));
    data.sources.push({id:crypto.randomUUID(),title:'NotebookLM · '+notebookName.input.value.trim(),text:notebookText.input.value,priority:'must'});
   }
   return data;
  }
  const actions=make('div','','workflow-actions brief-actions');
  const problem=make('span','','small');problem.setAttribute('role','status');
  const fit=button(tr('改為自動並建立','Use automatic length'),()=>{length.input.value='0';updatePresets();createOutline();});
  fit.id='brief-fit';fit.hidden=true;
  const compact=button(tr('摘錄重點並自動分頁','Outline from excerpts'),()=>createOutline(true));
  compact.id='outline-excerpts';
  const hint=make('span',tr('長文可改用本機摘錄。每份最多選 4 句，優先保留總價、決議和期限。全文會改存為參考，短文與圖片維持原設定。','For long texts, local excerpts select up to 4 sentences per source, prioritizing totals, decisions and deadlines. Full texts become references. Short sources and images keep their settings.'),'small');
  function createOutline(useExcerpts=false){
   flushEdits();
   const data=readyInput(true);
   fit.hidden=true;problem.textContent='';
   if(!data.brief.trim()&&!data.sources.length){
    brief.input.focus();problem.textContent=tr('請先輸入主題或加入素材。','Enter a topic or add a source.');return;
   }
   let next;
   try{
    const theme=chosen()?.theme||input.theme||getTheme().id;
    if(useExcerpts){
     const originals=validateInput({...data,targetLength:1}).sources;
     const excerpts=originals.map(source=>{
      if(source.image||!longText(source.text))return source;
      source.priority='reference';return excerpt(source);
     });
     next=startWorkflow({...data,targetLength:0,sources:excerpts},theme);
     next.workflow.input.sources=originals;
    }else next=startWorkflow(data,theme);
    if(chosen())next.brand=chosen();
   }
   catch(error){
    if(!data.targetLength||!/^(The source supports|Choose automatic length|Add more slides)/.test(error.message))throw error;
    problem.textContent=tr('頁數和素材量不符，請調整頁數或改用自動。','Choose a count that fits the material, or switch to automatic.');
    fit.hidden=false;fit.focus();return;
   }
   planId=null;designIndex=0;view='outline';apply(next);window.scrollTo(0,0);
  }
  const local=button('',createOutline,'primary');
  local.id='outline-create';
  function updateAction(){
   compact.hidden=hint.hidden=!(sources.some(s=>!s.image&&longText(s.text))||longText(text.input.value)||longText(notebookText.input.value));
   local.textContent=text.input.value.trim()||notebookText.input.value.trim()?tr('加入必用素材並建立大綱','Include required text and create outline'):
    creating?tr('建立大綱','Create outline'):tr('另建一份簡報大綱','Create outline as a new deck');
   fit.hidden=true;problem.textContent='';
  }
  for(const el of [text.input,notebookText.input,sourceHost,form])el.addEventListener('input',updateAction);
  for(const el of [add,notebookAdd])el.addEventListener('click',updateAction);
  updateAction();
  actions.append(local,compact,hint,problem,fit);
  form.after(actions);
  box.insertBefore(make('p',tr('拖放或選取多個 DOCX、XLSX、CSV、TSV、TXT、Markdown、PNG、JPEG。本機版也可讀 PDF、PPTX。每檔 20 MiB，最多 24 份，共 12 萬字元。Excel 讀取儲存值，請先核對日期、幣別與百分比。','Drop or select DOCX, XLSX, CSV, TSV, TXT, Markdown, PNG or JPEG files. PDF and PPTX need the local app. Up to 20 MiB per file, 24 sources and 120,000 characters total. Excel uses stored values. Check dates, currencies and percentages.'),'small'),upload);
  aiControls('outline',()=>({input:readyInput(),brand:chosen()}),tr('使用免費 AI 策劃大綱','Plan with free AI'));
 }
 function aiControls(stage,payload,label){
  if(!externalServices)return;
  const box=make('details','','ai-stage');box.append(make('summary',label));
  const disclosure=stage==='review'||stage==='proof'
   ?tr('伺服器會收到整份專案。送往 OpenRouter 免費模型的內容限於選取頁面的畫面、頁碼和本次指示。修正時會附上本輪問題及版面類型。請檢查畫面上的敏感資訊。','The server receives the project. OpenRouter free models receive the selected page images, page numbers and these instructions. Repairs add current findings and layout type. Check for sensitive information visible on the page.')
   :tr('本階段的素材與簡報內容可能包含講稿。送出後會交給 OpenRouter 免費模型。改稿會附上目前頁面、相關指示和審查意見，參考設計會附上所選圖片。','OpenRouter free models receive source and slide content for this stage, which can include speaker notes. Redesign includes the current slide, relevant instructions and findings, plus any reference image you select.');
  box.append(make('p',disclosure+tr(' 金鑰隨請求送出，頁面只暫存在記憶體。',' Your key is sent with the request and held in page memory.'),'small'));
  const credential=field('OpenRouter API key',key);credential.input.type='password';credential.input.autocomplete='off';credential.input.oninput=()=>{
   key=credential.input.value;
   for(const input of panel.querySelectorAll('.ai-stage input[type=password]'))if(input!==credential.input)input.value=key;
  };
  const verify=make('input');verify.type='checkbox';verify.id='verify-'+stage;
  const scope=make('select');
  if(stage==='proof'){
   scope.id='proof-scope';scope.ariaLabel=tr('選擇檢查範圍','Choose proof scope');
   const all=make('option',tr('整份簡報','All slides'));all.value='all';scope.append(all);
   getDeck().slides.forEach((slide,i)=>{const option=make('option',(i+1)+' · '+slide.title.slice(0,42));option.value=String(i);scope.append(option);});
   box.append(scope);
  }else if(['design','redesign'].includes(stage)&&canRender()){
   const row=make('label','','inline-label');row.append(verify,make('span',tr('改完後自動審查 PPTX 成品並修正','Automatically check and repair the exported PowerPoint')));box.append(row);
  }
  if(stage==='proof'||stage==='redesign'||stage==='design'){
   box.append(make('p',tr('PPTX 審查會傳送選取頁面的成品圖。每頁最多修正兩輪，每輪都會重新輸出及複審。需支援看圖的免費模型，可能有多次請求。','PowerPoint checks send the rendered pages in scope. Up to two repairs per page, each followed by another export and review. Requires a free vision model and may make multiple requests.'),'small'));
  }
  const board=make('input');board.type='checkbox';board.id='storyboard-'+stage;
  if(['design','redesign'].includes(stage)){
   board.checked=true;
   const row=make('label','','inline-label');
   row.append(board,make('span',stage==='design'?tr('附上最多六頁預覽供 AI 統整視覺節奏','Include up to six page previews for visual pacing'):tr('附上封面和相鄰頁縮圖供 AI 延續風格','Include cover and neighboring thumbnails for visual continuity')));box.append(row);
  }
  const tools=make('input');tools.type='checkbox';
  if(['redesign','design'].includes(stage)){
   const row=make('label','','inline-label');row.append(tools,make('span',tr('讓 AI 呼叫圖示搜尋工具並挑選向量圖（需支援工具的模型）。未勾選時仍可用關鍵字自動配圖。','Let a tool-capable model search and select vectors. Keyword matching also works without tools.')));box.append(row);
  }
  const prompt=field(tr('本階段的修改方向','Instructions for this stage'),'','textarea');
  const status=make('p','','stage-status');status.role='status';status.id=`stage-status-${stage}`;
  const quota=make('p','','small');
  const submit=button(label,async()=>{
   if(busy)return;if(!key.trim())throw new Error(tr('請填入免費模型金鑰。','Enter your free-model API key.'));
   flushEdits();const originalId=getDeck()?.id;const originalContent=JSON.stringify(getDeck());busy=true;controller=new AbortController();
   const controls=[...panel.querySelectorAll('input,textarea,select,button'),document.getElementById('language')].filter(node=>node!==cancel).map(node=>[node,node.disabled]);for(const [node] of controls)node.disabled=true;
   const timeout=setTimeout(()=>controller.abort(),stage==='proof'||verify.checked?905000:180000);let completed=false;
   try{
    const data=await payload();
    const brand=data.brand;delete data.brand;
    if(board.checked){
     const deck=stage==='design'?approveOutline(data.deck):data.deck;
     const pages=storyboardPages(deck.slides.length,data.slideIndex);
     if(pages.length)data.options={...data.options,storyboard:await captureStoryboard(deck,getTheme(),pages,controller.signal)};
    }
    if(stage==='proof'&&scope.value!=='all')data.slideIndex=Number(scope.value);
    if(verify.checked)data.options={...data.options,verifyOutput:true};
    if(tools.checked)data.options={...data.options,iconTools:true};
    const r=await fetch('./api/generate',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({...data,apiKey:key,prompt:prompt.input.value||tr('依照素材完成此階段。','Complete this stage from the supplied material.'),theme:brand?.theme||(creating&&stage==='outline'?briefStore.read()?.theme||getTheme().id:getTheme().id),stage})});
    if(!r.ok){const result=await r.json();throw new Error(result.error||'Generation failed');}
    if(!r.body)throw new Error(tr('伺服器未回傳內容。','Missing response stream.'));
    for await(const {event,data:result} of generationEvents(r.body)){
     controller.signal.throwIfAborted();
     if(event==='status')status.textContent=result.message||result.stage;
     if(result.quota)quota.textContent=tr(`剩餘 ${result.quota.remaining} / ${result.quota.limit} 次`,`${result.quota.remaining} / ${result.quota.limit} attempts remaining`);
     if(event==='error')throw new Error(result.error);
     if(event==='complete'){
      if(!active||!box.isConnected||getDeck()?.id!==originalId||JSON.stringify(getDeck())!==originalContent)
       throw new Error(tr('簡報已切換，未覆寫目前內容。','The active presentation changed. No output applied.'));
      if(stage==='outline'&&brand)result.deck.brand=brand;
      accept(result.deck);completed=true;
      if(stage==='redesign')referenceImage='';
      if(stage==='outline'){planId=null;designIndex=0;}
      view=verify.checked||['review','translate','proof'].includes(stage)?'review':result.deck.workflow?.stage==='outline'?'outline':'design';
     }
    }
    if(!completed)throw new Error(tr('生成未完成，原內容已保留。','Generation did not finish. Previous content is retained.'));
   }catch(e){if(!completed&&active&&box.isConnected&&!creating&&getDeck()?.workflow&&getDeck()?.id===originalId&&JSON.stringify(getDeck())===originalContent){try{commit(recordWorkflowFailure(getDeck(),stage,e.message));}catch{/* Keep the previous validated state if failure metadata is invalid. */}}status.textContent=e.name==='AbortError'?tr('已取消，原內容已保留。','Cancelled. Previous content is retained.'):e.message;}
   finally{clearTimeout(timeout);busy=false;controller=null;for(const [node,disabled] of controls)node.disabled=disabled;if(completed)render();}
  },'primary');submit.disabled=!available();
  const cancel=button(tr('取消生成','Cancel generation'),()=>controller?.abort());
  box.append(credential.wrap,prompt.wrap,submit,cancel,status,quota);panel.append(box);
  box.addEventListener('toggle',async()=>{if(!box.open||!available())return;try{const r=await fetch('./api/generation/status',{signal:AbortSignal.timeout(5000)});if(r.ok){const q=await r.json();quota.textContent=tr(`剩餘 ${q.remaining} / ${q.limit} 次`,`${q.remaining} / ${q.limit} attempts remaining`);}}catch{quota.textContent=tr('無法取得額度','Quota unavailable');}});
 }
 function directionStudies(source){
  const dialog=make('dialog','','style-gallery'),head=make('div','','studio-head'),grid=make('div','','style-options');
  dialog.id='art-studies';dialog.ariaLabel=tr('視覺提案','Visual directions');
  const sample=make('select');sample.ariaLabel=tr('比較哪一頁','Compare page');
  source.workflow.outline.forEach((page,i)=>{
   const option=make('option',(i+1)+' · '+page.title.slice(0,24));
   option.value=String(i);sample.append(option);
  });
  sample.selectedIndex=Math.min(1,sample.options.length-1);
  head.append(make('h2',dialog.ariaLabel),sample,button(tr('返回大綱','Back to outline'),()=>dialog.close(),'quiet'));
  const snapshot=JSON.stringify(getDeck());
  const alternatives=[
   ['story','botanical',tr('敘事留白','Editorial story'),tr('用大字與引言放慢節奏，突出關鍵句。','Use generous space and large quotations to slow down at key ideas.')],
   ['evidence','architecture',tr('證據比較','Evidence first'),tr('並列觀點，使用原始數據繪製圖表。','Compare ideas side by side. Chart only supplied values.')],
   ['diagram','bauhaus',tr('圖解路徑','Visual sequence'),tr('用圖示整理概念，依步驟說明關係。','Group concepts with icons and connect steps with diagrams.')]
  ].map(([id,themeId,name,description])=>{
   const theme=source.brand?getTheme():getThemes().find(item=>item.id===themeId)||getTheme();
   const plan=chooseDirection(source,id,theme.id);
   return {id,name,description,theme,plan,preview:approveOutline(plan),refs:planReferences(plan.workflow.outline,id)};
  });
  const beats={anchor:tr('定錨','Anchor'),dense:tr('資訊密集','Detail'),breathing:tr('留白','Pause'),standard:tr('展開','Develop')};
  function draw(){
   grid.replaceChildren();
   for(const {id,name,description,theme,plan,preview,refs} of alternatives){
    const pick=button('',()=>{
     if(JSON.stringify(getDeck())!==snapshot)throw new Error(tr('簡報已變更，請重新比較。','Deck changed. Compare again.'));
     dialog.close();apply(plan);
    });
    pick.dataset.direction=id;pick.setAttribute('aria-pressed',String(source.workflow.direction===id));
    pick.append(make('strong',name+' · '+themeName(theme,getLanguage())),make('p',description,'small'));
    const page=sample.selectedIndex;
    for(const index of new Set([page===0?Math.min(1,refs.length-1):0,page])){
     const frame=make('div','','slide-frame'),slide=preview.slides[index];
     renderSlide(frame,slide,theme,index,refs.length,preview.title);
     pick.append(frame,make('p',(index+1)+' / '+beats[refs[index].pace]+' · '+compositionLabel(slide.design.composition,getLanguage()),'small'));
    }
    pick.append(make('span',tr('採用此方向，保留鎖定頁 →','Use direction and retain pinned pages →')));
    grid.append(pick);
   }
  }
  sample.onchange=draw;draw();dialog.append(head,grid);panel.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }
 function outlineView(){
  const d=getDeck(),w=d.workflow,draft=clone(w.outline),revising=w.stage==='design';
  let selected=Math.max(0,draft.findIndex(plan=>plan.id===planId));
  planId=draft[selected].id;
  const proposals=make('div','','proposal-grid');
  const names={narrative:['依素材順序','沿著原始資料鋪陳。'],evidence:['數據優先','先講必要證據與數字。'],action:['行動優先','從決策與下一步切入。']};
  if(!revising){
   w.proposals.forEach((p,i)=>{
    const b=button('',()=>{flushEdits();planId=null;apply(selectProposal(getDeck(),i));},'proposal');
    const [label,summary]=w.engine==='local'&&getLanguage()==='zh'&&Object.hasOwn(names,p.id)?names[p.id]:[p.label,p.summary];
    b.append(make('strong',label),make('p',summary));
    b.dataset.proposal=String(i);b.setAttribute('aria-pressed',String(w.selectedProposal===i));proposals.append(b);
   });
   panel.append(proposals);
  }
  const title=field(tr('簡報名稱','Presentation title'),d.title);title.input.id='outline-title';
  const submit=slides=>updateOutline(getDeck(),{title:title.input.value,slides,completePoints:true});
  const save=()=>submit(draft);
  const images=w.input.sources.filter(source=>source.image);
  const workbench=make('div','','outline-workbench'),rail=make('aside','','outline-rail'),list=make('div','','outline-list');
  rail.ariaLabel=tr('選取大綱頁面','Choose an outline page');
  const add=button(tr('＋ 新增頁面','＋ Add page'),()=>{
   const page={id:crypto.randomUUID(),title:tr('新增投影片','New slide'),intent:'',keyPoints:[],visual:'diagram',layout:'editorial',pinned:false,sourceIds:[],imagePlan:'',diagramPlan:''};
   const slides=draft.slice();slides.splice(selected+1,0,page);
   const next=submit(slides);
   planId=page.id;apply(next);
   panel.querySelector('.outline-card:not([hidden]) .plan-title').select();
  });
  add.id='outline-add';add.disabled=draft.length>=WORKFLOW_LIMITS.slides;
  const titleBar=make('div','','outline-titlebar');titleBar.append(title.wrap,add);panel.append(titleBar);
  workbench.append(rail,list);panel.append(workbench);
  title.input.maxLength=200;
  const pages=[];
  let frame=0;
  function refresh(){
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{if(list.isConnected&&!panel.hidden)pages[selected].compare();});
  }
  function selectPage(index){
   flushEdits();
   cancelAnimationFrame(frame);
   const previous=pages[selected];
   if(previous&&index!==selected){
    previous.nav.setAttribute('aria-current','false');
    previous.card.hidden=true;
    previous.candidates.replaceChildren();
   }
   selected=index;
   planId=draft[index].id;
   const {nav,card,compare}=pages[index];
   nav.setAttribute('aria-current','page');
   card.hidden=false;
   compare();
   rail.scrollLeft=nav.offsetLeft-rail.offsetLeft;
   rail.scrollTop=nav.offsetTop-rail.offsetTop;
  }
  title.input.oninput=()=>{queueEdit(save);refresh();};
  list.addEventListener('input',()=>queueEdit(save));
  draft.forEach((row,index)=>{
   const card=make('article','','outline-card');card.dataset.outlineId=row.id;card.hidden=index!==selected;
   const nav=button('',()=>selectPage(index));
   nav.setAttribute('aria-current',index===selected?'page':'false');nav.dataset.outlinePage=String(index);
   const caption=make('span',row.title);nav.append(make('small',String(index+1).padStart(2,'0')),caption);rail.append(nav);
   const heading=make('div','','section-head');heading.append(make('h3',`${String(index+1).padStart(2,'0')} · ${row.title}`));
   const reorder=make('div','','compact-actions');for(const [delta,label] of [[-1,'↑'],[1,'↓']]){const b=button(String(label),()=>{const target=index+Number(delta);[draft[index],draft[target]]=[draft[target],draft[index]];apply(save());});b.dataset.move=String(delta);b.ariaLabel=delta===-1?tr('上移一頁','Move up'):tr('下移一頁','Move down');b.disabled=index+Number(delta)<0||index+Number(delta)>=draft.length;reorder.append(b);}heading.append(reorder);card.append(heading);
   const subject=field(tr('標題','Title'),row.title);subject.input.className='plan-title';subject.input.maxLength=300;subject.input.oninput=()=>{row.title=subject.input.value;caption.textContent=row.title;heading.querySelector('h3').textContent=String(index+1).padStart(2,'0')+' · '+row.title;};
   const intent=field(tr('本頁要傳達什麼？','What should this page communicate?'),row.intent);intent.input.maxLength=1000;intent.input.oninput=()=>{row.intent=intent.input.value;};
   if(revising)row.keyPoints=completeOutlinePoints(d.slides.find(slide=>slide.id===row.id),w.outline[index],row.keyPoints);
   const points=field(tr('關鍵內容 · 一行一點','Key points · one per line'),row.keyPoints.join('\n'),'textarea');points.input.oninput=()=>{row.keyPoints=packOutlinePoints(points.input.value.split('\n').filter(Boolean));};
   const structured=revising&&d.slides.find(s=>s.id===row.id)?.design?.nativeData;
   points.input.readOnly=Boolean(structured);
   const pair=make('div','','outline-fields');pair.append(subject.wrap,intent.wrap);card.append(pair,points.wrap);
   const plans=make('div','','plan-pair');
   for(const [kind,name,keyName] of [['image',tr('圖片方案','Image plan'),'imagePlan'],['diagram',tr('圖解方案','Diagram plan'),'diagramPlan']]){
    const box=make('div','','plan-option');const choice=make('input');choice.type='radio';choice.name=`visual-${row.id}`;choice.value=kind;choice.checked=row.visual===kind;choice.onchange=()=>{row.visual=kind;row.pinned=false;row.layout=availableLayouts(row)[0].id;apply(save());};const label=make('label','','inline-label');label.append(choice,make('strong',name));
    const plan=field(tr('設計方向','Design direction'),row[keyName]||'','textarea');plan.input.maxLength=2000;plan.input.rows=2;plan.input.oninput=()=>{row[keyName]=plan.input.value;};box.append(label,plan.wrap);plans.append(box);
   }card.append(plans);
   const pin=make('input');pin.type='checkbox';pin.checked=Boolean(row.pinned);pin.onchange=()=>{row.pinned=pin.checked;};const pinLabel=make('label','','inline-label');pinLabel.append(pin,make('span',tr('鎖定選取的版型','Pin the selected layout')));card.append(pinLabel);
   if(images.length){
    const photo=field(tr('使用素材原圖','Original source image'),'','select');
    photo.input.className='plan-image';
    const blank=make('option',tr('不指定圖片','No image selected'));blank.value='';photo.input.append(blank);
    for(const source of images){const option=make('option',source.title);option.value=source.id;photo.input.append(option);}
    photo.input.value=row.visual==='image'?(row.imageSourceId||images.find(source=>row.sourceIds.includes(source.id))?.id||''):'';
    photo.input.onchange=()=>{
     const id=photo.input.value;
     if(id){row.imageSourceId=id;if(!row.sourceIds.includes(id))row.sourceIds.push(id);}
     else delete row.imageSourceId;
     row.visual=id?'image':'diagram';row.pinned=false;row.layout=availableLayouts(row)[0].id;
     apply(save());
    };
    plans.firstElementChild.append(photo.wrap);
   }
   const candidates=make('div','','layout-candidates');
   function compare(){
    const options=structured?[]:availableLayouts(row);
    if(!options.some(choice=>choice.id===row.layout))options.unshift({id:row.layout,label:'',description:''});
    candidates.replaceChildren();
    for(const candidate of options){
     if(row.visual==='image'&&candidate.id!=='image')continue;
     const b=button('',()=>{row.layout=candidate.id;row.pinned=true;apply(save());});
     b.setAttribute('aria-pressed',String(row.layout===candidate.id));b.dataset.layout=candidate.id;
     const frame=make('div','','slide-frame');frame.setAttribute('aria-hidden','true');
     try{
      const original=revising?d.slides.find(slide=>slide.id===row.id):null;
      const sample=revisePlannedSlide(original,w.outline[index],{...row,layout:candidate.id},w.input);
      renderSlide(frame,sample,getTheme(),index,draft.length,title.input.value);
     }catch(error){b.disabled=true;frame.textContent=error.message;}
     b.append(frame,make('span',compositionLabel(candidate.id,getLanguage())));candidates.append(b);
    }
   }
   pages.push({nav,card,candidates,compare});
   for(const control of [subject,points,intent])control.input.addEventListener('input',refresh);
   const auto=button(tr('建議版型','Suggest layout'),()=>{row.layout=availableLayouts(row)[0].id;row.pinned=false;apply(save());});
   const tools=make('div','','plan-tools');tools.append(pinLabel,auto);card.append(tools,candidates);
   if(structured){
    plans.hidden=tools.hidden=true;
    card.append(make('p',tr('在逐頁設計用「貼上試算表資料」修改欄位與版型。','Use Paste spreadsheet data in slide design to edit cells and layout.'),'small'));
   }
   const refs=make('fieldset','','source-references');refs.append(make('legend',tr('對應素材','Linked sources')));
   for(const source of w.input.sources){const checkbox=make('input');checkbox.type='checkbox';checkbox.checked=row.sourceIds.includes(source.id);checkbox.onchange=()=>{row.sourceIds=checkbox.checked?[...row.sourceIds,source.id]:row.sourceIds.filter(id=>id!==source.id);
    if(!checkbox.checked&&source.image&&row.visual==='image'&&(!row.imageSourceId||source.id===row.imageSourceId)){
     delete row.imageSourceId;row.visual='diagram';row.pinned=false;row.layout=availableLayouts(row)[0].id;apply(save());
    }
   };const label=make('label','','inline-label');label.append(checkbox,make('span',source.title));refs.append(label);}if(w.input.sources.length)card.append(refs);
   const remove=button(tr('移除此頁','Remove page'),()=>{const slides=draft.filter(page=>page.id!==row.id);const next=submit(slides);planId=slides[Math.min(index,slides.length-1)].id;apply(next);},'quiet danger');remove.disabled=draft.length<=1;reorder.append(remove);list.append(card);
  });
  selectPage(selected);
  const actions=make('div','','workflow-actions');const approve=button(revising?tr('返回逐頁設計','Return to slide design'):tr('確認大綱，進入設計','Approve outline and design'),()=>{const next=revising?save():approveOutline(save());designIndex=selected;view='design';apply(next);window.scrollTo(0,0);},'primary');approve.id='outline-approve';
  if(!revising){
   const study=button(w.direction?tr('視覺方向 · ','Direction · ')+themeName(getTheme(),getLanguage()):tr('比較三種視覺提案','Compare three visual directions'),()=>{flushEdits();directionStudies(save());});
   study.id='art-directions';study.dataset.selected=w.direction||'';actions.append(study);
   const personal=button(tr('沿用我的版型','Reuse a layout'),()=>{
    flushEdits();
    compareLayouts({source:save(),library:getLibrary(),examples:getExamples(),themes:getThemes(),language:getLanguage(),make,tr,apply,getDeck});
   });
   personal.id='personal-layouts';actions.append(personal);
  }
  actions.append(button(tr('儲存大綱','Save outline'),()=>apply(save())),approve);
  const head=make('div','','studio-head');head.append(make('h2',tr('大綱與分頁','Outline and pages')),actions);panel.insertBefore(head,revising?titleBar:proposals);
  if(revising)return;
  aiControls('revise-outline',()=>({deck:save()}),tr('讓免費 AI 修改大綱','Revise outline with free AI'));
  aiControls('design',()=>({deck:save()}),tr('確認大綱並讓免費 AI 逐頁設計','Approve and design with free AI'));
 }
 let designIndex=0;
 function styleGallery(){
  flushEdits();
  const source=getDeck(),dialog=make('dialog','','style-gallery');
  dialog.id='style-gallery';dialog.setAttribute('aria-labelledby','style-heading');
  const head=make('div','','studio-head'),title=make('h2',tr('整份簡報的視覺風格','Presentation theme'));
  title.id='style-heading';
  const grid=make('div','','style-options'),actions=make('div','','workflow-actions');
  let selected=source.theme;
  const confirm=button(tr('套用至全部頁面','Apply to all slides'),()=>{
   const current=getDeck();
   if(current?.id!==source.id||current.workflow?.stage!=='design')throw new Error(tr('簡報已變更，請重新選擇。','Deck changed. Select a theme again.'));
   if(selected!==current.theme)apply({...current,theme:selected});
   dialog.close();
   panel.querySelector('#studio-theme')?.focus({preventScroll:true});
  },'primary');
  confirm.id='style-apply';
  const share=button(tr('下載純版型','Download layout only'),()=>{
   const kit=layoutTemplate({...source,theme:selected},getThemes());
   download(new Blob([JSON.stringify(kit,null,2)],{type:'application/json'}),'slides-layout.json');
  });
  share.id='save-layouts';actions.append(share);
  actions.append(button(tr('取消','Cancel'),()=>dialog.close(),'quiet'),confirm);
  head.append(title,actions);
  const pages=[...new Set([0,designIndex||Math.min(1,source.slides.length-1)])];
  for(const theme of getThemes()){
   const name=themeName(theme,getLanguage());
   const choice=button('',()=>{
    selected=theme.id;
    for(const other of grid.children)other.setAttribute('aria-pressed',String(choice===other));
    confirm.disabled=selected===source.theme;
   });
   choice.dataset.studioTheme=theme.id;choice.setAttribute('aria-pressed',String(theme.id===selected));choice.ariaLabel=name;
   const samples=make('div','','theme-samples');
   for(const index of pages){
    const frame=make('div','','slide-frame');samples.append(frame);
    renderSlide(frame,source.slides[index],theme,index,source.slides.length,source.title);
   }
   choice.append(samples,make('strong',name));grid.append(choice);
  }
  confirm.disabled=true;
  dialog.append(head,make('p',tr('純版型只含所選主題與逐頁構圖，不含文字、圖片、講稿或版本。在新大綱選「沿用我的版型」開啟。','Layout files contain only the selected theme and page layouts. Reuse them on a new outline without sharing text, pictures, notes or history.'),'small'),grid);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }
 function studyGallery(source,index){
  const examples=getExamples(),ref=studyPages(source.workflow,source.theme,examples)[index];
  const dialog=make('dialog','','style-gallery'),head=make('div','','studio-head'),grid=make('div','','style-options');
  dialog.id='page-studies';dialog.ariaLabel=tr('參考版面','Reference layouts');
  head.append(make('h2',dialog.ariaLabel+' · '+(index+1)),button(tr('返回設計','Back to design'),()=>dialog.close(),'quiet'));
  const snapshot=JSON.stringify(getDeck());
  const plan=source.workflow.outline[index];
  for(const sample of ref.samples){
   const example=examples.find(item=>item.theme===sample.theme);
   const position=example.slides.findIndex(item=>item.id===sample.id);
   const theme=getThemes().find(item=>item.id===sample.theme)||getTheme();
   const card=button('',()=>{
    if(JSON.stringify(getDeck())!==snapshot)throw new Error(tr('內容已變更，請重新比較。','Deck changed. Compare again.'));
    const keep=plan.pinned||plan.visual==='image';
    const next=keep?clone(source):redesignSlide(source,index,{composition:sample.layout,keepContent:true,keepFrom:['style']});
    next.workflow.outline[index].referenceId=sample.id;
    next.workflow.outline[index].pinned=plan.pinned;
    dialog.close();apply(next);
   });
   card.dataset.study=sample.id;card.setAttribute('aria-pressed',String(plan.referenceId===sample.id));
   const frame=make('div','','slide-frame');
   renderSlide(frame,example.slides[position],theme,position,example.slides.length,example.title);
   card.append(frame,make('strong',themeName(theme,getLanguage())+' · '+compositionLabel(sample.layout,getLanguage())));
   grid.append(card);
  }
  const explanation=plan.pinned||plan.visual==='image'?tr('這頁已鎖定或使用原圖。選取一張供 AI 改稿參考，保留目前版面。','This page is pinned or uses a source image. Select an AI reference while preserving its layout.'):
   tr('採用這一頁的版面，保留你的文字與全篇風格。下次 AI 改稿會附上所選範例圖。','Apply the layout to this page, keeping your text and deck theme. The next AI revision will include this example image.');
  dialog.append(head,make('p',explanation,'study-note'),grid);panel.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }
 function showDraft(){flushEdits();preview(designIndex);}
 function downloadDraft(currentPage=undefined){
  const action=button(tr('下載 PPTX','Download PPTX'),()=>{flushEdits();openExport(currentPage);});
  action.id=currentPage===undefined?'review-download':'design-download';
  action.title=tr('選擇頁碼與是否包含講稿。下載不會定稿。','Choose slides and notes. Downloading does not finalize the draft.');
  return action;
 }
 function designView(){
  const d=getDeck(),w=d.workflow;designIndex=Math.min(designIndex,d.slides.length-1);const slide=d.slides[designIndex];
  if(w.stage==='ready'){panel.append(button(tr('重新開啟設計','Reopen design'),()=>apply(reopenWorkflow(getDeck()))));return;}
  const heading=make('div','','studio-head design-heading'),toolbar=make('div','','workflow-actions');
  const showBrand=()=>{flushEdits();editBrand(designIndex,render);};
  const choose=button((d.brand?tr('已鎖定 · ','Locked · '):tr('風格 · ','Theme · '))+themeName(getTheme(),getLanguage()),d.brand?showBrand:styleGallery);choose.id='studio-theme';
  if(!d.brand){const identity=button(tr('品牌規範','Brand standards'),showBrand);identity.id='studio-brand';toolbar.append(identity);}
  const zoom=button(tr('預覽簡報','Preview slides'),showDraft);zoom.id='design-preview';
  const review=button(tr('檢查品質並準備交付','Review and prepare delivery'),()=>{flushEdits();view='review';render();window.scrollTo(0,0);},'primary');
  const lead=make('div','','design-lead');
  lead.append(make('h2',tr('逐頁設計','Slide design')+' · '+(designIndex+1)+' / '+d.slides.length),downloadDraft(designIndex));
  heading.append(lead,toolbar);
  panel.append(heading);
  const layout=make('div','','design-workbench'),rail=make('aside','','design-rail');
  rail.ariaLabel=tr('投影片縮圖','Slide thumbnails');
  const railTitle=(index,title)=>String(index+1).padStart(2,'0')+'  '+title;
  d.slides.forEach((s,i)=>{
   const b=button('',()=>{flushEdits();designIndex=i;referenceImage='';render();window.scrollTo(0,0);},i===designIndex?'active':'');
   b.dataset.designSlide=String(i);b.setAttribute('aria-current',i===designIndex?'page':'false');
   const thumb=make('div','','slide-frame');thumb.setAttribute('aria-hidden','true');
   renderSlide(thumb,s,getTheme(),i,d.slides.length,d.title);
   b.append(thumb,make('span',railTitle(i,s.title),'rail-title'));rail.append(b);
  });
  const body=make('div','','design-body'),preview=make('div','','slide-frame');preview.id='workflow-preview';body.append(preview);
  let refreshFields=()=>{};
  const patch=clone(slide),title=field(tr('標題','Title'),slide.title);title.input.id='design-title';title.input.maxLength=300;title.input.oninput=()=>{patch.title=title.input.value;};
  const text=field(tr('完整內容','Complete text'),slide.body,'textarea');text.input.id='design-body';text.input.readOnly=Boolean(slide.design?.nativeData);text.input.maxLength=8000;text.input.oninput=()=>{
    try{
     Object.assign(patch,updateSlideBody(patch,text.input.value));
     refreshFields();
    }catch(error){notify(error.message);}
  };
  const inputs=new Map([['title',title.input],['body',text.input]]);
  const notes=field(tr('講者筆記','Speaker notes'),slide.notes,'textarea');notes.input.maxLength=20000;notes.input.oninput=()=>{patch.notes=notes.input.value;};
  if(slide.regions){
   body.append(regionEditor(preview,()=>patch,next=>{Object.assign(patch,next);edited();},getLanguage()==='zh',true));
  }else if(!slide.image)body.append(title.wrap,text.wrap);
  if(patch.design&&!slide.image){
   const eyebrow=field(tr('眉題','Eyebrow'),patch.design.eyebrow||'');eyebrow.input.oninput=()=>{patch.design.eyebrow=eyebrow.input.value;};
   const summary=field(tr('設計摘要','Design summary'),patch.design.summary||'','textarea');summary.input.oninput=()=>{
    if(['cover','section'].includes(patch.design.composition)&&patch.body===patch.design.summary)patch.body=text.input.value=summary.input.value;
    patch.design.summary=summary.input.value;
   };
   inputs.set('eyebrow',eyebrow.input);inputs.set('summary',summary.input);body.append(eyebrow.wrap,summary.wrap);
   if(patch.design.composition==='image'){
    const placement=field(tr('圖文配置','Photo arrangement'),'','select');
    placement.input.id='picture-layout';
    for(const [id,zh,en] of [['left','左圖右文','Image left'],['right','左文右圖','Image right'],['portrait','直幅圖片','Portrait'],['panorama','橫幅圖片','Panorama']]){
     const option=make('option',tr(zh,en));option.value=id;placement.input.append(option);
    }
    placement.input.value=patch.design.pictureLayout||'left';
    placement.input.oninput=()=>{patch.design.pictureLayout=placement.input.value;};
    body.append(placement.wrap);
    const image=make('input');image.id='component-image';image.type='file';image.accept='image/png,image/jpeg';image.ariaLabel=tr('替換圖片元件','Replace image component');
    image.onchange=async()=>{try{if(image.files[0]){const loaded=await imageFile(image.files[0]);if(!active||!image.isConnected)return;patch.design.image=loaded;apply(saveSlideVersion(save(),designIndex,'Image component update'));}}catch(error){notify(error.message);}};body.append(make('label',tr('只替換圖片，保留文字與其他元件','Replace only the image, retaining text and other components')),image);
   }else if(!patch.design.nativeData&&(patch.design.items||[]).length&&!['cover','quote','section','table'].includes(patch.design.composition)){
    const diagram=field(tr('圖解元件版型','Diagram component layout'),patch.design.composition,'select');diagram.input.id='component-layout';for(const id of ['editorial','comparison','process','timeline','metrics','bar-chart','icon-grid','cycle','hub']){const o=make('option',compositionLabel(id,getLanguage()));o.value=id;diagram.input.append(o);}diagram.input.value=patch.design.composition;
    const replace=button(tr('替換圖解，保留內容','Replace diagram, retain content'),()=>{setComposition(patch.design,diagram.input.value);apply(saveSlideVersion(save(),designIndex,'Diagram component update'));});replace.id='component-replace';body.append(diagram.wrap,replace);
   }
   if(['image','quote'].includes(patch.design.composition)){
    const quote=patch.design.composition==='quote';
    const caption=field(quote?tr('引言出處','Quote source'):tr('圖片說明','Picture caption'),patch.design.caption||'');
    caption.input.id=quote?'quote-source':'picture-caption';caption.input.maxLength=1000;
    caption.input.oninput=()=>{patch.design.caption=caption.input.value;};
    inputs.set('caption',caption.input);body.append(caption.wrap);
   }
   const fields=make('div');body.append(fields);
   refreshFields=()=>{
   fields.replaceChildren();
   summary.input.value=patch.design.summary;
   const items=make('div','','design-items');
   // Use the last complete-text edit as the baseline, including its punctuation.
   // Partial edits such as temporarily empty labels must not break the link.
   const baseline={body:patch.body,design:{composition:patch.design.composition,items:clone(patch.design.items)}};
   items.addEventListener('input',()=>{
    const edited={body:baseline.body,design:patch.design};
    syncItemText(edited,baseline);
    patch.body=text.input.value=edited.body;
   });
   (patch.design.items||[]).forEach((item,i)=>{const row=make('fieldset');row.append(make('legend',tr(`內容模組 ${i+1}`,`Content module ${i+1}`)));const label=field(tr('標籤','Label'),item.label||'');label.input.oninput=()=>{item.label=label.input.value;};const detail=field(tr('說明','Detail'),item.detail||'','textarea');detail.input.oninput=()=>{item.detail=detail.input.value;};row.append(label.wrap,detail.wrap);
    inputs.set('item.'+i+'.label',label.input);inputs.set('item.'+i+'.detail',detail.input);
    if(['bar-chart','metrics'].includes(patch.design.composition)){const value=field(tr('原始數據','Source value'),item.value===undefined?'':String(item.value));value.input.type='number';value.input.step='any';const originalDetail=item.detail;
     detail.input.readOnly=Boolean(patch.design.nativeData);
     value.input.oninput=()=>{
      if(patch.design.nativeData)item.detail=originalDetail;
      editMetric(item,'value',value.input.value);detail.input.value=item.detail;
     };
     detail.input.oninput=()=>{editMetric(item,'detail',detail.input.value);value.input.value=item.value??'';};inputs.set('item.'+i+'.value',value.input);row.append(value.wrap);}
    row.append(button(tr('更換元件圖示','Replace component icon'),()=>iconUI.choose(icon=>{item.icon=icon;apply(save());})));
    items.append(row);
   });fields.append(items);
   if(patch.design.composition==='table'){
    const table=make('div','','table-editor');
    table.addEventListener('input',()=>{if(patch.design.columns?.length&&patch.design.rows?.length)patch.body=text.input.value=dataBody(patch.design);});
    (patch.design.columns||[]).forEach((value,c)=>{const f=field(tr(`欄 ${c+1}`,`Column ${c+1}`),value);f.input.oninput=()=>{patch.design.columns[c]=f.input.value;};inputs.set('column.'+c,f.input);table.append(f.wrap);});
    (patch.design.rows||[]).forEach((row,r)=>row.forEach((value,c)=>{const f=field(`${r+1} / ${c+1}`,value);f.input.oninput=()=>{patch.design.rows[r][c]=f.input.value;};inputs.set('cell.'+r+'.'+c,f.input);table.append(f.wrap);}));fields.append(table);
   }
   };refreshFields();
  }
  const memo=make('details');memo.append(make('summary',tr('備註','Notes')),notes.wrap);body.append(memo);
  const save=()=>{
    const current=getDeck();
    const slides=current.slides.slice();
    if(slides[designIndex]?.id!==patch.id)throw new Error(tr('頁面已變更，請重新選取。','The slide changed. Select the page again.'));
    if(patch.design?.nativeData&&!supportsNativeData(patch.design))throw new Error(tr('每列都需要名稱與數值。','Each row needs a label and a number.'));
    slides[designIndex]=patch;
    return replaceWorkflowSlides(current,slides);
  };
  let frame=0;
  body.addEventListener('input',event=>{if(event.target.oninput)edited();});
  iconUI.mount(preview,patch,change=>{Object.assign(patch,change);edited();});
  const bindText=slide.image?undefined:studioText({preview,inputs,tr,make,getDeck,flushEdits,apply,notify,reset:()=>{saveDraft=null;render();}});
  renderSlide(preview,slide,getTheme(),designIndex,d.slides.length,d.title,bindText);
  function edited(){
   queueEdit(save);
   versionState.textContent=tr('目前修改尚未手動儲存為版本','Current changes have no manual snapshot');
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    if(!preview.isConnected||!active)return;
    try{
     renderSlide(preview,patch,getTheme(),designIndex,d.slides.length,d.title,bindText);
     rail.querySelector('.active .rail-title').textContent=railTitle(designIndex,patch.title);
     renderSlide(rail.querySelector('.active .slide-frame'),patch,getTheme(),designIndex,d.slides.length,d.title);
    }catch(error){notify(error.message);}
   });
  }
  const actions=make('div','','workflow-actions');actions.append(button(tr('套用修改','Apply changes'),()=>apply(save()),'primary'),button(tr('儲存此頁版本','Save slide version'),()=>apply(saveSlideVersion(save(),designIndex))));
  actions.append(button(tr('此頁修改紀錄','Slide change log'),()=>{flushEdits();pageHistory(designIndex,render);}));
  const picture=button(slide.photo?tr('移動或替換圖片','Move or replace photo'):tr('加入圖片','Add photo'),()=>{flushEdits();editPhoto(designIndex,render);});
  picture.id='studio-photo';actions.append(picture);
  const canvas=button(tr('開啟畫布與圖示素材庫','Open canvas and icon library'),()=>{apply(save());close();selectSlide(designIndex);});canvas.id='design-open-canvas';toolbar.append(choose,canvas,zoom,review);body.append(actions);
  const lastVersion=w.versions?.[slide.id]?.at(-1);const versionState=make('p',lastVersion&&JSON.stringify(lastVersion.slide)===JSON.stringify(slide)?tr('目前內容已有版本快照','Current content has a saved version'):tr('目前修改尚未手動儲存為版本','Current changes have no manual snapshot'),'small');versionState.id='slide-version-state';body.append(versionState);
  const versions=make('select');versions.id='slide-version-select';versions.ariaLabel=tr('此頁版本','Slide version');for(const v of w.versions?.[slide.id]||[]){const o=make('option',v.label||v.id);o.value=v.id;versions.append(o);}body.append(versions,button(tr('還原此頁版本','Restore slide version'),()=>apply(restoreSlideVersion(getDeck(),designIndex,versions.value))));
  const settings=make('aside','','redesign-panel');settings.append(make('h3',tr('重新設計這一頁','Redesign this page')));
  if(slide.image){
   const reflow=button(tr('保留版本並重新排版','Save version and reflow'),()=>{
    const original=saveSlideVersion(save(),designIndex,'Before reflow');
    const slides=original.slides.slice(),copy={...slides[designIndex]};
    delete copy.image;delete copy.regions;delete copy.lockedRegions;
    slides[designIndex]=copy;
    apply(replaceWorkflowSlides(original,slides));
   });
   reflow.id='reflow-import';
   settings.replaceChildren(make('h3',tr('保留原稿','Preserve the original')),
    make('p',tr('重排會移除這一頁的原始背景，只留下抽取的文字與備註。可以從頁面版本還原。','Reflow removes the imported background, keeping extracted text and notes. Restore the previous version to get the artwork back.')),reflow);
   layout.append(rail,body,settings);panel.append(layout);
   rail.children[designIndex].scrollIntoView({block:'nearest',inline:'nearest'});
   if(slide.regions?.length)aiControls('redesign',async()=>({
    deck:save(),slideIndex:designIndex,options:{currentImage:await captureSlide(patch,getTheme(),designIndex,d.slides.length,d.title)}
   }),tr('讓免費 AI 修訂分區文字','Revise imported text with free AI'));
   return;
  }
  const composition=field(tr('版型','Composition'),slide.design?.composition||'editorial','select');for(const id of COMPOSITIONS){const option=make('option',compositionLabel(id,getLanguage()));option.value=id;composition.input.append(option);}composition.input.value=slide.design?.composition||'editorial';composition.input.id='redesign-layout';
  const data=button(tr('貼上試算表資料','Paste spreadsheet data'),openData);
  data.id='paste-data';settings.append(data);
  if(slide.design?.nativeData){
   settings.firstElementChild.textContent=tr('編輯資料','Edit data');
   settings.append(make('p',tr('可在欄位中編輯資料。若要增減列、切換表格與橫條圖或改用圖形，請開啟試算表。','Edit the fields directly. Open the spreadsheet to add rows, switch between a table and a chart or convert to shapes.'),'small'));
   layout.append(rail,body,settings);panel.append(layout);
   rail.children[designIndex].scrollIntoView({block:'nearest',inline:'nearest'});
   return;
  }
  const comment=field(tr('設計指示','Design direction'),'','textarea');comment.input.id='redesign-comment';
  const chosen=w.outline[designIndex]?.referenceId;
  if(getExamples().length&&w.outline[designIndex]){
   const compare=button(tr('參考版面','Reference layouts')+(chosen?' · '+chosen:''),()=>{flushEdits();studyGallery(save(),designIndex);});
   compare.id='page-references';compare.dataset.chosen=chosen||'';settings.append(compare);
   if(chosen){
    const clear=button(tr('移除參考連結','Forget reference'),()=>{
     const next=save();delete next.workflow.outline[designIndex].referenceId;apply(next);
    },'quiet');
    clear.id='forget-reference';settings.append(clear);
   }
  }
  const checks=make('div','','directive-list'),shorten=make('input'),density=make('label','','inline-label');
  shorten.type='checkbox';density.append(shorten,make('span',tr('精簡視覺密度','Reduce density')));
  const preserve=new Map();
  const uncheck=aspect=>{
   const input=preserve.get(aspect);
   if(input.checked){input.checked=false;input.onchange();}
  };
  shorten.onchange=()=>{if(shorten.checked)uncheck('content');};
  composition.input.onchange=()=>uncheck('layout');
  for(const [id,zh,en] of [['icon-grid','使用圖示','Use icons'],['process','改成流程圖','Use a flowchart'],['image','使用參考圖片','Use reference image'],['','改變版面','Change layout']]){
   checks.append(button(tr(zh,en),()=>{
    uncheck('layout');
    composition.input.value=id||availableLayouts({title:patch.title,keyPoints:patch.body.split('\n'),visual:'diagram'}).find(c=>c.id!==composition.input.value)?.id||'editorial';
    if(id==='image'){advanced.open=true;if(!referenceImage&&!patch.design?.image)reference.focus();}
   }));
  }
  const advanced=make('details','','design-reference');
  advanced.append(make('summary',tr('參考圖片與保留項目','Reference and preservation')));
  advanced.open=Boolean(referenceImage);
  const reference=make('input');reference.type='file';reference.accept='image/png,image/jpeg';reference.id='redesign-reference';reference.onchange=async()=>{try{if(reference.files[0]){const loaded=await imageFile(reference.files[0]);if(!active||!reference.isConnected)return;referenceImage=String(loaded);if(takeFrom.has('images')&&!keepFrom.has('layout'))composition.input.value='image';notify(tr('參考圖片已加入，套用重新設計後會儲存。','Reference image is ready. Apply redesign to save it.'));}}catch(e){notify(e.message);}};
  const takeFrom=new Set(['images']),keepFrom=new Set(['content','style']);const referenceSettings=make('fieldset');referenceSettings.append(make('legend',tr('參考圖片的取用與保留','Reference borrowing and preservation')));
  for(const [aspect,zh,en] of [['layout','版面','layout'],['concept','概念','concept'],['content','內容','content'],['images','圖像','images'],['style','風格','style']]){const row=make('div','','reference-aspect');const take=make('input');take.type='checkbox';take.checked=takeFrom.has(aspect);const retain=make('input');retain.type='checkbox';retain.checked=keepFrom.has(aspect);preserve.set(aspect,retain);take.onchange=()=>{if(take.checked){takeFrom.add(aspect);keepFrom.delete(aspect);retain.checked=false;}else takeFrom.delete(aspect);};retain.onchange=()=>{if(retain.checked){if(aspect==='content')shorten.checked=false;if(aspect==='layout')composition.input.value=slide.design?.composition||'editorial';keepFrom.add(aspect);takeFrom.delete(aspect);take.checked=false;}else keepFrom.delete(aspect);};const a=make('label','','inline-label');a.append(take,make('span',tr('取用'+zh,'Borrow '+en)));const b=make('label','','inline-label');b.append(retain,make('span',tr('保留'+zh,'Keep '+en)));row.append(a,b);referenceSettings.append(row);}
  const options=()=>({takeFrom:referenceImage?[...takeFrom]:[],keepFrom:[...keepFrom],composition:composition.input.value,comment:comment.input.value,directives:shorten.checked?['less-text']:[],keepContent:keepFrom.has('content'),keepLayout:keepFrom.has('layout'),...(referenceImage?{referenceImage}:{} )});
  const regenerate=button(tr('重新設計此頁','Redesign this page'),()=>{const next=redesignSlide(save(),designIndex,options());referenceImage='';apply(next);},'primary');regenerate.id='slide-redesign';
  advanced.append(make('label',tr('參考圖片 · PNG / JPEG','Reference image · PNG / JPEG')),reference,referenceSettings);
  settings.append(composition.wrap,checks,density,regenerate,make('p',tr('只修改這一頁。精簡時，原文會留在備註與版本紀錄。','Only this slide changes. Condensing keeps the original in notes and version history.'),'small'),advanced);
  if(externalServices){
   comment.wrap.querySelector('span').textContent=tr('AI 重新設計指示','AI redesign instructions');
   comment.input.maxLength=1000;advanced.append(comment.wrap);
  }
  layout.append(rail,body,settings);panel.append(layout);
  const current=rail.children[designIndex];
  rail.scrollTop=Math.max(0,current.offsetTop-rail.clientHeight/2+current.offsetHeight/2);
  rail.scrollLeft=Math.max(0,current.offsetLeft-rail.clientWidth/2+current.offsetWidth/2);
  aiControls('redesign',async()=>{
   const deck=save(),slideIndex=designIndex;
   const currentImage=await captureSlide(deck.slides[slideIndex],getTheme(),slideIndex,deck.slides.length,deck.title);
   const preference=options();
   const sample=chosen&&!preference.referenceImage&&getExamples().find(item=>item.slides.some(s=>s.id===chosen));
   if(sample){
    const index=sample.slides.findIndex(s=>s.id===chosen);
    const theme=getThemes().find(t=>t.id===sample.theme)||getTheme();
    preference.referenceImage=await captureSlide(sample.slides[index],theme,index,sample.slides.length,sample.title);
    preference.takeFrom=preference.keepFrom.includes('layout')?[]:['layout'];
   }
   return {deck,slideIndex,options:{...preference,currentImage}};
  },tr('讓免費 AI 重新設計此頁','Redesign this page with free AI'));

 }
 async function inspectRendered(d,activeView){
  const host=make('div','','render-audit');document.body.append(host);const issues=[];
  try{
   await document.fonts.ready;
   for(const [index,slide] of d.slides.entries()){
    if(!activeView.isConnected||!active||getDeck()!==d)return null;
    host.replaceChildren();const frame=make('div','','slide-frame');host.append(frame);await renderSlide(frame,slide,getTheme(),index,d.slides.length,d.title);if(frame.querySelector('[data-render-ready="error"]'))throw new Error(tr('無法載入圖示。','Could not load slide icons.'));
    for(const node of frame.querySelectorAll('[data-scene-text],.scene-text,.slide-title,.slide-body')){
     const bounds=node instanceof SVGGraphicsElement?node.getBBox():null;
     const overflow=bounds?bounds.width>Number(node.getAttribute('data-w'))+3||bounds.height>Number(node.getAttribute('data-h'))+3||bounds.x<0||bounds.y<0||bounds.x+bounds.width>1283||bounds.y+bounds.height>723:node.scrollHeight>node.clientHeight+3||node.scrollWidth>node.clientWidth+3;
     if(overflow){issues.push({slide:index+1,message:tr('實際渲染文字超出文字框，請調整版型或內容。','Rendered text exceeds its box. Adjust layout or content.')});break;}
    }
   }
  }finally{host.remove();}return issues;
 }
 function editPage(index){
  if(active&&getDeck().workflow?.stage==='design'){
    designIndex=index;view='design';referenceImage='';
    render();window.scrollTo(0,0);
    return;
  }
  if(active)close();
  selectSlide(index);
 }
 function preview(index){
  const deck=getDeck();
  const dialog=make('dialog','','design-proof');
  dialog.id='design-proof';
  dialog.setAttribute('aria-label',tr('簡報預覽','Slide preview'));
  const frame=make('div','','slide-frame'),tools=make('div','','proof-tools'),count=make('output');
  const previous=button('←',()=>show(index-1)),next=button('→',()=>show(index+1));
  previous.ariaLabel=tr('上一頁','Previous slide');next.ariaLabel=tr('下一頁','Next slide');
  const edit=button(tr('修改此頁','Edit slide'),()=>{
    dialog.close();
    editPage(index);
  });
  const dismiss=button(tr('關閉預覽','Close preview'),()=>dialog.close(),'quiet');
  function show(page){
    if(page<0||page>=deck.slides.length)return;
    index=page;
    renderSlide(frame,deck.slides[index],getTheme(),index,deck.slides.length,deck.title);
    count.value=(index+1)+' / '+deck.slides.length;
    previous.disabled=index===0;next.disabled=index===deck.slides.length-1;
    edit.dataset.editSlide=String(index);
  }
  dialog.addEventListener('keydown',event=>{
    if(['ArrowRight','ArrowLeft','PageUp','PageDown'].includes(event.key)){
      event.preventDefault();
      show(index+(['ArrowRight','PageDown'].includes(event.key)?1:-1));
    }
  });
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  tools.append(previous,count,next,edit,dismiss);
  dialog.append(frame,tools);document.body.append(dialog);
  show(index);dialog.showModal();
 }
 function reviewView(){
  const d=getDeck(),w=d.workflow?reviewDeck(d).workflow:null,results=w?.reports??deliveryReports(d);
  const title=make('h2',tr('檢查與定稿','Review & finalize'));
  const status=make('p','','review-summary');status.id='review-summary';status.role='status';
  const blockers=make('div','','review-blockers');blockers.id='review-blockers';
  const issueText=issue=>({
   'missing-title':tr('需要投影片標題','Add a slide title.'),
   'dense-content':tr('可將細節移到講者筆記，或分成幾頁。',issue.message),
   'image-missing':tr('加入原圖或改用文字版面。',issue.message),
   'text-overflow':tr('請縮短文字或改用較寬的版面。',issue.message),
   'bounds':tr('請更換版面，部分內容超出投影片。',issue.message),
   'placeholder':tr('請替換範例中的提示文字。',issue.message),
   'chart-data':tr('請為每個項目填入數值。',issue.message)
  })[issue.code]||issue.message;
  function repairLink(index,message,focusTitle=false){
   const link=button(tr(`修改第 ${index+1} 頁 · ${message}`,`Edit slide ${index+1} · ${message}`),()=>{
    editPage(index);
    if(focusTitle)document.getElementById(active?'design-title':'slide-title')?.focus();
   });
   link.dataset.repairSlide=String(index);
   return link;
  }
  if(!d.title.trim())blockers.append(button(tr('填寫簡報名稱','Name this deck'),()=>{
   close();document.getElementById('deck-title').focus();
  }));
  for(const [index,report] of results.entries()){
   const error=report.issues.find(i=>i.severity==='error'&&i.code!=='missing-source');
   if(error)blockers.append(repairLink(index,issueText(error),error.code==='missing-title'));
  }
  // Coverage is a deck-level check. Its report lives on page one, but the
  // correct repair location is the page that cited the material.
  for(const source of w?.sourceCoverage||[]){
   if(source.covered)continue;
   const name=w.input.sources.find(s=>s.id===source.sourceId)?.title||source.sourceId;
   const linked=w.outline.filter(plan=>plan.sourceIds.includes(source.sourceId));
   // One source may span several slides. After a rewrite, only the original
   // version may still identify the page that held the missing fact.
   const first=source.missing[0]||'',fact=first.replace(lineMarker,'');
   const image=first==='Required source image is missing';
   const target=linked.length===1?linked[0]:linked.find(plan=>image?plan.imageSourceId===source.sourceId:
    fact&&[plan.title,...plan.keyPoints].some(text=>text.includes(fact)))||
    linked.find(plan=>!image&&fact&&w.versions[plan.id]?.some(({slide})=>slide.body.includes(fact)||slide.title.includes(fact)));
   const page=d.slides.findIndex(s=>s.id===target?.id);
   const detail=image?tr('請補上原圖',first):first.slice(0,120);
   const message=tr(`缺少必用素材「${name}」`,`Missing required material “${name}”`)+(detail?' · '+detail:'');
   if(page>=0)blockers.append(repairLink(page,message));
   else blockers.append(button(message+tr(' · 檢查大綱',' · Check outline'),()=>{view='outline';render();window.scrollTo(0,0);}));
  }
  const blocked=!d.title.trim()||results.some(row=>!row.passed);
  blockers.hidden=!blockers.childElementCount;
  const summary=blocked?tr('定稿前請先處理以下問題。仍可下載草稿。','Resolve these issues before finalizing. You can still download a draft.'):
   tr(`共 ${d.slides.length} 頁。下載不會定稿，確認定稿後可放映或演練。`,`Review all ${d.slides.length} slides. Download a draft anytime or finalize to present or rehearse.`);
  status.textContent=summary;
  const actions=make('div','','review-actions'),grid=make('div','','review-grid');
  const visual=make('div');visual.id='rendered-report';
  const check=button(tr('檢查實際渲染','Check rendered slides'),()=>runCheck(false));check.id='review-render';
  const finalize=button(tr('確認定稿','Finalize deck'),()=>runCheck(true),'primary');finalize.id='workflow-finalize';
  const locked=blocked||w?.stage==='ready';
  finalize.disabled=locked;actions.append(check,downloadDraft(),finalize);
  const bar=make('div','','review-bar');bar.append(title,actions);panel.append(bar,status,blockers,visual,grid);
  for(const [index,report] of results.entries()){
    const slide=d.slides[index],row=make('article','','review-card'),frame=make('div','','slide-frame review-preview');
    renderSlide(frame,slide,getTheme(),index,d.slides.length,d.title);
    const edit=button(tr('修改此頁','Edit slide'),()=>editPage(index),'quiet');
    edit.dataset.editSlide=String(index);
    edit.setAttribute('aria-label',tr(`修改第 ${index+1} 頁`,`Edit slide ${index+1}`));
    const label=make('div','','review-label');
    label.append(make('strong',String(index+1).padStart(2,'0')+'  '+(slide.title||tr('缺少標題','Missing title'))),edit);
    const zoom=button('',()=>preview(index),'preview-link');
    zoom.dataset.previewSlide=String(index);
    zoom.ariaLabel=tr(`預覽第 ${index+1} 頁`,`Preview slide ${index+1}`);
    const thumbnail=make('div','','review-thumbnail');
    thumbnail.append(frame,zoom);
    row.append(thumbnail,label);
    if(report.issues.some(issue=>issue.code==='powerpoint-review'&&issue.severity==='error')){
     row.append(make('p',canRender()?tr('選擇「檢視 PPTX 成品」，即可在本機逐頁核對並記錄判斷。','Choose Inspect PowerPoint output to review this page locally and record your decision.'):tr('請在本機版檢視此頁 PPTX 成品。','Inspect this PowerPoint page in the local app.'),'danger'));
    }else if(report.issues.some(issue=>issue.manualProof)){
     row.append(make('p',tr('已由人工核對此頁 PPTX。原審查意見保留如下。','PowerPoint page verified manually. Original findings are retained below.'),'small'));
    }
    for(const issue of report.issues)if(issue.code!=='missing-source')row.append(make('p',issueText(issue),issue.severity==='error'?'danger':'small'));
    grid.append(row);
  }
  async function runCheck(finish){
   check.disabled=finalize.disabled=true;
   status.textContent=tr('正在檢查逐頁排版…','Checking each slide…');
   try{
    const issues=await inspectRendered(d,grid);
    if(!issues||!active||!grid.isConnected||getDeck()!==d)return;
    visual.replaceChildren(...issues.map(i=>repairLink(i.slide-1,i.message)));
    status.textContent=issues.length?tr('有文字溢位，請修改標示的頁面。','Text overflow found. Edit the indicated slides.'):tr('實際渲染檢查通過。','Rendered text checks passed. ')+(blocked?summary:'');
    if(finish&&!issues.length&&!locked){commit(finalizeWorkflow(d));close();onFinalized();}
   }catch(error){status.textContent=error.message;}
   finally{check.disabled=false;finalize.disabled=locked;}
  }
  const proof=button(tr('檢視 PPTX 成品','Inspect PowerPoint output'),()=>localExport('proof'));
  proof.id='pptx-proof';proof.disabled=!available()||!canRender();if(available()&&canRender())actions.prepend(proof);
  const proofPages=make('div','','review-grid');proofPages.id='proof-pages';grid.before(proofPages);
  const bundle=button(tr('下載 AI 接手專案','Download agent project'),()=>localExport('handoff'));
  bundle.id='agent-project';bundle.disabled=!available()||!canRender();
  function manualReview(index,url,source){
   const dialog=make('dialog','','data-dialog'),head=make('div','','studio-head');
   dialog.id='manual-proof';
   dialog.ariaLabel=tr(`人工核對 PPTX 第 ${index+1} 頁`,`Review PowerPoint page ${index+1}`);
   head.append(make('h2',dialog.ariaLabel),button(tr('取消','Cancel'),()=>dialog.close(),'quiet'));
   const image=make('img');image.alt=d.slides[index].title;image.src=url;
   dialog.append(head,image);
   for(const issue of results[index].issues){
    if(issue.code==='powerpoint-review'&&issue.severity==='error')dialog.append(make('p',issue.message,'danger'));
   }
   const reason=field(tr('接受目前排版的理由','Why is this layout acceptable?'),'','textarea');
   reason.input.rows=2;reason.input.maxLength=500;reason.input.required=true;
   const label=make('label','','inline-label'),checked=make('input');checked.type='checkbox';
   label.append(checked,make('span',tr('我已檢查上方的 PPTX 成品，確認這一頁可用。','I checked the exported slide above and accept this page as shown.')));
   const error=make('p','','danger');error.role='alert';
   const save=button(tr('記錄此頁核對結果','Record page review'),async()=>{
    if(save.disabled)return;
    save.disabled=true;
    try{
     const {signOffPowerPoint}=await import('./core/workflow.js');
     if(!active||!dialog.open||!dialog.isConnected||getDeck()!==d||busy||exportController||JSON.stringify(d)!==source){
      error.textContent=tr('簡報已變動，請重新檢視成品。','The deck changed. Inspect the PowerPoint output again.');return;
     }
     if(!checked.checked||!image.complete||!image.naturalWidth||image.src!==url)return;
     const next=signOffPowerPoint(d,index,source,reason.input.value);
     dialog.close();apply(next);
    }catch(e){error.textContent=e.message;update();}
   },'primary');
   let ready=false;
   function update(){save.disabled=!ready||!checked.checked||!reason.input.value.trim();}
   checked.onchange=reason.input.oninput=update;update();
   dialog.append(reason.wrap,label,make('p',tr('只處理此頁的 PPTX 審查意見。其餘檢查和整份簡報定稿仍需完成。','Only this page’s PowerPoint finding is resolved. Other checks and deck finalization still apply.')),error,save);
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   proofPages.append(dialog);dialog.showModal();
   image.decode().then(()=>{ready=true;update();},()=>{error.textContent=tr('圖片載入失敗，請重新檢視成品。','Could not load the slide. Inspect the output again.');});
  }
  async function localExport(mode){
   if(exportController)return;
   const stop=new AbortController();exportController=stop;
   const trigger=mode==='proof'?proof:bundle;
   const previous=trigger.textContent;
   trigger.textContent=tr('正在輸出…','Exporting…');
   proof.disabled=bundle.disabled=true;
   const cancel=button(tr('取消輸出','Cancel export'),()=>stop.abort());trigger.after(cancel);
   try{
    const source=JSON.stringify(d);
    if(mode==='proof')proofPages.replaceChildren();
    const response=await fetch('./api/export/pptx?mode='+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:source,signal:AbortSignal.any([stop.signal,AbortSignal.timeout(125000)])});
    if(!response.ok)throw new Error((await response.json()).error);
    if(mode==='proof'){
     const images=await response.json();
     if(!active||!proof.isConnected||getDeck()!==d||stop.signal.aborted)return;
     if(JSON.stringify(d)!==source||!Array.isArray(images)||images.length!==d.slides.length||
       images.some(url=>typeof url!=='string'||!url.startsWith('data:image/jpeg;base64,'))){
      throw new Error(tr('成品與目前簡報不符，請重新檢視。','The output does not match this deck. Inspect it again.'));
     }
     proofPages.replaceChildren(...images.map((url,i)=>{
      const figure=make('figure','','review-card'),image=make('img');
      image.alt=d.slides[i].title;image.src=url;
      figure.append(image,make('figcaption','PPTX · '+(i+1)+' / '+images.length),button(tr('修改此頁','Edit slide'),()=>editPage(i),'quiet'));
      if(w?.stage==='design'&&results[i].issues.some(issue=>issue.code==='powerpoint-review'&&issue.severity==='error')){
       const inspect=button(tr('人工核對此頁','Review this page manually'),()=>manualReview(i,url,source));
       inspect.dataset.manualProof=String(i);figure.append(inspect);
      }
      return figure;
     }));
     proofPages.scrollIntoView({block:'nearest'});
    }else{
     const blob=await response.blob();
     if(!bundle.isConnected||getDeck().id!==d.id||stop.signal.aborted)return;
     const a=make('a');a.href=URL.createObjectURL(blob);a.download='slides-project.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
   }catch(error){if(!stop.signal.aborted)throw error;}
   finally{proof.disabled=bundle.disabled=false;trigger.textContent=previous;cancel.remove();if(exportController===stop)exportController=null;}
  }
  if(!canRender())panel.append(make('p',tr('PPTX 審查與交接包需啟動本機版，並安裝 LibreOffice 和 Poppler。','Start the local app with LibreOffice and Poppler to inspect PowerPoint or create an agent project.'),'small'));
  if(!w)return;
  const compare=button(tr('比較 AI 改稿','Compare agent revision'),()=>openRevisionDialog({make,tr,getDeck,getTheme,apply}));
  compare.id='compare-revision';
  actions.insertBefore(compare,check);
  panel.append(bundle,make('p',tr('本機版需 LibreOffice 與 Poppler。壓縮檔含原始素材、講稿、版本、指示、PPTX、逐頁預覽與離線編輯工具。分享前請檢查內容，改稿後按「比較 AI 改稿」逐頁採用 JSON 或 ZIP 的內容。','Local app with LibreOffice and Poppler. Review before sharing. Includes sources, notes, history, instructions, PowerPoint, previews and an offline editor. Choose Compare agent revision to accept individual pages from JSON or ZIP.'),'small'));
  for(const source of w.sourceCoverage||[]){
   const name=w.input.sources.find(s=>s.id===source.sourceId)?.title||source.sourceId;
   panel.append(make('p',`${source.covered?'✓':'!'} ${name}${source.missing?.length?' · '+source.missing.join(', '):''}`));
  }
  panel.append(button(tr('修正可自動處理的問題','Repair supported layout issues'),()=>apply(reviewDeck(getDeck(),{repair:true}))));
  const languages=make('section','','language-variants');languages.append(make('h3',tr('語言版本 · 共用設計與圖像','Language editions · shared design and images')));
  const target=make('select');for(const [id,name] of [['en','English'],['zh','繁體中文']]){const o=make('option',name);o.value=id;target.append(o);}languages.append(target,button(tr('開啟語言版本','Open language edition'),()=>{const next=getLanguageVariant(getDeck(),target.value);close();creating=false;commit(next);}));
  const manual=make('details');manual.append(make('summary',tr('編輯翻譯文字','Edit translation text')));const translatedTitle=field(tr('翻譯後簡報名稱','Translated presentation title'),d.title);manual.append(translatedTitle.wrap);const translations=[];
  for(const slide of d.slides){const group=make('fieldset');group.append(make('legend',slide.title));const title=field(tr('標題','Title'),slide.title),body=field(tr('內容','Body'),slide.body,'textarea'),notes=field(tr('講稿','Notes'),slide.notes,'textarea');const row={id:slide.id,title:title.input,body:body.input,notes:notes.input,items:[],columns:[],rows:[],designText:{},sections:[]};group.append(title.wrap,body.wrap,notes.wrap);
   if(slide.design?.nativeData){
    body.wrap.hidden=true;
    group.append(make('p',tr('請翻譯欄名與文字，數字及百分比須保留在原位。內容會自動更新。','Translate labels and text. Keep each number and percentage in its original cell. The body updates automatically.'),'small'));
   }
   if(slide.regions?.length)group.append(make('p',tr('每行對應原稿的文字或儲存格，翻譯時請保留換行和數字。','Keep the line breaks and numbers so translations stay in the correct areas.'),'small'));
   for(const item of slide.design?.items||[]){const label=field(tr('標籤','Label'),item.label),detail=field(tr('說明','Detail'),item.detail);group.append(label.wrap,detail.wrap);if(slide.design?.nativeData)detail.input.readOnly=true;row.items.push({label:label.input,detail:detail.input});}
   for(const value of slide.design?.columns||[]){const f=field(tr('表格欄名','Table column'),value);group.append(f.wrap);row.columns.push(f.input);}
   for(const values of slide.design?.rows||[]){const cells=[];for(const value of values){const f=field(tr('表格內容','Table cell'),value);group.append(f.wrap);cells.push(f.input);}row.rows.push(cells);}
   for(const name of ['eyebrow','summary','caption']){const f=field(tr('設計文字','Design text')+' · '+name,slide.design?.[name]||'');row.designText[name]=f.input;group.append(f.wrap);}
   for(const section of slide.sections||[]){const title=field(tr('段落名稱','Section title'),section.title),script=field(tr('段落講稿','Section script'),section.script,'textarea');row.sections.push({id:section.id,title:title.input,script:script.input});group.append(title.wrap,script.wrap);}
   translations.push(row);manual.append(group);
  }
  manual.append(button(tr('儲存翻譯版本','Save translated edition'),()=>apply(setLanguageVariant(getDeck(),{language:target.value,title:translatedTitle.input.value,slides:translations.map(r=>({id:r.id,title:r.title.value,body:r.body.value,notes:r.notes.value,items:r.items.map(i=>({label:i.label.value,detail:i.detail.value})),columns:r.columns.map(c=>c.value),rows:r.rows.map(cells=>cells.map(c=>c.value)),designText:Object.fromEntries(Object.entries(r.designText).map(([k,v])=>[k,v.value])),sections:r.sections.map(section=>({id:section.id,title:section.title.value,script:section.script.value}))}))}))));languages.append(manual);panel.append(languages);
  const reviewSlide=make('select');reviewSlide.id='review-slide';reviewSlide.ariaLabel=tr('審查哪一頁','Slide to review');d.slides.forEach((slide,index)=>{const o=make('option',`${index+1}. ${slide.title}`);o.value=String(index);reviewSlide.append(o);});panel.append(reviewSlide);
  if(w.stage==='design'&&canRender())aiControls('proof',()=>({deck:getDeck()}),tr('讓 AI 逐頁審查並修正 PPTX','Review and repair PowerPoint with AI'));
  aiControls('review',async()=>({deck:getDeck(),slideIndex:Number(reviewSlide.value),options:{referenceImage:await captureSlide(getDeck().slides[Number(reviewSlide.value)],getTheme(),Number(reviewSlide.value),d.slides.length,d.title)}}),tr('免費 AI 視覺審查此頁','Review this rendered slide with free AI'));
  aiControls('translate',()=>({deck:getDeck(),language:target.value}),tr('使用免費 AI 翻譯','Translate with free AI'));
 }
 function render(){
  editSheet.textContent=tr('編輯試算表資料','Edit spreadsheet data');
  launch.textContent=tr('加入素材與設定','Add sources & settings');
  resume.textContent=tr('設計流程','Design workflow');
  if(!active)return;
  if(view!=='design'||getDeck()?.workflow?.stage!=='design')iconUI.mount();
  clearTimeout(draftTimer);saveDraft=null;notebookPanel?.dispose();notebookPanel=null;exportController?.abort();materialController?.abort();panel.replaceChildren();header();if(view==='material')materialView();else if(view==='outline')outlineView();else if(view==='design')designView();else reviewView();const log=panel.querySelector('.workflow-log');if(log)panel.append(log);}
 return {open,preview,flushEdits,saved,review:()=>{open(false,true);window.scrollTo(0,0);},render:()=>{flushEdits();render();},close};
}
