/** @typedef {{x:number,y:number,t:number}} DrawingPoint */
/** @typedef {{color:string,width:number,points:DrawingPoint[]}} Drawing */
/** @typedef {'title'|'bullets'|'split'|'quote'|'section'} Layout */
/** @typedef {{id:string,layout:Layout,title:string,body:string,notes:string,duration:number,drawings:Drawing[],image?:string}} Slide */
/** @typedef {{schemaVersion:1,id:string,title:string,theme:string,revision:number,slides:Slide[]}} Deck */
export const LIMITS = Object.freeze({slides:200, title:300, body:8000, notes:20000, strokes:160, points:20000, deckBytes:20*1024*1024});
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
    return {color:stroke.color,width:number(stroke.width,'Drawing width',1,20),points:stroke.points.map(point=>{
      requireObject(point,'Point');
      const t=number(point.t,'Point time',0,1800000);
      if(t<previous) throw new ValidationError('Drawing times must increase');
      previous=t;
      return {x:number(point.x,'Point x',0,1),y:number(point.y,'Point y',0,1),t};
    })};
  });
}

/** @param {any} value @returns {Deck} */
export function validateDeck(value) {
  requireObject(value,'Deck');
  if (value.schemaVersion!==1) throw new ValidationError('Unsupported deck schema version');
  if (!Array.isArray(value.slides) || !value.slides.length || value.slides.length>LIMITS.slides) throw new ValidationError(`A deck needs 1–${LIMITS.slides} slides`);
  if(!Number.isSafeInteger(value.revision) || value.revision<0) throw new ValidationError('Invalid revision');
  const seen=new Set();let imageBytes=0;
  const deck={schemaVersion:/** @type {1} */(1),id:id(value.id,'Deck id'),title:text(value.title,'Title',LIMITS.title),theme:id(value.theme,'Theme'),revision:value.revision,
    slides:value.slides.map(slide=>{
      requireObject(slide,'Slide');
      const slideId=id(slide.id,'Slide id');
      if(seen.has(slideId)) throw new ValidationError('Slide ids must be unique');
      seen.add(slideId);
      if(slide.image!==undefined){
        if(typeof slide.image!=='string'||slide.image.length>3*1024*1024||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(slide.image))throw new ValidationError('Slide image must be a PNG or JPEG data URL under 3 MB');
        imageBytes+=slide.image.length;if(imageBytes>12*1024*1024)throw new ValidationError('Deck images exceed the 12 MB encoded budget');
      }
      if(!LAYOUTS.includes(slide.layout)) throw new ValidationError('Unsupported slide layout');
      return {id:slideId,layout:slide.layout,title:text(slide.title,'Slide title',LIMITS.title),body:text(slide.body,'Slide body',LIMITS.body),notes:text(slide.notes,'Speaker notes',LIMITS.notes),duration:number(slide.duration,'Slide duration',0,3600),drawings:drawings(slide.drawings),...(slide.image!==undefined?{image:slide.image}:{})};
    })};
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
