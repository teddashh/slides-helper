/** @returns {any} */
function element(tag,attributes={},label=''){const node=document.createElement(tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));node.textContent=label;return node;}
/** @param {{addSources:Function,available:any,notify:Function,getLanguage:Function}} context */
export function setupNotebooks(context){
 const tr=(zh,en)=>context.getLanguage()==='en'?en:zh;
 const root=element('details',{id:'notebooks-panel',class:'source-input'}),heading=element('summary',{},tr('連接 NotebookLM 匯入筆記本','Connect NotebookLM to import a notebook')),intro=element('p',{class:'small'},tr('連接自己的 NotebookLM 帳號，選取來源、報告、筆記與資訊圖。登入檔只存於本機伺服器。','Connect your NotebookLM account and select sources, reports, notes and infographics. Session files stay on the local server.'));
 const status=element('p',{id:'notebook-status',role:'status'}),controls=element('div',{class:'workflow-actions'}),body=element('div'),refresh=button(tr('重新整理連線','Refresh connections'),()=>void load(),'notebook-refresh'),cancel=button(tr('取消等待','Cancel waiting'),()=>void cancelTask(),'notebook-cancel');controls.append(refresh,cancel);root.append(heading,intro,status,controls,body);
 let capability=null,connections=[],connectionId='',notebookId='',documents=null,notebooks=[],busy=false,controller=null,timer=null,task=null,disposed=false;
 function button(label,action,id=''){const node=element('button',{type:'button',...(id?{id}:{})},label);node.addEventListener('click',action);return node;}
 function permitted(){return typeof context.available==='function'?context.available():Boolean(context.available);}
 function setBusy(value,message=''){busy=value;for(const control of root.querySelectorAll('button,input,select,textarea'))control.disabled=value||control.dataset.disabled==='true';cancel.disabled=!controller&&!task;cancel.hidden=!controller&&!task;if(message)status.textContent=message;}
 async function request(route='',method='GET',value=undefined){
  controller=new AbortController();const current=controller;
  if(root.importing){cancel.hidden=false;cancel.disabled=false;}
  try{const response=await fetch(new URL('./api/notebooks'+route,location.href),{method,headers:{'Content-Type':'application/json'},...(value===undefined?{}:{body:JSON.stringify(value)}),signal:AbortSignal.any([current.signal,AbortSignal.timeout(100000)])});const result=await response.json();if(!response.ok)throw new Error(result.error||'Notebook request failed');return result;}
  finally{if(controller===current)controller=null;}
 }
 async function action(run,message=''){
  if(busy||disposed)return;setBusy(true,message);
  try{await run();}catch(error){const message=error.name==='AbortError'?tr('已停止等待；已送至 NotebookLM 的生成工作可能仍會完成。','Waiting stopped; generation accepted by NotebookLM may still finish.'):error.message;status.textContent=message;context.notify(message);}finally{if(!disposed){setBusy(false);cancel.hidden=!task;}}
 }
 function route(){return `/connections/${connectionId}/notebooks/${notebookId}`;}
 function render(){
  body.replaceChildren();if(!permitted()){status.textContent=tr('NotebookLM 連線需使用本機版；展示頁仍可匯入已下載的素材。','NotebookLM connections need the local app. Exported material can still be imported on this demo.');refresh.disabled=true;return;}
  if(capability?.available===false&&capability.temporary){status.textContent=capability.message;return;}
  if(capability?.available===false){status.textContent=tr('尚未安裝本機 NotebookLM 介面。','The local NotebookLM adapter is not installed.');const commands=element('pre',{},'python3 -m venv "$HOME/.local/share/slides-helper/notebooklm"\n"$HOME/.local/share/slides-helper/notebooklm/bin/pip" install "notebooklm-py[browser]==0.8.7"\n"$HOME/.local/share/slides-helper/notebooklm/bin/python" -m playwright install chromium\n"$HOME/.local/share/slides-helper/notebooklm/bin/notebooklm" login --storage "$HOME/.local/share/slides-helper/notebooklm-session.json"\nSLIDES_NOTEBOOKLM_PYTHON="$HOME/.local/share/slides-helper/notebooklm/bin/python" npm start');commands.style.whiteSpace='pre-wrap';commands.style.overflowWrap='anywhere';body.append(commands,element('p',{},tr('登入指令會開啟瀏覽器。完成後請選擇家目錄下 .local/share/slides-helper/notebooklm-session.json；僅登入需要瀏覽器，素材讀取使用 CPU Python。','The login command opens a browser. Then upload .local/share/slides-helper/notebooklm-session.json from your home folder. Only sign-in needs a browser; imports use CPU Python.')));return;}
  const form=element('form',{id:'notebook-connect-form'}),label=element('input',{id:'notebook-label',maxlength:100,placeholder:tr('帳號名稱','Connection label'),'aria-label':tr('帳號名稱','Connection label')}),file=element('input',{id:'notebook-session',type:'file',accept:'.json,application/json','aria-label':'NotebookLM storage_state.json'}),connect=element('button',{type:'submit',id:'notebook-connect'},tr('連接登入檔','Connect session file'));
  form.append(element('p',{class:'small'},tr('使用 notebooklm login 匯出的 storage_state.json。登入憑證不會存入簡報或瀏覽器儲存空間。','Use storage_state.json exported by notebooklm login. Credentials are never included in decks or browser storage.')),label,file,connect);body.append(form);
  form.addEventListener('submit',event=>{event.preventDefault();void action(async()=>{const selected=file.files?.[0];if(!selected)throw new Error(tr('請選擇登入 JSON 檔。','Choose a session JSON file.'));if(selected.size>256*1024)throw new Error('Session file exceeds 256 KB');try{const result=await request('/connections','POST',{label:label.value||'NotebookLM',storageState:JSON.parse(await selected.text())});connectionId=result.connection.id;await readConnections();await listNotebooks();status.textContent=tr('帳號已連線，請選擇筆記本。','Account connected. Choose a notebook.');}finally{file.value='';}},tr('正在驗證連線…','Validating connection…'));});
  if(!connections.length){body.append(element('p',{},tr('尚未連接帳號。','No connected accounts.')));return;}
  const account=element('select',{id:'notebook-account','aria-label':tr('NotebookLM 帳號','NotebookLM connection')});account.append(element('option',{value:''},tr('選擇帳號','Choose connection')));for(const connection of connections)account.append(element('option',{value:connection.id},connection.label));account.value=connectionId;
  account.addEventListener('change',()=>{connectionId=account.value;notebookId='';documents=null;task=null;stopTimer();notebooks=[];render();void action(listNotebooks);});
  const disconnect=button(tr('移除此連線','Disconnect'),()=>void action(async()=>{await request(`/connections/${connectionId}`,'DELETE');connectionId='';notebookId='';documents=null;notebooks=[];task=null;stopTimer();await readConnections();render();status.textContent=tr('登入檔已從伺服器移除。','The session file was removed from the server.');}),'notebook-disconnect');disconnect.disabled=!connectionId;disconnect.dataset.disabled=String(!connectionId);body.append(account,disconnect);
  if(!connectionId)return;
  const picker=element('select',{id:'notebook-picker','aria-label':tr('筆記本','Notebook')});picker.append(element('option',{value:''},tr('選擇筆記本','Choose notebook')));for(const notebook of notebooks)picker.append(element('option',{value:notebook.id},notebook.title));picker.value=notebookId;body.append(picker);
  picker.addEventListener('change',()=>{notebookId=picker.value;documents=null;task=null;stopTimer();render();void action(readDocs);});
  const pending=connections.find(connection=>connection.id===connectionId)?.tasks?.filter(item=>item.state==='running')||[];
  for(const item of pending)body.append(button(tr('繼續查詢生成進度','Resume generation progress'),()=>{notebookId=item.notebookId;task=item;void action(async()=>{await readDocs();await poll();});}));
  if(!documents||!notebookId)return;
  if(documents.summary)body.append(element('p',{id:'notebook-summary',class:'small'},documents.summary));
  const list=element('div',{id:'notebook-documents'});
  for(const [group,kind,zh,en] of [['sources','source','原始來源','Sources'],['reports','report','報告與學習指南','Reports and study guides'],['notes','note','筆記','Notes'],['infographics','infographic','資訊圖','Infographics']]){
   const field=element('fieldset'),legend=element('legend',{},tr(zh,en));field.append(legend);
   for(const item of documents[group]){const row=element('label',{class:'inline-label'}),check=element('input',{type:'checkbox','data-notebook-kind':kind,'data-notebook-id':item.id,'data-notebook-title':item.title});check.checked=kind==='source'&&item.ready;check.disabled=!item.ready;check.dataset.disabled=String(!item.ready);row.append(check,document.createTextNode(item.title+(item.ready?'':tr('（處理中）',' (processing)'))));field.append(row);}list.append(field);
  }body.append(list);
  const include=element('input',{type:'checkbox',id:'notebook-include-summary'});include.checked=true;const summaryLabel=element('label',{class:'inline-label'});summaryLabel.append(include,document.createTextNode(tr('包含筆記本摘要','Include notebook summary')));body.append(summaryLabel);
  const priority=element('select',{id:'notebook-priority','aria-label':tr('素材用途','Material priority')});priority.append(element('option',{value:'reference'},tr('參考素材','Reference')),element('option',{value:'must'},tr('必須保留','Required')));body.append(priority);
  include.checked=Boolean(documents.summary);
  include.dataset.disabled=String(!include.checked);
  const available=[...list.querySelectorAll('input[data-disabled="false"]')];
  const selected=()=>available.filter(box=>box.checked);
  const counter=element('p',{class:'small',role:'status'}),errors=element('div',{id:'notebook-errors',role:'status'});
  const ingest=button(tr('匯入選取素材','Import selected material'),()=>transfer(false),'notebook-ingest');
  const recover=button(tr('逐份重試，保留成功項目','Retry individually and keep successful items'),()=>transfer(true),'notebook-recover');
  function refreshSelection(){
   const n=selected().length+Number(include.checked),valid=n>0&&n<=24;
   counter.textContent=tr(`已選 ${n} / 24 份（含摘要）。只會讀取勾選的項目，最多 12 萬字元。`,`${n} / 24 selected including summary. Only checked items will be imported, up to 120,000 characters.`);
   ingest.dataset.disabled=String(!valid);ingest.disabled=!valid||busy;recover.hidden=true;
  }
  function checkAll(checked){
   for(const box of available)box.checked=checked;
   include.checked=checked&&Boolean(documents.summary);
   refreshSelection();
  }
  const choices=element('div',{class:'workflow-actions'});
  choices.append(button(tr('選取整個筆記本','Select entire notebook'),()=>checkAll(true),'notebook-all'),button(tr('全部取消','Clear selection'),()=>checkAll(false),'notebook-clear'));
  list.before(choices);list.onchange=include.onchange=refreshSelection;refreshSelection();
  body.append(counter,ingest,recover,errors);
  function transfer(individually){
   void action(async()=>{
    const checks=selected(),priorityValue=priority.value;
    let count=0;
    root.importing=true;errors.replaceChildren();recover.hidden=true;
    try{
     // An empty document array means "all sources" to the adapter. A
     // summary-only selection must never be sent down that path.
     if(!checks.length&&include.checked){
      await context.addSources([{id:crypto.randomUUID(),title:'NotebookLM · '+picker.selectedOptions[0].textContent.slice(0,280),text:documents.summary,priority:priorityValue}]);
      include.checked=false;count++;
     }
     const groups=individually?checks.map(check=>[check]):[checks];
     for(const group of groups){
      if(disposed||!group.length)break;
      const docs=group.map(check=>({kind:check.dataset.notebookKind,id:check.dataset.notebookId,title:check.dataset.notebookTitle}));
      if(individually)status.textContent=tr('正在讀取 ','Reading ')+docs[0].title;
      try{
       const result=await request(route()+'/ingest','POST',{docs,includeSummary:include.checked,priority:priorityValue});
       if(disposed)return;
       await context.addSources(result.sources);
       count+=result.sources.length;include.checked=false;
       for(const check of group)check.checked=false;
      }catch(error){
       if(error.name==='AbortError')return;
       if(!individually)throw error;
       errors.append(element('p',{},docs[0].title+' · '+error.message));
      }
     }
    }finally{
     root.importing=false;refreshSelection();
     recover.hidden=selected().length<2;
     status.textContent=tr(`已匯入 ${count} 份素材。未完成的項目會保留勾選。`,`Imported ${count} materials. Unfinished items stay selected.`);
    }
   },tr('正在讀取所選全文與圖像…','Reading selected full text and images…'));
  }
  const generate=element('fieldset'),legend=element('legend',{},tr('在 NotebookLM 產生文件','Generate in NotebookLM')),language=element('select',{id:'notebook-language','aria-label':tr('報告語言','Report language')}),prompt=element('textarea',{id:'notebook-prompt',maxlength:2000,placeholder:tr('報告要求（選填）','Report instruction (optional)')});language.append(element('option',{value:'zh'},'繁體中文'),element('option',{value:'en'},'English'));language.value=context.getLanguage()==='en'?'en':'zh';generate.append(legend,language,prompt);
  for(const [kind,zh,en] of [['report','產生摘要報告','Generate briefing report'],['study_guide','產生學習指南','Generate study guide']])generate.append(button(tr(zh,en),()=>void action(async()=>{task=await request(route()+'/generate','POST',{kind,language:language.value,prompt:prompt.value});status.textContent=tr('生成已開始，正在查詢進度。','Generation started; checking progress.');schedule();}),`notebook-generate-${kind}`));body.append(generate);
 }
 async function readConnections(){const result=await request();capability=result;connections=result.connections||[];if(connectionId&&!connections.some(connection=>connection.id===connectionId))connectionId='';}
 async function listNotebooks(){notebooks=connectionId?(await request(`/connections/${connectionId}/notebooks`)).notebooks:[];render();}
 async function readDocs(){documents=notebookId?await request(route()+'/docs'):null;render();}
 function stopTimer(){if(timer)clearTimeout(timer);timer=null;}
 function schedule(){stopTimer();if(!disposed&&task?.state==='running')timer=setTimeout(()=>{if(root.isConnected){if(busy)schedule();else void action(poll);}},1500);}
 async function poll(){if(!task)return;task=await request(route()+`/tasks/${task.taskId}`);if(task.state==='running'){status.textContent=tr('NotebookLM 正在生成…','NotebookLM is generating…');schedule();}else if(task.state==='complete'){task=null;await readConnections();await readDocs();status.textContent=tr('文件已完成，請勾選後匯入。','The document is ready. Select it to import.');}else{status.textContent=tr('生成未完成，請重新整理筆記本。','Generation did not complete. Refresh the notebook.');task=null;}}
 async function cancelTask(){if(root.importing){controller?.abort();return;}stopTimer();controller?.abort();if(task&&connectionId&&notebookId){try{await request(route()+`/tasks/${task.taskId}`,'DELETE');}catch{/* The user can reconnect and inspect the remote notebook. */}}task=null;setBusy(false);status.textContent=tr('已停止等待。NotebookLM 可能仍會完成已接受的生成工作。','Waiting stopped. NotebookLM may still finish an accepted generation.');}
 async function load(){if(!permitted()){render();return;}await action(async()=>{await readConnections();if(connectionId)await listNotebooks();else render();status.textContent=capability.temporary?capability.message:capability.available?tr('連線資料已更新。','Connections refreshed.'):tr('請安裝本機介面後重新整理。','Install the local adapter, then refresh.');});}
 root.addEventListener('toggle',()=>{if(root.open&&!capability)void load();});
 const dispose=()=>{disposed=true;stopTimer();controller?.abort();window.removeEventListener('pagehide',dispose);};window.addEventListener('pagehide',dispose,{once:true});root.dispose=dispose;
 cancel.hidden=true;if(!permitted())render();return root;
}
