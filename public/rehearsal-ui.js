/** @returns {any} */
function node(tag,attributes={},text=''){const element=document.createElement(tag);for(const [key,value] of Object.entries(attributes)){if(key==='class')element.className=value;else element.setAttribute(key,String(value));}if(text)element.textContent=text;return element;}
function button(text,action,id=''){const element=node('button',{type:'button',...(id?{id}:{})},text);element.addEventListener('click',action);return element;}
const namespace=document.querySelector('meta[name="storage-namespace"]')?.getAttribute('content')||'standalone';
let databasePromise;
function audioDatabase(){return databasePromise??=new Promise((resolve,reject)=>{const request=indexedDB.open(`slides-helper-narration-${namespace}`,1);request.onupgradeneeded=()=>request.result.createObjectStore('audio',{keyPath:'key'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function readClip(key){const db=await audioDatabase();return new Promise((resolve,reject)=>{const request=db.transaction('audio').objectStore('audio').get(key);request.onsuccess=()=>resolve(request.result?.blob||null);request.onerror=()=>reject(request.error);});}
async function saveClip(key,blob){const db=await audioDatabase();return new Promise((resolve,reject)=>{const tx=db.transaction('audio','readwrite'),store=tx.objectStore('audio');store.put({key,blob,created:Date.now()});const request=store.getAll();request.onsuccess=()=>{const entries=request.result.sort((a,b)=>b.created-a.created);let bytes=0;entries.forEach((entry,index)=>{bytes+=entry.blob.size;if(index>=8||bytes>40*1024*1024)store.delete(entry.key);});};tx.oncomplete=()=>resolve(undefined);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}

/** @param {{getSlide:Function,getLanguage:Function,update:Function,onSectionChange:Function,onAudioPlay:Function,notify:Function}} context */
export function setupRehearsal(context){
 const text=(zh,en)=>context.getLanguage()==='en'?en:zh;
 const staticMode=document.querySelector('meta[name="slides-mode"]')?.getAttribute('content')==='static';
 let session=0,selected=0,slideId='',lastKey='',audioUrl='',clip=null,controller=null,capability=null,voice='',rate=175;
 const details=node('details',{id:'speaker-sections',class:'speaker-sections'}),summary=node('summary'),intro=node('p',{class:'small'}),list=node('div',{id:'section-list'}),actions=node('div',{class:'speaker-controls'});
 details.append(summary,intro,list,actions);document.getElementById('speaker-fields')?.append(details);
 const add=button('',()=>addSections(['talk']),'section-add'),demo=button('',()=>addSections(['demo']),'section-add-demo'),pair=button('',()=>addSections(['talk','demo']),'section-add-pair');actions.append(add,demo,pair);
 const narration=node('div',{class:'narration-controls'}),narrationTitle=node('h3'),select=node('select',{id:'narration-section','aria-label':'Narration section'}),voiceSelect=node('select',{id:'narration-voice','aria-label':'Local CPU voice'}),speed=node('input',{id:'narration-rate',type:'number',min:80,max:300,value:175,'aria-label':'Narration words per minute'}),generate=button('',()=>void generateClip(),'section-narrate'),cancel=button('',()=>controller?.abort(),'section-narrate-cancel'),audio=node('audio',{id:'section-audio',controls:'',preload:'metadata'}),download=node('a',{id:'section-audio-download',download:'narration.wav',class:'quiet'}),hint=node('p',{class:'small',id:'narration-status'});
 const narrationActions=node('div',{class:'speaker-controls'});narrationActions.append(generate,cancel,download);narration.append(narrationTitle,select,voiceSelect,speed,narrationActions,audio,hint);details.append(narration);
 const live=node('div',{id:'live-section-controls'}),liveSelect=node('select',{id:'live-section','aria-label':'Speaker section'}),liveActions=node('div',{class:'speaker-controls'}),prev=button('←',()=>choose(selected-1),'section-previous'),next=button('→',()=>choose(selected+1),'section-next'),kind=node('span',{id:'live-section-kind',class:'small'}),liveAudio=node('audio',{id:'live-section-audio',controls:'',preload:'metadata'});
 liveActions.append(prev,kind,next);live.append(liveSelect,liveActions,liveAudio);document.querySelector('.speaker-panel')?.prepend(live);
 for(const player of [audio,liveAudio]){player.style.width='100%';player.addEventListener('play',()=>{context.onAudioPlay();for(const other of [audio,liveAudio])if(other!==player)other.pause();});}
 select.addEventListener('change',()=>choose(Number(select.value)));liveSelect.addEventListener('change',()=>choose(Number(liveSelect.value)));
 voiceSelect.addEventListener('change',()=>{voice=voiceSelect.value;void loadClip();});speed.addEventListener('change',()=>{rate=Math.max(80,Math.min(300,Number(speed.value)||175));speed.value=String(rate);void loadClip();});
 function current(){const slide=context.getSlide();if(slide?.id!==slideId){slideId=slide?.id||'';selected=0;stop();lastKey='';}selected=Math.max(0,Math.min(selected,(slide?.sections?.length||1)-1));return slide?.sections?.[selected]||null;}
 function stop(){for(const player of [audio,liveAudio])player.pause();}
 function key(){const slide=context.getSlide(),section=current();return JSON.stringify([slide?.id,section?.id||'notes',section?.script??slide?.notes??'',voice,rate]);}
 function setClip(blob){stop();if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=blob?URL.createObjectURL(blob):'';clip=blob;for(const player of [audio,liveAudio]){if(audioUrl)player.src=audioUrl;else player.removeAttribute('src');player.hidden=!audioUrl;}download.hidden=!audioUrl;if(audioUrl)download.href=audioUrl;else download.removeAttribute('href');}
 function choose(index){const sections=context.getSlide()?.sections||[];if(!sections.length)return;selected=Math.max(0,Math.min(index,sections.length-1));stop();renderSelectors();context.onSectionChange();void loadClip();}
 function apply(sections){try{context.update({sections});context.onSectionChange();}catch(error){context.notify(error.message);}}
 function addSections(kinds){const slide=context.getSlide();if(!slide)return;const sections=structuredClone(slide.sections||[]);if(sections.length+kinds.length>50)return context.notify(text('每頁最多50個講稿段落。','A slide supports at most 50 sections.'));for(const kind of kinds)sections.push({id:crypto.randomUUID(),title:kind==='demo'?text('現場示範','Live demonstration'):text('講解','Talk'),script:sections.length?'':slide.notes,duration:kind==='demo'?120:slide.duration,kind});selected=sections.length-kinds.length;apply(sections);}
 function render(){
  const slide=context.getSlide();details.hidden=!slide;if(!slide)return;current();
  summary.textContent=text('分段講稿、示範與語音','Sections, demonstrations and narration');intro.textContent=text('每段有自己的講稿與時間。沒有分段時，沿用整頁講者筆記。','Each section has its own script and timing. Slides without sections use the original speaker notes.');
  add.textContent=text('新增講解','Add talk');demo.textContent=text('新增示範','Add demo');pair.textContent=text('新增講解＋示範','Add talk + demo');list.replaceChildren();
  (slide.sections||[]).forEach((section,index)=>{
   const row=node('fieldset',{'data-section-id':section.id,class:'section-editor'}),legend=node('legend',{},`${index+1} · ${section.title}`);row.style.minWidth='0';row.style.border='1px solid var(--line)';row.style.marginBottom='16px';row.append(legend);
   for(const [field,label,tag] of [['title',text('段落標題','Section title'),'input'],['script',text('講稿','Script'),'textarea'],['duration',text('目標秒數','Target seconds'),'input'],['kind',text('段落類型','Section type'),'select']]){
    const wrap=node('label'),name=node('span',{},label),control=node(tag,{'data-section-field':field,'data-section-index':index});
    if(field==='kind'){control.append(node('option',{value:'talk'},text('講解','Talk')),node('option',{value:'demo'},text('現場示範','Live demonstration')));}
    if(field==='duration'){control.type='number';control.min='0';control.max='3600';}if(field==='title')control.maxLength=300;if(field==='script'){control.maxLength=20000;control.rows=3;}control.value=String(section[field]);
    control.addEventListener('change',()=>{const sections=structuredClone(context.getSlide().sections);sections[index][field]=field==='duration'?Math.max(0,Math.min(3600,Number(control.value)||0)):control.value;apply(sections);});wrap.append(name,control);row.append(wrap);
   }
   const controls=node('div',{class:'speaker-controls'});
   const chooseButton=button(text('演練此段','Rehearse section'),()=>choose(index));chooseButton.setAttribute('aria-pressed',String(selected===index));
   const up=button('↑',()=>{const sections=structuredClone(context.getSlide().sections);[sections[index-1],sections[index]]=[sections[index],sections[index-1]];selected=index-1;apply(sections);});up.disabled=index===0;up.setAttribute('aria-label',text('段落上移','Move section up'));
   const down=button('↓',()=>{const sections=structuredClone(context.getSlide().sections);[sections[index+1],sections[index]]=[sections[index],sections[index+1]];selected=index+1;apply(sections);});down.disabled=index===(slide.sections.length-1);down.setAttribute('aria-label',text('段落下移','Move section down'));
   const remove=button(text('刪除此段','Delete section'),()=>{const sections=structuredClone(context.getSlide().sections);sections.splice(index,1);apply(sections);});controls.append(chooseButton,up,down,remove);row.append(controls);list.append(row);
  });
  narrationTitle.textContent=text('可下載的本機配音','Downloadable local narration');generate.textContent=text('產生此段配音','Generate section audio');cancel.textContent=text('取消','Cancel');download.textContent=text('下載 WAV','Download WAV');
  if(!voice){voice=context.getLanguage()==='en'?'en-us':'cmn';}
  if(!voiceSelect.options.length){for(const [id,label] of [['en-us','English (US)'],['en-gb','English (UK)'],['cmn','中文（普通話）'],['yue','中文（粵語）'],['es','Español'],['fr','Français'],['de','Deutsch']])voiceSelect.append(node('option',{value:id},label));voiceSelect.value=voice;}
  renderSelectors();void loadClip();void capabilities();
 }
 function renderSelectors(){
  const slide=context.getSlide(),sections=slide?.sections||[];for(const control of [select,liveSelect]){control.replaceChildren();if(!sections.length)control.append(node('option',{value:0},text('整頁講稿','Whole-slide notes')));else sections.forEach((section,index)=>control.append(node('option',{value:index},`${index+1}. ${section.title}`)));control.value=String(selected);control.disabled=!sections.length;}
  const section=current();kind.textContent=section?.kind==='demo'?text('現場示範','Live demo'):text('講解','Talk');prev.disabled=selected<=0;next.disabled=selected>=sections.length-1;live.hidden=!sections.length&&!audioUrl;
 }
 function liveRender(){if(!voice)voice=context.getLanguage()==='en'?'en-us':'cmn';current();renderSelectors();void loadClip();}
 function status(){cancel.hidden=!controller;generate.disabled=Boolean(controller)||staticMode||capability?.available===false;hint.textContent=controller?text('正在使用本機 CPU 合成，可隨時取消。','Synthesizing on the local CPU. You can cancel.'):staticMode?text('GitHub Pages 可使用裝置朗讀；可下載的配音需啟動本機版並安裝 eSpeak NG。','Use device voices on GitHub Pages. Downloadable narration needs the local app and eSpeak NG.'):capability?.available===false?text('請安裝 eSpeak NG 以產生可下載配音。仍可使用上方裝置朗讀。','Install eSpeak NG for downloadable narration. Device voices remain available above.'):clip?text('配音已保留在此瀏覽器，可播放或下載。','Audio is cached in this browser for playback or download.'):text('講稿只在本機處理。每次最多6,000字，可調整聲音與語速。','Scripts stay local. Each audio request supports up to 6,000 characters.');}
 async function capabilities(){if(staticMode||capability!==null){status();return;}capability={available:true};try{const response=await fetch(new URL('./api/narration',location.href),{signal:AbortSignal.timeout(5000)});if(!response.ok)throw new Error('Unavailable');capability=await response.json();}catch{capability={available:false};}status();}
 async function loadClip(){const ticket=session,cacheKey=key();if(cacheKey===lastKey){status();return;}lastKey=cacheKey;controller?.abort();setClip(null);try{const stored=await readClip(cacheKey);if(ticket===session&&key()===cacheKey&&!controller)setClip(stored);}catch{/* Cache failure does not disable generation or download. */}status();}
 async function generateClip(){
  if(controller)return;const section=current(),script=section?.script??context.getSlide()?.notes??'';if(!script.trim())return context.notify(text('請先填寫講稿。','Add a script first.'));if(script.length>6000)return context.notify(text('配音每次最多6,000字，請拆成較短段落。','Split this script into sections of at most 6,000 characters.'));
  const cacheKey=key(),request=new AbortController();controller=request;status();
  try{const response=await fetch(new URL('./api/narration',location.href),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:script,voice,rate}),signal:AbortSignal.any([request.signal,AbortSignal.timeout(30000)])});if(!response.ok){const error=await response.json();throw new Error(error.error||'Narration failed');}const blob=await response.blob();if(controller!==request||request.signal.aborted||key()!==cacheKey)return;setClip(blob);lastKey=cacheKey;try{await saveClip(cacheKey,blob);}catch{context.notify(text('配音已完成，但瀏覽器空間不足；請下載保存。','Audio is ready but browser storage is full. Download a copy.'));}}
  catch(error){if(controller===request)context.notify(error.name==='AbortError'?text('已取消配音。','Narration cancelled.'):error.message);}
  finally{if(controller===request){controller=null;status();renderSelectors();}}
 }
 window.addEventListener('pagehide',()=>{controller?.abort();stop();if(audioUrl)URL.revokeObjectURL(audioUrl);if(databasePromise)void databasePromise.then(db=>db.close()).catch(()=>{});});
 function deactivate(){
  session++;controller?.abort();controller=null;lastKey='';slideId='';selected=0;
  setClip(null);details.open=false;
 }
 status();return {render,liveRender,current,choose,stop,deactivate,refreshScript:loadClip};
}
