import {HIGHLIGHTER} from './core/deck.js';
import {composeSlide,wrapText} from './core/design.js';
import {iconSVG} from './core/icons.js';
const fallback = { id: 'editorial', name: 'Editorial', background: '#f5f0e6', foreground: '#26241e', accent: '#a84432', font: 'Georgia' };
export function themeName(theme, lang = 'zh') {
  if (typeof theme?.name === 'object') return theme.name[lang] || theme.name.en || theme.id;
  return (lang === 'en' && theme?.nameEn) || theme?.name || theme?.id || fallback.name;
}
export function safeTheme(candidate = fallback) {
  const hex = /^#[0-9a-f]{6}$/i;
  return { ...candidate,
    background: hex.test(candidate.background) ? candidate.background : fallback.background,
    foreground: hex.test(candidate.foreground) ? candidate.foreground : fallback.foreground,
    accent: hex.test(candidate.accent) ? candidate.accent : fallback.accent,
    font: /^[a-zA-Z0-9 ,'-]{1,100}$/.test(candidate.font || '') ? candidate.font : 'Georgia',
    cover: typeof candidate.cover === 'string' && /^(?:\.\/)?(?:templates\/)?(?:images\/)?[a-zA-Z0-9_./-]+\.(?:png|jpg|jpeg|webp)$/.test(candidate.cover) && !candidate.cover.includes('..') ? candidate.cover : ''
  };
}
export function coverURL(cover) {
  if (!cover) return '';
  return cover.startsWith('templates/') || cover.startsWith('./templates/') ? cover : `./templates/${cover.replace(/^\.\//, '')}`;
}
export function renderSlide(container, slide, theme, index = 0, total = 1, title = '', bindText = undefined) {
  const scene=composeSlide(slide,safeTheme(theme),index,total,title);
  if(!theme?.brand&&!slide.photo&&slide.image&&!slide.regions?.length&&!(slide.icons||[]).length){
    const img=document.createElement('img');img.src=slide.image;img.alt=slide.title;img.style.cssText='width:100%;height:100%;object-fit:contain;display:block;background:white';container.replaceChildren(img);return;
  }
  const ns='http://www.w3.org/2000/svg';
  const create=(name,attrs={})=>{const element=document.createElementNS(ns,name);for(const [key,value]of Object.entries(attrs))element.setAttribute(key,String(value));return element;};
  const root=create('svg',{viewBox:'0 0 1280 720',role:bindText?'group':'img','aria-label':slide.title,class:'slide-scene'});
  root.style.cssText=`width:100%;height:100%;display:block;background:${scene.background};overflow:visible`;
  root.dataset.renderReady='pending';
  const tasks=[];
  for(const node of scene.nodes){
    let element;
    if(node.type==='text'){
      element=create('text',{x:node.x,y:node.y,'font-family':`${node.font}, ${node.font==='Georgia'?'Noto Serif CJK TC':'Noto Sans CJK TC'}, sans-serif`,'font-size':node.size,'font-weight':node.bold?700:400,fill:node.color,'data-node-id':node.id,'data-x':node.x,'data-y':node.y,'data-w':node.w,'data-h':node.h,class:'scene-text'});
      if(node.edit&&bindText)bindText(element,node,scene.foldedTitle);
      if(node.regionIndex!==undefined)element.setAttribute('data-region',node.regionIndex);
      const x=node.align==='center'?node.x+node.w/2:node.align==='right'?node.x+node.w:node.x;
      element.setAttribute('text-anchor',node.align==='center'?'middle':node.align==='right'?'end':'start');
      for(const [i,line]of wrapText(node.text,node.w,node.size).entries()){const span=create('tspan',{x,y:node.y+node.size*.9+i*node.size*1.25});span.textContent=line;element.append(span);}
    }else if(node.type==='rect')element=create('rect',{x:node.x,y:node.y,width:node.w,height:node.h,fill:node.fill,stroke:node.stroke||'none',rx:node.radius||0});
    else if(node.type==='ellipse')element=create('ellipse',{cx:node.x+node.w/2,cy:node.y+node.h/2,rx:node.w/2,ry:node.h/2,fill:node.fill,stroke:node.stroke||'none','stroke-width':node.strokeWidth||1});
    else if(node.type==='line')element=create('line',{x1:node.x,y1:node.flip?node.y+node.h:node.y,x2:node.x+node.w,y2:node.flip?node.y:node.y+node.h,stroke:node.color,'stroke-width':node.width});
    else if(node.type==='image')element=create('image',{x:node.x,y:node.y,width:node.w,height:node.h,href:node.image.startsWith('templates/')?'./'+node.image:node.image,preserveAspectRatio:node.fit==='cover'?'xMidYMid slice':'xMidYMid meet'});
    else if(node.type==='icon'){
      element=create('image',{x:node.x,y:node.y,width:node.w,height:node.h,'data-icon':node.icon,preserveAspectRatio:'xMidYMid meet',transform:`rotate(${node.rotation||0} ${node.x+node.w/2} ${node.y+node.h/2})`});
      if(node.layerId)element.setAttribute('data-icon-layer',node.layerId);
      const target=element;
      tasks.push(iconSVG(node.icon,node.color).then(svg=>target.setAttribute('href','data:image/svg+xml;base64,'+btoa(svg))));
    }
    if(node.asset)element.setAttribute('data-asset',node.asset);
    if(element)root.append(element);
  }
  container.replaceChildren(root);
  return Promise.all(tasks).then(()=>{root.dataset.renderReady='ready';}).catch(()=>{root.dataset.renderReady='error';const error=create('text',{x:64,y:640,fill:scene.nodes.find(n=>n.color)?.color||'#242624','font-size':18});error.textContent='圖示載入失敗 / Icon loading failed';root.append(error);});
}
export function drawTracks(canvas, tracks, until = Infinity) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const track of tracks || []) {
    const highlight=track.tool==='highlighter';
    const color=/^#[0-9a-f]{6}$/i.test(track.color)?track.color:'#d64d36';
    ctx.strokeStyle=highlight?color+Math.round(255*HIGHLIGHTER.opacity).toString(16).padStart(2,'0'):color;
    ctx.lineWidth=Math.max(1,Math.min(highlight?HIGHLIGHTER.width:20,Number(track.width)||4));
    ctx.lineCap=highlight?'butt':'round';ctx.lineJoin='round';
    ctx.beginPath();
    let count = 0;
    for (const point of track.points || []) {
      if (point.t > until) break;
      const x = Math.max(0, Math.min(1, Number(point.x) || 0)) * canvas.width;
      const y = Math.max(0, Math.min(1, Number(point.y) || 0)) * canvas.height;
      if (!count++) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
