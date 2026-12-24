import {editRegion} from './core/deck.js';

function el(tag,text=''){
 const node=document.createElement(tag);
 node.textContent=text;
 return node;
}

export function chooseImportMode(zh){
 const dialog=document.createElement('dialog');
 dialog.id='pptx-mode';
 const heading=el('h2',zh?'要怎麼編輯這份 PowerPoint？':'How would you like to edit this PowerPoint?');
 heading.id='pptx-mode-title';
 dialog.setAttribute('aria-labelledby',heading.id);
 dialog.append(heading,el('p',zh?'匯入為新簡報，原檔不會變動。':'Import a copy. Your original file stays intact.'));
 const choices=zh?[
  ['editable','保留版面，分區編輯','直接修改可辨識的文字、數字和表格內容。其餘區域保留為圖片。'],
  ['visual','保留整頁外觀','每頁轉成圖片。可以編輯講稿及加上圖示。'],
  ['text','抽取文字重新排版','重新編排標題和文字，不保留原圖與圖表。']
 ]:[
  ['editable','Edit content in place','Change supported text, numbers and table cells. Other artwork stays in the background.'],
  ['visual','Preserve the rendered page','Keep each slide as an image. Add icons and edit the speaker notes.'],
  ['text','Reflow as text','Rebuild titles and text in a new layout. Images and charts are omitted.']
 ];
 for(const [value,title,detail] of choices){
  const option=document.createElement('button');
  option.dataset.importMode=value;
  option.append(el('strong',title),el('span',detail));
  option.onclick=()=>dialog.close(value);
  dialog.append(option);
 }
 const cancel=document.createElement('button');
 cancel.textContent=zh?'取消':'Cancel';
 cancel.onclick=()=>dialog.close();
 dialog.append(cancel);
 document.body.append(dialog);
 return new Promise(resolve=>{
  // Escape fires cancel synchronously but queues close until the next frame.
  // Remove the old picker before the same file can be chosen again.
  dialog.oncancel=event=>{event.preventDefault();dialog.close();dialog.remove();resolve('');};
  dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue);};
  dialog.showModal();
 });
}

// The same controls drive a canvas edit or a staged revision. Always read the
// latest slide so an intervening icon or speaker edit survives the next input.
export function regionEditor(preview,getSlide,apply,zh,studio=false){
 const panel=el('section');
 panel.className='region-editor';
 const {regions,lockedRegions}=getSlide();
 const count=regions.length;
 const info=el('p',count
  ?(zh?`可修改 ${count} 區 · 在圖上點文字，或從清單選擇。`:`${count} editable areas · Click text or choose an area below.`)
  :(zh?'這頁無法安全分離文字，已保留整頁圖片。':'This page is preserved as an image because text could not be separated safely.'));
 if(count&&lockedRegions)info.append(zh?` 另有 ${lockedRegions} 區保留為圖片。`:` ${lockedRegions} areas stay in the image.`);
 panel.append(info);
 if(!count)return panel;
 const list=document.createElement('select');
 const input=document.createElement('textarea');
 const restore=document.createElement('button');
 const prefix=studio?'studio-region':'region';
 list.id=prefix+'-select';
 input.id=prefix+'-input';
 input.rows=2;
 restore.id=prefix+'-restore';
 restore.type='button';
 list.ariaLabel=zh?'可編輯區域':'Editable areas';
 input.ariaLabel=zh?'修改區域內容':'Edit area text';
 restore.textContent=zh?'還原這區原文':'Restore original text';
 const roles=zh?{title:'標題',cell:'儲存格',text:'文字'}:{title:'Title',cell:'Cell',text:'Text'};
 regions.forEach((r,i)=>list.add(new Option(`${i+1} · ${roles[r.role]} · ${r.original.slice(0,46)}`,String(i))));
 const status=el('p');
 status.setAttribute('role','alert');
 const area=()=>getSlide().regions[list.selectedIndex];
 function choose(){
  const r=area();
  input.maxLength=r.role==='title'?300:2000;
  input.value=r.text;
  restore.disabled=r.original===r.text;
  status.textContent='';
  input.removeAttribute('aria-invalid');
 }
 function change(){
  try{
   const updated=editRegion(getSlide(),list.selectedIndex,input.value);
   apply(updated);
   restore.disabled=area().original===input.value;
   status.textContent='';
   input.removeAttribute('aria-invalid');
  }catch(error){
   status.textContent=error.message;
   input.setAttribute('aria-invalid','true');
   input.value=area().text;
  }
 }
 input.addEventListener('input',change);
 list.onchange=choose;
 restore.onclick=()=>{input.value=area().original;change();input.focus();};
 preview.onclick=event=>{
  const target=event.target.closest('[data-region]');
  if(!target||!panel.isConnected)return;
  list.selectedIndex=Number(target.dataset.region);
  choose();
  input.focus();input.select();
 };
 choose();
 panel.append(list,input,restore,status);
 return panel;
}
