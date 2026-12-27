import {providers} from './core/providers.js';

const node=(tag,text='',id='')=>{
 const el=/** @type {any} */(document.createElement(tag));
 el.textContent=text;
 if(id)el.id=id;
 return el;
};
function password(id){
 const field=node('input','',id);
 field.type='password';field.autocomplete='off';field.spellcheck=false;
 field.autocapitalize='off';field.maxLength=1024;
 return field;
}
function button(text,id,action){
 const el=node('button',text,id);el.type='button';el.onclick=action;
 return el;
}

// Keep credentials out of deck state, form serialization, storage and the clipboard.
// Closing a studio also drops keys typed directly into that studio.
export function setupAISettings({getLanguage,direct,staticMode}){
 const tr=(zh,en)=>getLanguage()==='zh'?zh:en;
 const base=document.querySelector('meta[name="compatible-base"]')?.getAttribute('content');
 const choices=providers.filter(p=>(direct||p.id==='openrouter')&&(base||p.id!=='compatible'));
 const keys=new Map();
 const models=new Map();
 let current=choices[0],pending;
 const credentials=()=>({provider:current.id,model:models.get(current.id)||current.model,apiKey:keys.get(current.id)?.value||''});
 const opener=button('','ai-settings',open);opener.className='quiet';opener.dataset.i18n='aiSettings';
 document.getElementById('language').before(opener);
 const dialog=node('dialog','','ai-settings-dialog');
 dialog.setAttribute('aria-labelledby','ai-settings-title');
 document.body.append(dialog);
 function stopCheck(){
  pending?.abort();pending=null;
  const result=dialog.querySelector('#ai-check-result');if(result)result.textContent='';
  const check=dialog.querySelector('#ai-check');if(check)check.disabled=false;
 }
 function clear(all){
  if(all){keys.clear();models.clear();current=choices[0];}
  else keys.delete(current.id);
  sync();
 }
 function put(value,studio=false){
  if(value.trim())keys.set(current.id,{value:value.trim(),studio});
  else keys.delete(current.id);
 }
 function sync(typing=null){
  stopCheck();
  for(const field of /** @type {NodeListOf<any>} */(document.querySelectorAll('.ai-access')))field.refresh(typing);
  if(dialog.open&&!staticMode)dialog.refresh(typing);
 }
 function select(id){
  current=choices.find(p=>p.id===id)||choices[0];sync();
 }
 function closeStudio(){
  for(const [id,key] of keys)if(key.studio)keys.delete(id);
  sync();
 }
 function dismiss(){
  stopCheck();dialog.close();dialog.replaceChildren();dialog.refresh=null;
 }
 dialog.addEventListener('cancel',dismiss);
 window.addEventListener('pagehide',()=>{clear(true);dismiss();});
 function open(){
  const title=node('h2',tr('AI 金鑰','AI keys'),'ai-settings-title');
  const done=button(tr('完成','Done'),'ai-done',dismiss);done.className='primary';
  const footer=node('footer');footer.append(done);
  dialog.replaceChildren(title);
  if(staticMode){
   const repo=node('a',tr('取得完整專案','Get the complete project'));
   repo.href='https://github.com/teddashh/slides-helper';repo.target='_blank';repo.rel='noreferrer';
   dialog.append(node('p',tr('要用 OpenAI、Gemini、Grok 或 Claude，請在電腦啟動簡報小幫手，開啟後按右上角的「AI 金鑰」。靜態展示頁不收集金鑰。','Start Slides Helper locally for OpenAI, Gemini, Grok or Claude. Choose AI keys in the top bar. This static demo does not collect keys.')),
    repo,node('p',tr('在專案目錄使用 Node.js 24 或以上版本執行','In the project directory, use Node.js 24 or later to run')),node('pre','npm ci\nnpm start'),node('p','http://127.0.0.1:4173'),footer);
   dialog.showModal();return;
  }
  const intro=node('p',tr('選擇服務並貼上 API 金鑰。各家分開保留，重新整理或關閉分頁就會清除。','Choose a service and paste its API key. Keys are separate and cleared on reload or when the tab closes.'));
  const picker=node('div');picker.className='provider-picker';
  for(const item of choices){
   const pick=button(item.label,'provider-'+item.id,()=>select(item.id));
   pick.dataset.provider=item.id;picker.append(pick);
  }
  const key=password('ai-key'),keyLabel=node('label'),name=node('span');
  keyLabel.append(name,key);
  const model=node('input','','ai-model'),modelLabel=node('label',tr('模型 ID','Model ID'));
  model.autocomplete='off';model.spellcheck=false;model.maxLength=160;modelLabel.append(model);
  const hint=node('p');hint.className='small';
  const result=node('p','','ai-check-result');result.role='status';
  const check=button(tr('測試連線','Test connection'),'ai-check',async()=>{
   if(pending)return;
   const data=credentials();
   if(!data.apiKey||!data.model){result.textContent=tr('請填入金鑰與模型 ID。','Enter the API key and model ID.');return;}
   const controller=new AbortController();pending=controller;check.disabled=true;
   result.textContent=tr('測試中…','Checking…');
   try{
    const response=await fetch('./api/generation/check',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
    const body=await response.json();
    if(controller.signal.aborted)return;
    if(response.ok&&body.ok&&body.provider===data.provider&&body.model===data.model){
     result.textContent=tr('連線成功。未傳送簡報或執行生成。','Connected. No presentation sent or generated.');
    }else if([401,403].includes(response.status))result.textContent=tr('服務拒絕連線，請檢查金鑰和模型存取權。','Access denied. Check the key and model permissions.');
    else if(response.status===404)result.textContent=tr('找不到這個模型或 API 路徑。','Model or API path not found.');
    else if(response.status===429)result.textContent=tr('請稍後再試，服務目前忙碌。','Busy. Try again shortly.');
    else result.textContent=tr('請核對服務、金鑰與模型 ID。','Check the provider, key and model ID.');
   }catch{if(!controller.signal.aborted)result.textContent=tr('無法連線，請稍後重試。','Could not connect. Try again later.');}
   finally{if(pending===controller){check.disabled=false;pending=null;}}
  });
  const reset=button(tr('移除此金鑰','Remove key'),'ai-clear',()=>clear(false));
  const removeAll=button(tr('全部清除','Clear all'),'ai-clear-all',()=>clear(true));removeAll.className='quiet';
  const actions=node('div');actions.className='provider-actions';
  if(direct)actions.append(check);
  actions.append(reset);
  if(direct)footer.prepend(removeAll);
  dialog.append(intro,picker,keyLabel);
  if(direct)dialog.append(modelLabel);
  dialog.append(hint,actions,result,footer);
  key.oninput=()=>{put(key.value);sync(key);};
  model.oninput=()=>{models.set(current.id,model.value.trim());sync(model);};
  dialog.refresh=typing=>{
   for(const pick of picker.children){
    pick.setAttribute('aria-pressed',String(pick.dataset.provider===current.id));
    pick.classList.toggle('has-key',keys.has(pick.dataset.provider));
   }
   name.textContent=current.label+tr(' API 金鑰',' API key');
   if(typing!==key)key.value=credentials().apiKey;
   if(typing!==model)model.value=credentials().model;
   model.placeholder=current.model||tr('輸入模型名稱','Enter a model ID');
   hint.textContent=current.id==='anthropic'?tr('Claude Code 使用 API 金鑰時，填入相同的 ANTHROPIC_API_KEY。請勿貼上登入權杖。','Use the ANTHROPIC_API_KEY used by Claude Code. Do not paste a login token.'):
    current.id==='compatible'?tr('連線至 ','Connects to ')+base:
    current.id==='openrouter'?(direct?tr('預設 openrouter/free。也可直接填入其他模型 ID。','Defaults to openrouter/free. Enter another model ID to switch.'):tr('此站僅開放 openrouter/free。','This site allows openrouter/free only.')):
    tr('可直接使用預設模型，或換成帳戶可用的模型 ID。','Use the default or enter a model ID available to your account.');
   reset.disabled=!keys.has(current.id);removeAll.disabled=keys.size===0&&models.size===0;
  };
  dialog.refresh();dialog.showModal();
 }
 function field(stage=''){
  const group=node('div');group.className='ai-access';
  const picker=node('select');picker.className='ai-provider';
  for(const item of choices){
   const option=node('option',item.label);option.value=item.id;picker.append(option);
  }
  const input=password(stage?'':'generation-key');
  const settings=button('','',open);settings.className='ai-configure';
  const info=node('small');
  picker.onchange=()=>select(picker.value);
  input.oninput=()=>{put(input.value,Boolean(stage));sync(input);};
  group.refresh=typing=>{
   const data=credentials();
   picker.value=current.id;picker.ariaLabel=tr('AI 服務','AI provider');
   settings.textContent=tr('金鑰設定','Key settings');
   input.ariaLabel=current.label+tr(' API 金鑰',' API key');
   input.placeholder=data.apiKey?tr('已填入金鑰','Key set'):tr('貼上 API 金鑰','Paste API key');
   if(typing!==input)input.value='';
   info.textContent=(current.id==='compatible'?base+' · ':'')+(data.model||tr('請在金鑰設定填入模型 ID','Enter a model ID in Key settings'));
  };
  group.append(picker,input,settings,info);group.refresh();
  return group;
 }
 function configureVoice(id,onDone){
  select(id);
  dialog.addEventListener('close',onDone,{once:true});
  open();
 }
 const voiceKey=id=>['gemini','xai'].includes(id)?keys.get(id)?.value||'':'';
 return {credentials,field,closeStudio,sync,configureVoice,voiceKey};
}
