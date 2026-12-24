// The scene supplies field addresses, never text lookups. Repeated labels and
// identical numbers remain independent. Normal field handlers own all writes.
export function studioText({preview,inputs,tr,make,getDeck,flushEdits,apply,notify,reset}){
 const bar=make('div','','studio-text-tools');
 const undo=make('button',tr('復原文字','Undo text edit'),'quiet');
 undo.id='slide-text-undo';undo.hidden=true;
 const choose=make('button',tr('選擇文字','Choose text'));
 choose.id='slide-text-choose';
 choose.onclick=()=>{
  const dialog=make('dialog'),head=make('div','','section-head');
  dialog.id='slide-text-list';dialog.ariaLabel=choose.textContent;
  const cancel=make('button',tr('取消','Cancel'),'quiet');
  cancel.onclick=()=>dialog.close();
  head.append(make('h2',choose.textContent),cancel);dialog.append(head);
  // Use the live scene so the list always reflects the current layout.
  for(const element of preview.querySelectorAll('[data-edit]')){
   const label=element.dataset.caption;
   const option=make('button');
   option.append(make('span',label,'small'),make('span',element.textContent));
   option.onclick=()=>{dialog.close();if(preview.contains(element))element.onclick();};
   dialog.append(option);
  }
  dialog.onclose=()=>dialog.remove();
  preview.closest('#workflow').append(dialog);dialog.showModal();
 };
 bar.append(make('span',tr('點選投影片文字即可修改','Select text on the slide to edit')),choose,undo);
 preview.after(bar);
 const clearUndo=()=>{undo.hidden=true;undo.onclick=null;};
 preview.parentElement.addEventListener('input',clearUndo);
 const change=(input,value)=>{
  input.value=value;
  input.dispatchEvent(new Event('input',{bubbles:true}));
 };
 function edit(element,node,control,folded){
  try{flushEdits();}catch(error){notify(error.message);return;}
  const before=getDeck(),initial=control.value;
  const dialog=make('dialog'),form=make('form'),label=make('label');
  dialog.id='slide-text-editor';
  const heading=make('h2',tr('修改投影片文字','Edit slide text'));
  heading.id='slide-text-heading';dialog.setAttribute('aria-labelledby',heading.id);
  const editor=control.cloneNode(false);
  editor.id='slide-text-entry';editor.value=initial;
  const number=editor.type==='number';
  const percent=number&&/[%％]$/.test(node.text);
  const name=element.dataset.caption;
  label.append(make('span',name+(percent?' (%)':'')),editor);
  const actions=make('div','','dialog-actions'),cancel=make('button',tr('取消','Cancel'));
  const save=make('button',tr('套用','Apply'),'primary');
  save.id='slide-text-save';cancel.type='button';cancel.onclick=()=>dialog.close();
  actions.append(cancel,save);form.append(label,actions);dialog.append(heading,form);
  if(number){editor.min='-1000000000000';editor.max='1000000000000';}
  else editor.maxLength=editor.maxLength>0?editor.maxLength:({label:1000,detail:6000,column:300,cell:1500,caption:1000,eyebrow:300})[node.edit.replace(/^item\.\d+\./,'').split('.')[0]]||8000;
  editor.oninput=()=>{save.disabled=!editor.value.trim()||editor.value===initial||!editor.validity.valid;};
  editor.oninput();
  form.onsubmit=event=>{
   event.preventDefault();
   if(save.disabled)return;
   dialog.close();
   if(before!==getDeck()||!control.isConnected||!preview.contains(element)||initial!==control.value||control.disabled){
    notify(tr('頁面已變更，請重新選取文字。','The slide changed. Select the text again.'));return;
   }
   try{
    change(control,editor.value);
    // A folded heading is shown once but drives both title and first item.
    if(folded&&node.edit==='title'&&inputs.get('item.0.label')?.value===initial)change(inputs.get('item.0.label'),editor.value);
    if(folded&&node.edit==='item.0.label'&&inputs.get('title').value===initial)change(inputs.get('title'),editor.value);
    flushEdits();
   }catch(error){reset();notify(error.message);return;}
   const after=getDeck();
   undo.hidden=false;
   undo.onclick=()=>{
    clearUndo();
    if(getDeck()===after)apply(before);
   };
   requestAnimationFrame(()=>preview.querySelector('[data-edit="'+node.edit+'"]')?.focus({preventScroll:true}));
  };
  dialog.onclose=()=>dialog.remove();
  preview.closest('#workflow').append(dialog);dialog.showModal();editor.select();
 }
 return (element,node,folded)=>{
  const control=inputs.get(node.edit);
  if(!control||control.readOnly||!preview.parentElement.contains(control))return;
  const [kind,index,field]=node.edit.split('.');
  const name=control.closest('label').querySelector('span').textContent;
  const rowLabel=kind==='item'&&field==='value'?inputs.get('item.'+index+'.label')?.value:'';
  element.dataset.caption=kind==='item'?(rowLabel||String(Number(index)+1))+' · '+name:name;
  element.dataset.edit=node.edit;
  element.setAttribute('role','button');
  element.setAttribute('tabindex','0');
  element.setAttribute('aria-label',tr('修改','Edit')+' '+node.text);
  element.onclick=()=>edit(element,node,control,folded);
  element.onkeydown=event=>{
   if(event.key==='Enter'||event.key===' '){event.preventDefault();element.onclick();}
  };
 };
}
