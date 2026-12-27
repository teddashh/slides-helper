import {validateBrand,raster} from './brand.js';
import {validateDesign,COMPOSITIONS} from './design.js';
import {validateIcons} from './icons.js';
import {validateWorkflow} from './workflow-schema.js';
/** @typedef {{x:number,y:number,t:number}} DrawingPoint */
/** @typedef {{color:string,width:number,tool?:"highlighter",points:DrawingPoint[]}} Drawing */
/** @typedef {'title'|'bullets'|'split'|'quote'|'section'} Layout */
/** @typedef {{id:string,layout:Layout,title:string,body:string,notes:string,duration:number,drawings:Drawing[],image?:string,photo?:any,regions?:any[],lockedRegions?:number,design?:any,icons?:any[],sections?:any[]}} Slide */
/** @typedef {{schemaVersion:1,id:string,title:string,theme:string,brand?:any,revision:number,slides:Slide[],workflow?:any,finalized?:boolean}} Deck */
export const LIMITS = Object.freeze({slides:200, title:300, body:8000, notes:20000, strokes:160, points:20000, deckBytes:20*1024*1024});
export const HIGHLIGHTER = Object.freeze({color:'#ffdf27',width:32,opacity:.4});
export const LAYOUTS = Object.freeze(['title','bullets','split','quote','section']);
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;

export class ValidationError extends Error {
  constructor(message) { super(message); this.name='ValidationError'; this.statusCode=400; }
}
function requireObject(value, name) {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new ValidationError(`${name} must be an object`);
}
function text(value, name, max) {
  if (typeof value!=='string' || value.length>max || [...value].some(char=>char.charCodeAt(0)<32&&![9,10,13].includes(char.charCodeAt(0)))) throw new ValidationError(`${name} must be text of at most ${max} characters`);
  return value;
}
function id(value, name) {
  if (typeof value!=='string' || !identifier.test(value)) throw new ValidationError(`${name} is invalid`);
  return value;
}
function number(value, name, min, max) {
  if (typeof value!=='number' || !Number.isFinite(value) || value<min || value>max) throw new ValidationError(`${name} must be between ${min} and ${max}`);
  return value;
}
function drawings(value) {
  if (!Array.isArray(value) || value.length>LIMITS.strokes) throw new ValidationError('Too many drawing strokes');
  let count=0;
  return value.map(stroke=>{
    requireObject(stroke,'Drawing');
    if (typeof stroke.color!=='string' || !/^#[0-9a-f]{6}$/i.test(stroke.color)) throw new ValidationError('Drawing color must be a six-digit hex color');
    if (!Array.isArray(stroke.points) || !stroke.points.length || (count+=stroke.points.length)>LIMITS.points) throw new ValidationError('Invalid drawing points');
    let previous=-1;
    const highlighter=stroke.tool==='highlighter';
    return {...(highlighter?{tool:stroke.tool}:{}),color:stroke.color,width:number(stroke.width,'Drawing width',1,highlighter?HIGHLIGHTER.width:20),points:stroke.points.map(point=>{
      requireObject(point,'Point');
      const t=number(point.t,'Point time',0,1800000);
      if(t<previous) throw new ValidationError('Drawing times must increase');
      previous=t;
      return {x:number(point.x,'Point x',0,1),y:number(point.y,'Point y',0,1),t};
    })};
  });
}

// Imported text sits above a rendered background. Store only the geometry
// and bounded style values needed by the common scene and PowerPoint writer.
export const REGION_LIMIT=120;
function validatedRegions(value){
  if(value.regions===undefined && value.lockedRegions===undefined)return {};
  if(!value.image||!Array.isArray(value.regions)||value.regions.length>REGION_LIMIT)throw new ValidationError('Imported regions require a background and at most 120 areas');
  const lockedRegions=value.lockedRegions??0;
  if(!Number.isSafeInteger(lockedRegions)||lockedRegions<0)throw new ValidationError('Invalid locked region count');
  let hasTitle=false;
  const regions=value.regions.map(area=>{
    requireObject(area,'Region');
    const {role,font,color,bold,align}=area;
    if(!['title','text','cell'].includes(role)||role==='title'&&hasTitle)throw new ValidationError('Invalid region role');
    hasTitle ||= role==='title';
    if(typeof font!=='string'||!/^[a-zA-Z0-9 _-]{1,80}$/.test(font)||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||typeof bold!=='boolean'||!['left','center','right'].includes(align))throw new ValidationError('Invalid region style');
    const x=number(area.x,'Region x',0,1280),y=number(area.y,'Region y',0,720);
    const max=role==='title'?LIMITS.title:2000;
    return {role,text:text(area.text,'Region text',max),original:text(area.original,'Region original',max),x,y,
      w:number(area.w,'Region width',1,1280-x),h:number(area.h,'Region height',1,720-y),
      size:number(area.size,'Region font size',4,320),font,color,bold,align};
  });
  return {regions,lockedRegions};
}

/** Replace one editable area without mutating the current slide or its versions. */
export function editRegion(slide,index,content){
  const next=validateSlide(slide);
  if(!Number.isInteger(index)||!next.regions?.[index])throw new ValidationError('Choose an editable region');
  const region=next.regions[index];
  region.text=text(content,'Region text',region.role==='title'?LIMITS.title:2000);
  if(region.role==='title')next.title=region.text;
  else next.body=text(next.regions.filter(area=>area.role!=='title').map(area=>area.text).join('\n'),'Slide body',LIMITS.body);
  return next;
}

function validatedDesign(value){try{return validateDesign(value);}catch(error){throw new ValidationError(error.message);}}
function validatedIcons(value){try{return validateIcons(value);}catch(error){throw new ValidationError(error.message);}}
/** @param {any} value @returns {Slide} */
export function validateSlide(value) {
  requireObject(value,'Slide');
  if(!LAYOUTS.includes(value.layout)) throw new ValidationError('Unsupported slide layout');
  if(value.image!==undefined&&(typeof value.image!=='string'||value.image.length>3*1024*1024||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value.image)))throw new ValidationError('Slide image must be a PNG or JPEG data URL under 3 MB');
  let photo;
  if(value.photo!==undefined){
    requireObject(value.photo,'Photo');
    const x=number(value.photo.x,'Photo x',0,1272),y=number(value.photo.y,'Photo y',0,712);
    const w=number(value.photo.w,'Photo width',8,1280-x),h=number(value.photo.h,'Photo height',8,720-y);
    try{photo={image:raster(value.photo.image),x,y,w,h};}
    catch(error){throw new ValidationError('Invalid photo. '+error.message);}
  }
  let sections;
  if(value.sections!==undefined){
    if(!Array.isArray(value.sections)||value.sections.length>50)throw new ValidationError('A slide can have at most 50 speaker sections');
    const seen=new Set();sections=value.sections.map(section=>{
      requireObject(section,'Speaker section');const sectionId=id(section.id,'Section id');if(seen.has(sectionId))throw new ValidationError('Section identifiers must be unique');seen.add(sectionId);
      if(!['talk','demo'].includes(section.kind))throw new ValidationError('Section kind must be talk or demo');
      return {id:sectionId,title:text(section.title,'Section title',300),script:text(section.script,'Section script',20000),duration:number(section.duration,'Section duration',0,3600),kind:section.kind};
    });
  }
  return {id:id(value.id,'Slide id'),layout:value.layout,title:text(value.title,'Slide title',LIMITS.title),body:text(value.body,'Slide body',LIMITS.body),notes:text(value.notes,'Speaker notes',LIMITS.notes),duration:number(value.duration,'Slide duration',0,3600),drawings:drawings(value.drawings),...(value.image!==undefined?{image:value.image}:{}),...(photo?{photo}:{}),...validatedRegions(value),...(value.design!==undefined?{design:validatedDesign(value.design)}:{}),...(value.icons!==undefined?{icons:validatedIcons(value.icons)}:{}),...(sections!==undefined?{sections}:{})};
}
/** @param {any} value @returns {Deck} */
export function validateDeck(value) {
  requireObject(value,'Deck');
  if (value.schemaVersion!==1) throw new ValidationError('Unsupported deck schema version');
  if (!Array.isArray(value.slides) || !value.slides.length || value.slides.length>LIMITS.slides) throw new ValidationError(`A deck needs 1–${LIMITS.slides} slides`);
  if(!Number.isSafeInteger(value.revision) || value.revision<0) throw new ValidationError('Invalid revision');
  const seen=new Set();
  /** @type {Deck} */
  const deck={schemaVersion:/** @type {1} */(1),id:id(value.id,'Deck id'),title:text(value.title,'Title',LIMITS.title),theme:id(value.theme,'Theme'),revision:value.revision,slides:value.slides.map(value=>{const slide=validateSlide(value);if(seen.has(slide.id))throw new ValidationError('Slide ids must be unique');seen.add(slide.id);return slide;}),...(value.workflow!==undefined?{workflow:validateWorkflow(value.workflow,validateSlide,COMPOSITIONS)}:value.finalized===true?{finalized:true}:{})};
  if(value.brand!==undefined){
    try{deck.brand=validateBrand(value.brand);deck.theme=deck.brand.theme;}
    catch(error){throw new ValidationError('Invalid brand profile. '+error.message);}
  }
  let imageBytes=0;
  function countImages(value){if(!value||typeof value!=='object')return;for(const [key,item] of Object.entries(value)){if(['image','master','logo'].includes(key)&&typeof item==='string')imageBytes+=item.length;else if(item&&typeof item==='object')countImages(item);}}
  countImages(deck);if(imageBytes>12*1024*1024)throw new ValidationError('Deck images including sources and versions exceed the 12 MB encoded budget');
  if(new TextEncoder().encode(JSON.stringify(deck)).length>LIMITS.deckBytes)throw new ValidationError('Deck exceeds the 20 MB storage budget');
  return deck;
}

/** @param {string} [title] @param {Layout} [layout] @returns {Slide} */
export function createSlide(title='', layout='bullets') {
  return {id:globalThis.crypto.randomUUID(),layout,title,body:'',notes:'',duration:60,drawings:[]};
}
/** @returns {Deck} */
export function createDeck(title='未命名簡報', theme='editorial') {
  return validateDeck({schemaVersion:1,id:globalThis.crypto.randomUUID(),title,theme,revision:0,slides:[createSlide(title,'title')]});
}
/** @param {string} markdown @param {string} [theme] @returns {Deck} */
export function fromMarkdown(markdown, theme='editorial') {
  text(markdown,'Markdown',1024*1024);
  const slides=markdown.replace(/\r\n/g,'\n').split(/^\s*---\s*$/m).filter(part=>part.trim()).map((part,index)=>{
    const [content,...notes]=part.trim().split(/^\?\?\?\s*$/m);
    const lines=content.trim().split('\n');
    const heading=lines[0].replace(/^#{1,6}\s+/,'');
    return {...createSlide(heading,index===0?'title':'bullets'),body:lines.slice(1).join('\n').trim(),notes:notes.join('\n').trim()};
  });
  const deck=createDeck(slides[0]?.title||'未命名簡報',theme);
  if(slides.length) deck.slides=slides;
  return validateDeck(deck);
}
