import {designSlide,reviewDesign} from './design.js';
export function availableLayouts(outline){
 const content=[outline?.title,outline?.intent,...(outline?.keyPoints||[])].join(' '),points=outline?.keyPoints||[];
 /** @type {Array<[string,RegExp]>} */
 const rules=[['process',/step|process|sequence|first|next|步驟|流程|首先|接著/i],['timeline',/roadmap|timeline|milestone|\bQ[1-4]\b|時程|里程碑|季度|月份/i],['comparison',/compar|versus|\bvs\b|比較|優缺|選擇|方案/i],['cycle',/cycle|循環|週期/i],['hub',/network|relationship|hub|關係|網絡|中心/i],['metrics',/metric|revenue|growth|營收|成長|指標|%|％/i],['table',/table|matrix|表格|矩陣|\|/i]];
 const candidates=outline?.visual==='image'?['image','editorial','comparison']:['editorial','icon-grid','comparison','process','timeline','metrics','table','cycle','hub','quote'];
 if(outline?.layout==='cover'&&outline?.pinned&&points.length===0)return [{id:'cover',label:'cover',description:'A title page with the presentation byline'}];
 if(outline?.visual!=='image'&&points.length>=2&&points.every(point=>/^[^:：]+[:：]\s*-?\d+(?:\.\d+)?\s*[%％]?$/.test(point)))candidates.push('bar-chart');
 const baseScores=new Map(candidates.map((id,index)=>[id,candidates.length-index]));
 const score=id=>{
  let value=baseScores.get(id);
  for(const [name,pattern] of rules)if(id===name&&pattern.test(content))value+=30;
  if(id==='bar-chart')value+=35;
  if(id==='image'&&outline?.visual==='image')value+=100;
  if(id==='process'&&points.length>6)value-=40;
  if(id==='table'&&points.length>6)value+=20;
  return value;
 };
 return candidates.sort((a,b)=>score(b)-score(a)).slice(0,4).map(id=>({id,label:id.replace(/-/g,' '),description:id==='image'?'A supplied image with editable caption and title':`Arrange editable content as ${id.replace(/-/g,' ')}`}));
}

export const DIRECTIONS=['story','evidence','diagram'];
// Compare renderable compositions, never substitute a different page's content.
export function planReferences(plans,direction='story'){
 const recent=[];
 return plans.map((plan,index)=>{
  const points=plan.keyPoints,body=points.join('\n'),count=points.length;
  const fixed=plan.pinned||plan.visual==='image'||['cover','section'].includes(plan.layout);
  const pace=plan.layout==='cover'||plan.layout==='section'?'anchor':
   count>=4||body.length>180?'dense':count===1||recent.at(-1)?.pace==='dense'||index===plans.length-1?'breathing':'standard';
  const preferred=availableLayouts(plan).map(item=>item.id);
  const lead=direction==='evidence'&&preferred.includes('bar-chart')?'bar-chart':preferred[0];
  const subject={title:plan.title,body};
  const choices=fixed?[plan.pinned?plan.layout:plan.visual==='image'?'image':plan.layout]:
   [...new Set([...preferred,plan.layout,'editorial','comparison','icon-grid','quote'])];
  const ranked=choices.filter(id=>fixed||(
    (id!=='image')&&(id!=='quote'||body.length<=190&&count<=2)&&
    (id!=='table'||body.includes('|'))&&(id!=='bar-chart'||lead===id)&&
    (id!=='icon-grid'||count<=6)&&(id!=='comparison'||count>=2)
  )).map(id=>{
   let score=id===lead?(id==='editorial'?3:24):id===plan.layout?2:0;
   if(direction==='story'&&id===(pace==='breathing'&&index>0?'quote':'editorial'))score+=10;
   if(direction==='diagram'&&id==='icon-grid')score+=12;
   if(direction==='evidence'&&id==='comparison')score+=10;
   if(pace==='dense'&&id==='editorial')score+=4;
   if(recent.at(-1)?.layout===id)score-=15;
   if(recent.at(-2)?.layout===id)score-=3;
   if(!fixed&&!reviewDesign({...subject,design:designSlide(subject,id)}).pass)score-=100;
   return {id,score};
  }).sort((a,b)=>b.score-a.score);
  const candidates=ranked.slice(0,4).map(item=>item.id);
  const ref={id:plan.id,pace,layout:candidates[0],candidates};
  recent.push(ref);
  return ref;
 });
}
