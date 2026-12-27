import {createEdition,editionSlide,editionTitle,suggestPages} from './core/editions.js';
import {WORKFLOW_LIMITS} from './core/workflow-schema.js';
import {renderSlide} from './render.js';

function button(text,click){
 const el=document.createElement('button');el.type='button';el.textContent=text;el.onclick=click;return el;
}

export function setupEditions({getDeck,getTheme,getLanguage,onCreate,notify}){
 const tr=(zh,en)=>getLanguage()==='zh'?zh:en;
 const open=button('',show);
 open.id='edition-open';document.getElementById('editor-downloads').prepend(open);
 const translate=()=>{open.textContent=tr('建立分眾版','Create audience edition');};
 translate();
 new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});

 function show(){
  const source=getDeck();
  if(!source||source.workflow?.stage==='outline')return notify(tr('先確認大綱與投影片。','Approve the outline first.'));
  const dialog=document.createElement('dialog');dialog.id='edition-dialog';
  const form=document.createElement('form'),title=document.createElement('h2');
  title.id='edition-heading';title.textContent=open.textContent;dialog.setAttribute('aria-labelledby',title.id);
  const fields=document.createElement('div');fields.className='edition-fields';
  const field=(name,text,control)=>{
   control.id='edition-'+name;
   const label=document.createElement('label');label.append(text,control);fields.append(label);return control;
  };
  const purpose=field('purpose',tr('報告用途','Purpose'),document.createElement('select'));
  const profiles=[
   ['executive_report',tr('決策簡報','Decision brief'),tr('主管','Executives'),tr('決策與數據優先，並列比較選項。','Lead with decisions and figures. Compare options side by side.')],
   ['project_report',tr('專案報告','Project report'),tr('專案團隊','Project team'),tr('優先選進度與風險頁，凸顯每頁首要重點。','Prioritize progress and risks. Emphasize the first point.')],
   ['training',tr('教學訓練','Workshop'),tr('新進同仁','New hires'),tr('保留教學順序，將要點排成編號步驟。','Keep lessons in sequence and show numbered steps.')]
  ];
  for(const [id,label] of profiles)purpose.add(new Option(label,id));
  const audience=field('audience',tr('聽眾','Audience'),document.createElement('input'));
  audience.required=true;audience.maxLength=100;
  const count=field('count',tr('建議選頁數','Suggest pages'),document.createElement('input'));
  const max=Math.min(WORKFLOW_LIMITS.slides,source.slides.length);
  count.type='number';count.min='1';count.max=String(max);count.required=true;
  const layout=field('layout',tr('文字頁版型','Text layouts'),document.createElement('select'));
  layout.add(new Option(tr('依用途調整','Adapt to purpose'),'adapt'));
  layout.add(new Option(tr('保留原版','Keep original'),'original'));
  const hint=document.createElement('p'),workspace=document.createElement('div');
  workspace.className='edition-workspace';
  const list=document.createElement('ol');list.id='edition-pages';
  const sample=document.createElement('div'),frame=document.createElement('div'),caption=document.createElement('p');
  frame.id='edition-preview';frame.className='slide-frame';caption.setAttribute('role','status');
  sample.append(frame,caption);workspace.append(list,sample);
  const info=document.createElement('p');
  info.textContent=tr('可勾選、排序與點標題預覽。新草稿保留選頁的講稿和圖像，錄音與原始素材留在原檔。','Check pages, reorder them or click a title to preview. The draft includes selected notes and graphics. Recordings and source files stay in the original.');
  const actions=document.createElement('div');actions.className='dialog-actions';
  const submit=document.createElement('button');submit.className='primary';submit.id='edition-create';
  actions.append(button(tr('取消','Cancel'),()=>dialog.close()),submit);
  form.append(title,fields,hint,workspace,info,actions);dialog.append(form);

  let pages=[],current=0,preset='';
  function preview(page){
   current=page;
   const i=pages.indexOf(page);
   list.querySelector('[aria-current]')?.removeAttribute('aria-current');
   list.querySelector(`[data-page="${page}"] button`)?.setAttribute('aria-current','true');
   frame.hidden=!page;
   submit.disabled=!pages.length||!audience.value.trim();
   if(!page){caption.textContent=tr('請至少勾選一頁。','Select at least one slide.');return;}
   const original=source.slides[page-1];
   const slide=i<0?original:editionSlide(original,purpose.value,layout.value,source.brand);
   const name=i<0?source.title:editionTitle(source.title,audience.value);
   renderSlide(frame,slide,getTheme(),i<0?page-1:i,i<0?source.slides.length:pages.length,name);
   const position=i<0?tr('未選取','Excluded'):`${i+1} / ${pages.length}`;
   caption.textContent=position+' · '+(slide===original?tr('原版型','Original layout'):tr('已調整版型','Adapted layout'));
  }
  function refresh(page,focus=''){
   list.replaceChildren();
   count.value=String(pages.length);
   submit.textContent=tr(`建立 ${pages.length} 頁草稿`,`Create draft (${pages.length})`);
   const order=pages.concat(source.slides.map((_,i)=>i+1).filter(p=>!pages.includes(p)));
   for(const number of order){
    const i=pages.indexOf(number),row=document.createElement('li');
    row.dataset.page=String(number);
    const checkbox=document.createElement('input');
    const label=number+' · '+(source.slides[number-1].title||tr('未命名','Untitled'));
    checkbox.type='checkbox';checkbox.checked=i>=0;checkbox.ariaLabel=label;
    checkbox.disabled=i<0&&pages.length>=max;
    checkbox.onchange=()=>{
     if(i>=0)pages.splice(i,1);else pages.push(number);
     refresh(i>=0?pages[Math.min(i,pages.length-1)]:number);
     list.querySelector(`[data-page="${number}"]`)?.querySelector('input')?.focus();
    };
    const pick=button(label,()=>preview(number));pick.title=label;
    row.append(checkbox,pick);
    if(i>=0)for(const step of [-1,1]){
     const target=i+step;
     const move=button(step<0?'↑':'↓',()=>{
      [pages[i],pages[target]]=[pages[target],pages[i]];refresh(number,String(step));
     });
     move.ariaLabel=(step<0?tr('上移','Move up'):tr('下移','Move down'))+' '+label;
     move.disabled=target<0||target>=pages.length;move.dataset.move=String(step);row.append(move);
    }
    list.append(row);
   }
   preview(page);
   if(focus){
    const row=list.querySelector(`[data-page="${page}"]`);
    const move=/** @type {HTMLButtonElement} */(row.querySelector(`[data-move="${focus}"]:enabled`));
    (move||row.querySelector('button')).focus();
   }
  }
  function suggest(reset){
   if(reset){
    const [, ,name,description]=profiles[purpose.selectedIndex];
    if(!audience.value.trim()||audience.value===preset)audience.value=name;
    preset=name;hint.textContent=description;
   }
   pages=suggestPages(source.slides,purpose.value,reset?undefined:count.valueAsNumber);
   refresh(pages[0]);list.scrollTop=0;
  }
  purpose.onchange=()=>suggest(true);
  count.oninput=()=>{if(count.validity.valid)suggest(false);};
  audience.oninput=layout.onchange=()=>preview(current);
  form.onsubmit=event=>{
   event.preventDefault();
   if(submit.disabled)return;
   if(getDeck()!==source){dialog.close();notify(tr('簡報已變更，請重新選頁。','The deck changed. Select your pages again.'));return;}
   try{
    const candidate=createEdition(source,{audience:audience.value,purpose:purpose.value,pages,format:layout.value});
    if(onCreate(candidate)!==false)dialog.close();
   }catch(error){caption.textContent=error.message;}
  };
  dialog.onclose=()=>dialog.remove();
  suggest(true);document.body.append(dialog);dialog.showModal();
 }
}
