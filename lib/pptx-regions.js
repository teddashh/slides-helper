import {XMLParser} from 'fast-xml-parser';
import {LIMITS,REGION_LIMIT} from '../core/deck.js';

const list=value=>value===undefined?[]:Array.isArray(value)?value:[value];
const metadata=XMLParser.getMetaDataSymbol().valueOf();
const attr=(node,key,fallback=0)=>Number(node?.['@_'+key]??fallback);
const flag=(node,key)=>['true','1'].includes(node?.['@_'+key]);

function bounds(transform){
  const start=transform?.['a:off'],end=transform?.['a:ext'];
  if(!start||!end||attr(transform,'rot')||flag(transform,'flipH')||flag(transform,'flipV'))return;
  return {x:attr(start,'x'),y:attr(start,'y'),w:attr(end,'cx'),h:attr(end,'cy')};
}

function style(run,paragraph,title){
  const base=paragraph?.['a:defRPr'],direct=run['a:rPr'];
  const props={...base,...direct};
  const fill=props['a:solidFill'];
  const rgb=fill?.['a:srgbClr']?.['@_val'];
  if(props['a:noFill']!==undefined||props['a:gradFill']||props['a:effectLst']||flag(props,'i')||attr(props,'baseline'))return;
  if(fill&&(!rgb||Object.keys(fill['a:srgbClr']).some(key=>key.startsWith('a:'))))return;
  const font=props['a:latin']?.['@_typeface'];
  const size=attr(props,'sz',title?3200:1800)*127;
  const color=/^[0-9a-f]{6}$/i.test(rgb)?'#'+rgb:'#111111';
  const alignment=paragraph?.['@_algn'];
  const align=alignment==='ctr'?'center':alignment==='r'?'right':'left';
  return {size,color,font:/^[a-zA-Z0-9 _-]{1,80}$/.test(font||'')?font:'Arial',bold:flag(props,'b'),align};
}

// Select simple DrawingML runs only. Unsupported formatting stays in the
// original rendering. No untrusted XML or active content enters a saved deck.
function readArea(body,box,role,xml,scale,offset,cell){
  const properties=body?.['a:bodyPr'];
  if(!box||!body||attr(properties,'rot')||(properties?.['@_vert']??'horz')!=='horz'||properties?.['a:prstTxWarp'])return;
  const ranges=[],lines=[];
  let appearance;
  for(const paragraph of list(body['a:p'])){
    const settings=paragraph?.['a:pPr'];
    if(!paragraph||paragraph['a:br']!==undefined||paragraph['a:fld']!==undefined||settings?.['a:buChar']||settings?.['a:buAutoNum']||flag(settings,'rtl'))return;
    let line='';
    for(const run of list(paragraph['a:r'])){
      const content=run?.['a:t'];
      if(typeof content!=='string')return;
      const format=style(run,settings,role==='title');
      if(!format)return;
      appearance??=format;
      if(Object.keys(format).some(key=>format[key]!==appearance[key]))return;
      const range=run[metadata];
      if(!range||!xml.startsWith('<a:r',range.startIndex)||!xml.startsWith('</a:r>',range.endIndex-6))return;
      line+=content;
      ranges.push(range);
    }
    lines.push(line);
  }
  const text=lines.join('\n');
  if(!appearance||!text.trim()||text.length>(role==='title'?LIMITS.title:2000))return;
  const inset=(key,amount)=>cell?attr(cell,'mar'+key,amount):attr(properties,key.toLowerCase()+'Ins',amount);
  const left=inset('L',91440),top=inset('T',45720);
  const x=offset.x+(box.x+left)*scale;
  let y=offset.y+(box.y+top)*scale;
  const w=(box.w-left-inset('R',91440))*scale;
  let h=(box.h-top-inset('B',45720))*scale;
  const size=appearance.size*scale;
  const height=size*1.25*lines.length;
  const anchor=(cell||properties)?.['@_anchor'];
  if(height<h&&(anchor==='ctr'||anchor==='b')){
    y+=(h-height)*(anchor==='ctr'?0.5:1);
    h=height;
  }
  if(![x,y,w,h,size].every(Number.isFinite)||x<0||y<0||x+w>1280.01||y+h>720.01||size<4||size>320||w<4||h<4)return;
  return {region:{role,text,original:text,...appearance,size,x,y,w:Math.min(w,1280-x),h:Math.min(h,720-y)},ranges};
}

function tableAreas(table,frame,add){
  const widths=list(table['a:tblGrid']?.['a:gridCol']).map(col=>attr(col,'w'));
  let y=frame.y;
  for(const row of list(table['a:tr'])){
    let x=frame.x;
    const h=attr(row,'h');
    for(const [i,cell] of list(row['a:tc']).entries()){
      const w=widths[i];
      const merged=flag(cell,'hMerge')||flag(cell,'vMerge')||attr(cell,'rowSpan',1)>1||attr(cell,'gridSpan',1)>1;
      add(cell['a:txBody'],merged?undefined:{x,y,w,h},'cell',cell['a:tcPr']||{});
      x+=w;
    }
    y+=h;
  }
}

// Flattening the background moves all editable text to the front. Preserve
// the original stacking whenever a later object could cover that text.
function coverBounds(transform){
  if(!transform)return;
  const box=bounds({...transform,'@_rot':0,'@_flipH':'0','@_flipV':'0'});
  if(!box||!Object.values(box).every(Number.isFinite)||box.w<0||box.h<0)return;
  const radians=attr(transform,'rot')*Math.PI/10800000;
  if(!Number.isFinite(radians))return;
  const sin=Math.abs(Math.sin(radians)),cos=Math.abs(Math.cos(radians));
  const w=box.w*cos+box.h*sin,h=box.w*sin+box.h*cos;
  return {x:box.x+(box.w-w)/2,y:box.y+(box.h-h)/2,w,h};
}

function frontLayers(tree,layout){
  const layers=[];
  for(const kind of ['p:sp','p:graphicFrame','p:pic','p:grpSp','p:cxnSp','mc:AlternateContent']){
    for(const shape of list(tree?.[kind])){
      const identity=shape?.['p:nvSpPr']??shape?.['p:nvGraphicFramePr']??shape?.['p:nvPicPr']??shape?.['p:nvGrpSpPr']??shape?.['p:nvCxnSpPr'];
      if(flag(identity?.['p:cNvPr'],'hidden'))continue;
      const placeholder=identity?.['p:nvPr']?.['p:ph'];
      const inherited=placeholder&&list(layout?.['p:sp']).find(s=>{
        const source=s['p:nvSpPr']?.['p:nvPr']?.['p:ph'];
        return source&&attr(source,'idx')===attr(placeholder,'idx');
      });
      const transform=shape?.['p:xfrm']??shape?.['p:spPr']?.['a:xfrm']??shape?.['p:grpSpPr']?.['a:xfrm']??inherited?.['p:spPr']?.['a:xfrm'];
      layers.push({shape,order:shape?.[metadata]?.startIndex,transform,cover:coverBounds(transform)});
    }
  }
  const front=new Map();
  // Bound intersection work for unusually dense drawings. Unknown stacking
  // and complex graphics remain part of the CPU render.
  if(layers.length>2048||layers.some(layer=>!Number.isInteger(layer.order)))return front;
  for(const {shape,order,transform} of layers){
    const box=bounds(transform);
    if(!box||(!shape['p:txBody']&&!shape['a:graphic']))continue;
    const covered=layers.some(({order:z,cover:b})=>z>order&&(!b||
      (box.x<b.x+b.w&&b.x<box.x+box.w&&box.y<b.y+b.h&&b.y<box.y+box.h)));
    if(!covered)front.set(shape,box);
  }
  return front;
}

// Hide just the selected runs before the normal CPU render. Rewriting an
// unordered XML tree here could change the z-order of unrelated pictures.
export function separateRegions(xml,tree,slideSize,titleShape,layout){
  const width=attr(slideSize,'cx'),height=attr(slideSize,'cy');
  const scale=Math.min(1280/width,720/height);
  const offset={x:(1280-width*scale)/2,y:(720-height*scale)/2};
  const regions=[],ranges=[];
  let lockedRegions=list(tree?.['p:grpSp']).length+list(tree?.['p:pic']).length;
  let bodyLength=0;
  function add(body,box,role,cell=undefined){
    if(!body)return;
    const area=regions.length<REGION_LIMIT&&readArea(body,box,role,xml,scale,offset,cell);
    if(!area||role!=='title'&&bodyLength+area.region.text.length>LIMITS.body){
      if(list(body['a:p']).some(p=>p?.['a:r']||p?.['a:fld']))lockedRegions++;
      return;
    }
    if(role!=='title')bodyLength+=area.region.text.length+1;
    regions.push(area.region);
    ranges.push(...area.ranges);
  }
  const visible=frontLayers(tree,layout);
  for(const shape of list(tree?.['p:sp'])){
    if(flag(shape['p:nvSpPr']?.['p:cNvPr'],'hidden'))continue;
    add(shape['p:txBody'],visible.get(shape),shape===titleShape?'title':'text');
  }
  for(const shape of list(tree?.['p:graphicFrame'])){
    if(flag(shape['p:nvGraphicFramePr']?.['p:cNvPr'],'hidden'))continue;
    const table=shape['a:graphic']?.['a:graphicData']?.['a:tbl'];
    const frame=visible.get(shape);
    if(table&&frame)tableAreas(table,frame,add);
    else lockedRegions++;
  }
  let start=0;
  const parts=[];
  for(const {startIndex,endIndex} of ranges.sort((a,b)=>a.startIndex-b.startIndex)){
    parts.push(xml.slice(start,startIndex));
    start=endIndex;
  }
  parts.push(xml.slice(start));
  return {xml:parts.join(''),regions,lockedRegions};
}
