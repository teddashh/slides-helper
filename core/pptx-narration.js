import {HIGHLIGHTER} from './deck.js';

// The recorder and import pipeline normalize to a canonical PCM WAV. Validate
// the complete byte range before trusting a saved clip or its claimed duration.
export function wavDurationMs(wav){
 const invalid='請使用完整的 16 位元 PCM WAV。 / Expected a complete 16-bit PCM WAV.';
 if(!(wav instanceof Uint8Array)||wav.byteLength<=44)throw new Error(invalid);
 const view=new DataView(wav.buffer,wav.byteOffset,wav.byteLength);
 const word=at=>view.getUint16(at,true),uint=at=>view.getUint32(at,true);
 const tag=at=>String.fromCharCode(...wav.subarray(at,at+4));
 const rate=uint(24),channels=word(22),frame=channels*2,length=wav.byteLength-44;
 if(tag(0)!=='RIFF'||uint(4)!==wav.byteLength-8||tag(8)!=='WAVE'||
    tag(12)!=='fmt '||uint(16)!==16||word(20)!==1||![1,2].includes(channels)||
    rate<8000||rate>48000||uint(28)!==rate*frame||word(32)!==frame||word(34)!==16||
    tag(36)!=='data'||uint(40)!==length||length%frame)throw new Error(invalid);
 return Math.max(1,Math.round(length*1000/(rate*frame)));
}

export function checkNarration({pages,autoAdvance},count){
 if(!Array.isArray(pages)||pages.length!==count||typeof autoAdvance!=='boolean')throw new Error('Invalid narration settings');
 let bytes=0;
 for(const clip of pages){
  if(clip===null)continue;
  if(!clip||wavDurationMs(clip.wav)!==clip.durationMs)throw new Error('Invalid narration duration');
  if((bytes+=clip.wav.length)>128*1024*1024)throw new Error('Narration exceeds 128 MiB');
 }
}

// One invisible, shared placeholder. The WAV is stored only once per slide.
// a:audioFile and p14:media use two relationship types to the same part.
const transparent='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
const relationships='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
async function addRecording(zip,page,wav,id){
 const poster='narration.png',name='narration-'+page+'.wav';
 if(!zip.file('ppt/media/'+poster)){
  zip.file('ppt/media/'+poster,transparent,{base64:true});
  const settings='ppt/presProps.xml';
  const props=await zip.file(settings).async('string');
  if(!props.endsWith('/>'))throw new Error('Unexpected narration presentation settings');
  zip.file(settings,props.slice(0,-2)+'><p:showPr showNarration="1" useTimings="1"/></p:presentationPr>');
  const part='[Content_Types].xml',types=await zip.file(part).async('string');
  zip.file(part,types.replace('</Types>','<Default Extension="wav" ContentType="audio/wav"/></Types>'));
 }
 zip.file('ppt/media/'+name,wav,{compression:'STORE'});
 const part='ppt/slides/_rels/slide'+page+'.xml.rels';
 const links=await zip.file(part).async('string');
 const extra=[
  ['rAudio',relationships+'audio',name],
  ['rMedia','http://schemas.microsoft.com/office/2007/relationships/media',name],
  ['rPoster',relationships+'image',poster]
 ].map(([key,type,file])=>`<Relationship Id="${key}" Type="${type}" Target="../media/${file}"/>`).join('');
 zip.file(part,links.replace('</Relationships>',extra+'</Relationships>'));
 return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Narration ${page}"><a:hlinkClick r:id="" action="ppaction://media"/></p:cNvPr>`+
  '<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr><a:audioFile r:link="rAudio"/>'+
  '<p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}">'+
  '<p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="rMedia"/>'+
  '</p:ext></p:extLst></p:nvPr></p:nvPicPr>'+
  '<p:blipFill><a:blip r:embed="rPoster"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>'+
  '<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="7620" cy="7620"/></a:xfrm>'+
  '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
}

// The canvas is 1600×900. A PowerPoint widescreen slide is 12192000×6858000 EMU.
// Local bounds keep each pen segment editable without a slide-sized hit box.
function inkShape(id,{width,color,tool},points){
 // The flat ends of consecutive timed marker segments meet without
 // double-painting translucent circles along an otherwise straight line.
 const marker=tool==='highlighter';
 const tint=marker?`><a:alpha val="${HIGHLIGHTER.opacity*100000}"/></a:srgbClr>`:'/>';
 const coords=points.map(p=>({x:Math.round(p.x*12192000),y:Math.round(p.y*6858000)}));
 const xs=coords.map(p=>p.x),ys=coords.map(p=>p.y);
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(1,Math.max(...xs)-x),h=Math.max(1,Math.max(...ys)-y);
 const path=coords.map((p,i)=>{
  const op=i?'lnTo':'moveTo';
  return `<a:${op}><a:pt x="${p.x-x}" y="${p.y-y}"/></a:${op}>`;
 }).join('');
 const dot=coords.length===1?'<a:lnTo><a:pt x="1" y="0"/></a:lnTo>':'';
 return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Ink ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>`+
  `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`+
  '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/>'+
  `<a:pathLst><a:path w="${w}" h="${h}" fill="none">${path}${dot}</a:path></a:pathLst></a:custGeom>`+
  `<a:noFill/><a:ln w="${Math.round(width*7620)}" cap="${marker?'flat':'rnd'}"><a:solidFill><a:srgbClr val="${color.slice(1)}"${tint}`+
  '</a:solidFill><a:round/></a:ln></p:spPr></p:sp>';
}

function* segments(tracks){
 // At most one initial group per stroke plus one per time window. Slow,
 // dense recordings widen the window rather than dropping pen coordinates.
 const total=tracks.reduce((n,stroke)=>n+stroke.points.at(-1).t-stroke.points[0].t,0);
 const step=Math.max(90,Math.ceil(total/(320-tracks.length)));
 for(const track of tracks){
  const points=track.points;
  let start=0;
  for(let i=1;i<=points.length;i++){
   if(i<points.length&&points[i].t-points[start].t<step)continue;
   if(i>1||points.length===1)yield {track,points:points.slice(Math.max(0,start-1),i),at:Math.round(points[i-1].t)};
   start=i;
  }
 }
}

function target(id){return `<p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl>`;}
function timing(voice,strokes){
 // PowerPoint runs the media command and entrances together at slide entry.
 // Its narration timeline waits for that command, avoiding a second play.
 let id=4;
 function effect(shape,at,audio){
  const behavior=`<p:cTn id="${id+2}" dur="1" fill="hold"/>`+target(shape);
  const command=audio?
   `<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr>${behavior}</p:cBhvr></p:cmd>`:
   `<p:set><p:cBhvr>${behavior}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>`+
   '<p:to><p:strVal val="visible"/></p:to></p:set>';
  const kind=id===4?'afterEffect':'withEffect';
  id+=2;
  return `<p:par><p:cTn id="${id-1}" presetID="1" presetClass="${audio?'mediacall':'entr'}" presetSubtype="0" fill="hold" nodeType="${kind}">`+
   `<p:stCondLst><p:cond delay="${at}"/></p:stCondLst><p:childTnLst>${command}</p:childTnLst></p:cTn></p:par>`;
 }
 const actions=(voice?effect(voice,0,true):'')+strokes.map(s=>effect(s.id,s.at,false)).join('');
 const slide='<p:tgtEl><p:sldTgt/></p:tgtEl>';
 const narration=voice?'<p:audio isNarration="1"><p:cMediaNode vol="100000" showWhenStopped="0" numSld="1">'+
  `<p:cTn id="${id+1}" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>`+
  `<p:endCondLst><p:cond evt="onStopAudio" delay="0">${slide}</p:cond></p:endCondLst></p:cTn>`+
  target(voice)+'</p:cMediaNode></p:audio>':'';
 return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot">'+
  '<p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'+
  '<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst>'+
  '<p:childTnLst><p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst>'+
  `<p:childTnLst>${actions}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>`+
  `<p:prevCondLst><p:cond evt="onPrev" delay="0">${slide}</p:cond></p:prevCondLst>`+
  `<p:nextCondLst><p:cond evt="onNext" delay="0">${slide}</p:cond></p:nextCondLst></p:seq>`+
  narration+'</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>';
}

// Only called on fresh slide XML produced by our writer. Never accept custom XML.
export async function addNarration(zip,xml,index,tracks,{pages,autoAdvance}){
 const clip=pages[index];
 if(!clip&&!tracks.length)return xml;
 if(!xml.includes('</p:spTree>')||!xml.endsWith('</p:sld>')||xml.includes('<p:timing>'))throw new Error('Unexpected narration slide structure');
 let id=1;
 for(const [,number]of xml.matchAll(/<p:cNvPr [^>]*\bid="(\d+)"/g))id=Math.max(id,Number(number));
 const voice=clip?++id:0;
 let shapes=voice?await addRecording(zip,index+1,clip.wav,voice):'';
 const strokes=[];
 for(const part of segments(tracks)){
  shapes+=inkShape(++id,part.track,part.points);
  strokes.push({id,at:part.at});
 }
 strokes.sort((a,b)=>a.at-b.at);
 // PowerPoint starts advTm AFTER the final entrance. Counting the whole
 // recording again would delay every annotated page. An explicit cut keeps
 // automatic advance active when Impress imports the show.
 const remaining=clip&&strokes.length?Math.max(200,clip.durationMs-strokes.at(-1).at):clip?.durationMs;
 const advance=autoAdvance&&remaining;
 const transition=advance?`<p:transition advClick="1" advTm="${advance}"><p:cut/></p:transition>`:'';
 return xml.replace('</p:spTree>',shapes+'</p:spTree>').replace('</p:sld>',transition+timing(voice,strokes)+'</p:sld>');
}
