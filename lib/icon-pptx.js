import {XMLParser} from 'fast-xml-parser';
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@_',preserveOrder:true});
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const point=(x,y)=>`<a:pt x="${Math.round(x*1000)}" y="${Math.round(y*1000)}"/>`;
function arc(x,y,rx,ry,rotation,large,sweep,nx,ny){
 rx=Math.abs(rx);ry=Math.abs(ry);if(!rx||!ry||(x===nx&&y===ny))return [];
 const phi=rotation*Math.PI/180,c=Math.cos(phi),s=Math.sin(phi),dx=(x-nx)/2,dy=(y-ny)/2,px=c*dx+s*dy,py=-s*dx+c*dy;
 const scale=px*px/(rx*rx)+py*py/(ry*ry);if(scale>1){rx*=Math.sqrt(scale);ry*=Math.sqrt(scale);}
 const sign=large===sweep?-1:1,k=sign*Math.sqrt(Math.max(0,(rx*rx*ry*ry-rx*rx*py*py-ry*ry*px*px)/(rx*rx*py*py+ry*ry*px*px)));
 const cxp=k*rx*py/ry,cyp=-k*ry*px/rx,cx=c*cxp-s*cyp+(x+nx)/2,cy=s*cxp+c*cyp+(y+ny)/2;
 const start=Math.atan2((py-cyp)/ry,(px-cxp)/rx),end=Math.atan2((-py-cyp)/ry,(-px-cxp)/rx);let delta=end-start;
 if(sweep&&delta<0)delta+=Math.PI*2;if(!sweep&&delta>0)delta-=Math.PI*2;
 const count=Math.ceil(Math.abs(delta)/(Math.PI/2)),step=delta/count,out=[];
 const position=a=>[cx+rx*c*Math.cos(a)-ry*s*Math.sin(a),cy+rx*s*Math.cos(a)+ry*c*Math.sin(a)];
 const derivative=a=>[-rx*c*Math.sin(a)-ry*s*Math.cos(a),-rx*s*Math.sin(a)+ry*c*Math.cos(a)];
 for(let i=0;i<count;i++){const a=start+i*step,b=a+step,q=4/3*Math.tan(step/4),p=position(a),e=position(b),d1=derivative(a),d2=derivative(b);out.push([p[0]+q*d1[0],p[1]+q*d1[1],e[0]-q*d2[0],e[1]-q*d2[1],e[0],e[1]]);}
 return out;
}
export function pathCommands(d){
 const tokens=d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi)||[];
 const sizes={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7};
 let i=0,command='',x=0,y=0,sx=0,sy=0,last='',cx=0,cy=0;const out=[];
 while(i<tokens.length){
  if(/^[a-z]$/i.test(tokens[i]))command=tokens[i++];
  const upper=command.toUpperCase(),relative=command!==upper;
  if(upper==='Z'){out.push('<a:close/>');x=sx;y=sy;last='Z';command='';continue;}
  const size=sizes[upper];if(!size||i+size>tokens.length)throw new Error('Unsupported icon path');
  const args=tokens.slice(i,i+size).map(Number);if(args.some(n=>!Number.isFinite(n)))throw new Error('Invalid icon path');i+=size;
  const abs=(a,b)=>[a+(relative?x:0),b+(relative?y:0)];
  if(upper==='M'||upper==='L'){[x,y]=abs(args[0],args[1]);out.push(`<a:${upper==='M'?'moveTo':'lnTo'}>${point(x,y)}</a:${upper==='M'?'moveTo':'lnTo'}>`);if(upper==='M'){sx=x;sy=y;command=relative?'l':'L';}}
  else if(upper==='H'||upper==='V'){if(upper==='H')x=args[0]+(relative?x:0);else y=args[0]+(relative?y:0);out.push(`<a:lnTo>${point(x,y)}</a:lnTo>`);}
  else if(upper==='C'||upper==='S'){
   const a=upper==='C'?abs(args[0],args[1]):['C','S'].includes(last)?[2*x-cx,2*y-cy]:[x,y],b=upper==='C'?abs(args[2],args[3]):abs(args[0],args[1]),e=upper==='C'?abs(args[4],args[5]):abs(args[2],args[3]);
   out.push(`<a:cubicBezTo>${point(...a)}${point(...b)}${point(...e)}</a:cubicBezTo>`);[cx,cy]=b;[x,y]=e;
  }else if(upper==='Q'||upper==='T'){
   const a=upper==='Q'?abs(args[0],args[1]):['Q','T'].includes(last)?[2*x-cx,2*y-cy]:[x,y],e=upper==='Q'?abs(args[2],args[3]):abs(args[0],args[1]);out.push(`<a:quadBezTo>${point(...a)}${point(...e)}</a:quadBezTo>`);[cx,cy]=a;[x,y]=e;
  }else if(upper==='A'){
   const e=abs(args[5],args[6]),curves=arc(x,y,args[0],args[1],args[2],Boolean(args[3]),Boolean(args[4]),...e);
   if(!curves.length)out.push(`<a:lnTo>${point(...e)}</a:lnTo>`);
   for(const b of curves)out.push(`<a:cubicBezTo>${point(b[0],b[1])}${point(b[2],b[3])}${point(b[4],b[5])}</a:cubicBezTo>`);[x,y]=e;
  }
  last=upper;
 }
 return out.join('');
}
function elementPath(tag,a){
 const n=key=>Number(a['@_'+key]||0);
 if(tag==='path')return a['@_d']||'';
 if(tag==='line')return `M${n('x1')} ${n('y1')} L${n('x2')} ${n('y2')}`;
 if(tag==='polyline'||tag==='polygon')return 'M'+(a['@_points']||'')+(tag==='polygon'?' Z':'');
 if(tag==='circle'||tag==='ellipse'){const cx=n('cx'),cy=n('cy'),rx=tag==='circle'?n('r'):n('rx'),ry=tag==='circle'?n('r'):n('ry');return `M${cx-rx} ${cy} A${rx} ${ry} 0 1 0 ${cx+rx} ${cy} A${rx} ${ry} 0 1 0 ${cx-rx} ${cy} Z`;}
 if(tag==='rect'){const x=n('x'),y=n('y'),w=n('width'),h=n('height'),r=Math.min(n('rx')||n('ry'),w/2,h/2);if(r)return `M${x+r} ${y} H${x+w-r} Q${x+w} ${y} ${x+w} ${y+r} V${y+h-r} Q${x+w} ${y+h} ${x+w-r} ${y+h} H${x+r} Q${x} ${y+h} ${x} ${y+h-r} V${y+r} Q${x} ${y} ${x+r} ${y} Z`;return `M${x} ${y} H${x+w} V${y+h} H${x} Z`;}
 return '';
}
/** Convert curated SVG to editable DrawingML paths. No external links or scripts. */
export function iconDrawing(svg,node,startId){
 const tree=parser.parse(svg),root=tree.find(item=>item.svg),attrs=root[':@']||{},view=String(attrs['@_viewBox']).split(/\s+/).map(Number),width=view[2],height=view[3],shapes=[];
 let id=startId;
 const walk=(list,inherited)=>{
  for(const item of list){const tag=Object.keys(item).find(k=>k!==':@');if(!tag||tag==='#text')continue;const a={...inherited,...item[':@']};
   if(a['@_transform'])throw new Error('Transformed icon geometry is unsupported');
   if(tag==='g'){walk(item[tag],a);continue;}
   const d=elementPath(tag,a);if(!d)continue;
   const opacity=Math.max(0,Math.min(1,Number(a['@_opacity']??1))),fill=a['@_fill']||'#000000',stroke=a['@_stroke']||'none';
   const paint=(color,alpha)=>color==='none'?'<a:noFill/>':`<a:solidFill><a:srgbClr val="${esc(color.replace('#',''))}"><a:alpha val="${Math.round(alpha*100000)}"/></a:srgbClr></a:solidFill>`;
   const fillXML=paint(fill,opacity*Number(a['@_fill-opacity']??1));
   const strokeXML=stroke==='none'?'<a:ln><a:noFill/></a:ln>':`<a:ln w="${Math.round(Number(a['@_stroke-width']||1)*node.w/width/96*914400)}" cap="rnd">${paint(stroke,opacity*Number(a['@_stroke-opacity']??1))}<a:round/></a:ln>`;
   shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${id++}" name="${esc(node.icon)} path"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(node.w/96*914400)}" cy="${Math.round(node.h/96*914400)}"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${width*1000}" h="${height*1000}" fill="${fill==='none'?'none':'norm'}" stroke="${stroke==='none'?0:1}">${pathCommands(d)}</a:path></a:pathLst></a:custGeom>${fillXML}${strokeXML}</p:spPr></p:sp>`);
  }
 };
 walk(root.svg,attrs);
 const x=Math.round(node.x/96*914400),y=Math.round(node.y/96*914400),w=Math.round(node.w/96*914400),h=Math.round(node.h/96*914400);
 return `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${esc(node.icon)}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm rot="${Math.round((node.rotation||0)*60000)}"><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/><a:chOff x="0" y="0"/><a:chExt cx="${w}" cy="${h}"/></a:xfrm></p:grpSpPr>${shapes.join('')}</p:grpSp>`;
}
