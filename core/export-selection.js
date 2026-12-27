import {LIMITS,ValidationError,validateDeck} from './deck.js';

function checkTotal(total){
  if(!Number.isInteger(total)||total<1||total>LIMITS.slides)throw new ValidationError('Invalid source slide count');
}

/** One-based, inclusive ranges. Resolve overlaps once, in presentation order. */
export function parsePageRange(range,total){
  checkTotal(total);
  if(typeof range!=='string'||range.length>1200)throw new ValidationError('Invalid slide range');
  const selected=new Set();
  for(const part of range.normalize('NFKC').split(',')){
    const match=/^\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*$/.exec(part);
    const start=Number(match?.[1]),end=Number(match?.[2]??start);
    if(!start||start>end||end>total)throw new ValidationError('Invalid slide range');
    for(let page=start;page<=end;page++)selected.add(page);
  }
  return [...selected].sort((a,b)=>a-b);
}

/** Export-only metadata. Normal deck validation and persistence discard it. */
export function readExportPages(value,count){
  if(value===undefined)return;
  checkTotal(value?.total);
  const {pages,total}=value;
  if(!Array.isArray(pages)||pages.length!==count)throw new ValidationError('Invalid export page count');
  let previous=0;
  for(const page of pages){
    if(!Number.isInteger(page)||page<=previous||page>total)throw new ValidationError('Invalid export page');
    previous=page;
  }
  return {pages,total};
}

/** Prepare a minimal copy before posting to either the server or the browser worker. */
export function selectExport(deck,range,{includeNotes=false}={}){
  const total=deck.slides.length,pages=parsePageRange(range,total);
  const slides=pages.map(page=>{
    const source=deck.slides[page-1];
    const regions=source.regions?.map(region=>({...region,original:region.text}));
    return {id:'slide-'+page,title:source.title,layout:source.layout,body:source.image?'':source.body,
      notes:includeNotes===true?source.notes:'',duration:0,drawings:[],icons:source.icons,
      image:source.image,photo:source.photo,regions,design:source.image?undefined:source.design};
  });
  const copy=validateDeck({schemaVersion:1,id:'export',title:deck.title,theme:deck.theme,brand:deck.brand,revision:0,slides});
  return {...copy,exportPages:{pages,total}};
}
