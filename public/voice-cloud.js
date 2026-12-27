import {normalizeVoice} from './voice-capture.js';

const choices={
 gemini:['Kore','Puck','Aoede','Charon','Zephyr','Leda','Sulafat'],
 xai:['ara','eve','leo','rex','sal','lumen','celeste']
};

export function setupCloudVoice({host,tr,settings,generate,confirmAction,fail}){
 host.innerHTML=`
  <details id="voice-cloud">
   <summary>${tr('雲端配音 · Gemini / Grok','Cloud speech · Gemini / Grok')}</summary>
   <p class="small">${tr('服務商可能收費。每段最多 600 字，補齊時略過已有錄音、現場示範、空白或過長的講稿。','Provider charges may apply. Fill gaps skips existing takes, live demos, empty scripts and sections over 600 characters.')}</p>
   <label>${tr('語音服務','Speech service')}
    <select id="voice-provider"><option value="gemini">Gemini 3.8 Flash TTS</option><option value="xai">Grok · xAI</option></select>
   </label>
   <button id="voice-keys" class="quiet"></button>
   <label>${tr('聲線','Voice')}<select id="voice-tone"></select></label>
   <label hidden>${tr('此服務已授權的聲音 ID','Authorized voice ID for this service')}
    <input id="voice-id" type="text" maxlength="160" autocomplete="off" spellcheck="false">
   </label>
   <div class="voice-bar">
    <button id="voice-cloud-one">${tr('配這一段','Voice this section')}</button>
    <button id="voice-cloud-all">${tr('補齊缺少的配音','Fill gaps')}</button>
   </div>
  </details>`;
 const get=id=>/** @type {any} */(host.querySelector('#voice-'+id));
 const provider=get('provider'),tone=get('tone'),custom=get('id'),keys=get('keys'),one=get('cloud-one'),all=get('cloud-all');
 const selected=()=>tone.value==='custom'?custom.value.trim():tone.value;
 let locked=true;
 function refresh(){
  const ready=!!settings.voiceKey(provider.value);
  custom.parentElement.hidden=tone.value!=='custom';
  keys.textContent=ready?tr('AI 金鑰已設定 · 管理','AI key set · Manage'):tr('設定 AI 金鑰','Set AI key');
  for(const control of [provider,tone,custom,keys])control.disabled=locked;
  one.disabled=all.disabled=locked||!ready||!selected();
 }
 function switchProvider(){
  custom.value='';
  const names=choices[provider.value];
  tone.replaceChildren(...names.map(name=>new Option(name,name)),new Option(tr('我的聲音 ID','My voice ID'),'custom'));
  refresh();
 }
 const preferred=settings.credentials().provider;
 if(preferred==='xai'||!settings.voiceKey('gemini')&&settings.voiceKey('xai'))provider.value='xai';
 switchProvider();
 keys.onclick=()=>settings.configureVoice(provider.value,refresh);
 provider.onchange=switchProvider;tone.onchange=custom.oninput=refresh;
 async function run(batch){
  if(one.disabled)return;
  const id=provider.value,voice=selected(),service=provider.selectedOptions[0].text;
  async function approve(pending,signal){
   if(pending.some(p=>!p.script||p.script.length>600))
    throw new Error(tr('請填入 1 至 600 字的講稿。','Provide a script of 1 to 600 characters.'));
   if(!/^[-A-Za-z0-9_]{1,160}$/.test(voice)||/^(sk-|AIza|xai-)/.test(voice))
    throw new Error(tr('請填入聲音 ID，金鑰請放在「AI 金鑰」。','Enter a voice ID. Put credentials in AI keys.'));
   const response=await fetch('./api/generation/status',{redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])});
   if(!response.ok)throw new Error(tr('無法查詢生成額度。','Could not check generation limits.'));
   const {remaining,limit}=await response.json();
   signal.throwIfAborted();
   const n=pending.length,chars=pending.reduce((sum,p)=>sum+p.script.length,0);
   if(remaining<n)throw new Error(tr('尚餘 '+remaining+' 次生成額度。請改成逐段配音或稍後補齊。','Only '+remaining+' attempts remain. Voice individual sections or try later.'));
   const replacing=pending[0].target.take?tr('成功後將取代本段錄音與畫記。',' Success replaces this take and ink.'):'';
   return confirmAction(tr('確認雲端配音','Confirm cloud narration'),
    tr('將 '+n+' 段講稿（'+chars+' 字）送至 '+service+'。服務商可能收費，取消後仍可能計費。每段占用一次生成額度，目前剩餘 '+remaining+' / '+limit+' 次。',
       'Send '+n+' section(s) ('+chars+' characters) to '+service+'. Charges may apply even if cancelled. One attempt per section, '+remaining+' / '+limit+' left.')+replacing,
    tr('同意並配音','Agree and generate'));
  }
  async function synthesize(text,signal){
   const apiKey=settings.voiceKey(id);
   if(!apiKey)throw new Error(tr('請重新設定 AI 金鑰。','Set your API key again.'));
   const active=AbortSignal.any([signal,AbortSignal.timeout(75000)]);
   const response=await fetch('./api/generation/voice',{method:'POST',signal:active,redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({provider:id,voice,text,apiKey,confirmCharge:true})});
   if(!response.ok){
    if(response.status===429)throw new Error(tr('正在生成或已達額度上限，請稍後再試。','Busy or quota reached. Try again later.'));
    if([401,402,403].includes(response.status))throw new Error(tr('請檢查金鑰、帳戶餘額和語音使用權。','Check key, billing and speech access.'));
    throw new Error(tr('配音失敗，請確認聲音 ID 與講稿後重試。','Speech failed. Check the voice ID and script.'));
   }
   const take=await normalizeVoice(await response.blob());
   active.throwIfAborted();return take;
  }
  try{await generate(synthesize,batch,approve);}
  catch(error){fail(error);}
 }
 one.onclick=()=>run(false);all.onclick=()=>run(true);
 return {busy(flag){locked=flag;refresh();}};
}
