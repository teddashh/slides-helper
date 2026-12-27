import {brandTheme} from './brand.js';
import {validateDeck} from './deck.js';
import {readExportPages} from './export-selection.js';
import {checkNarration,addNarration} from './pptx-narration.js';
import {composeSlide} from './design.js';
import {addNativeTable,addNativeChart,finishNativeChart} from './native-pptx.js';
import {iconSVG} from './icons.js';

const fallback={background:'#f6f2e9',foreground:'#1c2926',accent:'#b74832',font:'Georgia'};
function color(value,otherwise){return /^#[a-f0-9]{6}$/i.test(value||'')?value.slice(1):otherwise;}
// Each addImage gets its own relationship and placement. Redirect repeated
// artwork to the first media part without touching the original crop or size.
async function linkImages(zip,page,images){
  const part=`ppt/slides/_rels/slide${page}.xml.rels`;
  const xml=await zip.file(part).async('string');
  let index=0;
  const linked=xml.replace(/Target="(\.\.\/media\/[^"/]+)"/g,(match,target)=>{
    const image=images[index++],file='ppt/'+target.slice(3);
    if(!image||!zip.file(file))throw new Error('Invalid PowerPoint image relationship');
    if(!image.target)image.target=target;
    if(image.target===target)return match;
    zip.remove(file);
    return `Target="${image.target}"`;
  });
  if(index!==images.length)throw new Error('Missing PowerPoint image relationship');
  if(linked!==xml)zip.file(part,linked);
}

// Node and Pages render the same DrawingML. Only dependency loading and image IO vary.
export async function writePowerPoint(value,{PptxGenJS,JSZip,iconDrawing,loadImage,themes,narration=undefined}){
  const deck=validateDeck(value),theme=brandTheme(themes.find(t=>t.id===deck.theme)||fallback,deck.brand);
  if(narration!==undefined)checkNarration(narration,deck.slides.length);
  const source=readExportPages(value.exportPages,deck.slides.length);
  const pptx=new PptxGenJS();pptx.layout='LAYOUT_WIDE';pptx.author='';pptx.subject='Presentation';pptx.title=deck.title;pptx.company='';
  pptx.theme={headFontFace:theme.font||'Georgia',bodyFontFace:deck.brand?.font||'Arial'};
  // Repeating legends use identical DrawingML. Keep just the latest entry per
  // icon slot so shape IDs remain valid and the cache cannot grow per slide.
  const replacements=[],lastIcons=[],media=new Map();
  for(const [index,item]of deck.slides.entries()){
    const slide=pptx.addSlide(),scene=composeSlide(item,theme,source?source.pages[index]-1:index,source?.total??deck.slides.length,deck.title);
    slide.background={color:color(scene.background,'FFFFFF')};let titleAssigned=false,chart,tableId;const icons=[],images=[];
    // Native Office data objects recalculate axis and cell geometry on open.
    // Keep editable scene shapes at the recorded positions on marked pages.
    const pinData=Boolean(narration&&item.drawings.length);
    for(const node of scene.nodes){
      const box={x:node.x/96,y:node.y/96,w:node.w/96,h:node.h/96};
      if(!pinData&&node.dataObject==='part')continue;
      if(!pinData&&node.dataObject==='table'){
        tableId=scene.nodes.indexOf(node)+2;
        addNativeTable(slide,scene,node,box);
      }else if(!pinData&&node.dataObject==='bar-chart'){
        chart=addNativeChart(slide,scene,node);
      }else if(node.type==='text'){
        const isTitle=!titleAssigned&&(node.role==='title'||node.edit==='title'||(node.text===item.title&&node.size>=24&&node.role!=='cell'));
        if(isTitle)titleAssigned=true;
        const auxiliary=deck.brand?Boolean(node.decoration||node.edit==='eyebrow'||node.y>=665||(!node.edit&&!node.role&&node.y<180)):node.role!=='cell'&&(node.size<16||(node.y<150&&node.size<24)||node.y>=665);
        const summary=(chart||tableId)&&node.y===632&&node.text===scene.source.summary;
        const objectName=isTitle?'slide-title':summary?'slides-helper-data-summary':auxiliary?'aux-'+node.id:'content-'+node.id;
        slide.addText(node.text,{...box,fontFace:deck.brand?node.font:/[\u2e80-\uffff]/.test(node.text)?(node.font==='Georgia'?'Noto Serif CJK TC':'Noto Sans CJK TC'):node.font,fontSize:node.size*.75,color:color(node.color,'242624'),bold:node.bold,align:node.align,margin:0,breakLine:false,...(!deck.brand?{fit:'shrink'}:{}),valign:'top',paraSpaceAfter:0,lineSpacingMultiple:1.25,objectName});
      }else if(node.type==='rect'||node.type==='ellipse'){
        slide.addShape(node.type==='ellipse'?pptx.ShapeType.ellipse:pptx.ShapeType.rect,{...box,fill:node.fill==='none'?{color:'FFFFFF',transparency:100}:{color:color(node.fill,'FFFFFF')},line:node.stroke?{color:color(node.stroke,'242624'),width:node.strokeWidth||1}:{color:color(node.fill,'FFFFFF'),transparency:100}});
      }else if(node.type==='line')slide.addShape(pptx.ShapeType.line,{...box,flipV:Boolean(node.flip),line:{color:color(node.color,'242624'),width:node.width*.75}});
      else if(node.type==='image'){
        // Supplying repeated full data URLs would inflate the temporary ZIP
        // before we can deduplicate it. Reserve only one byte on later slides.
        const existing=media.get(node.image);
        const {data,dimensions}=existing||await loadImage(node.image);
        if(!existing)media.set(node.image,{dimensions,data:data.slice(0,data.indexOf(',')+1)+'AA==',target:''});
        images.push(media.get(node.image));
        if(node.fit==='cover'){slide.addImage({data,x:box.x,y:box.y,w:dimensions.width/96,h:dimensions.height/96,sizing:{type:'cover',w:box.w,h:box.h}});}
        else {const scale=Math.min(box.w/dimensions.width,box.h/dimensions.height),w=dimensions.width*scale,h=dimensions.height*scale;slide.addImage({data,objectName:node.asset,x:box.x+(box.w-w)/2,y:box.y+(box.h-h)/2,w,h});}
      }else if(node.type==='icon'){
        const name='vector-icon-'+icons.length;
        slide.addShape(pptx.ShapeType.rect,{...box,objectName:name,fill:{color:'FFFFFF',transparency:100},line:{transparency:100}});
        const slot=icons.length,key=[node.icon,node.color,node.x,node.y,node.w,node.h,node.rotation].join(':');
        if(lastIcons[slot]?.key!==key){
          const xml=iconDrawing(await iconSVG(node.icon,node.color),node,1000+slot*1000);
          lastIcons[slot]={key,xml};
        }
        icons.push(lastIcons[slot].xml);
      }
    }
    slide.addNotes(narration?'':item.notes);replacements.push({icons,images,chart,tableId});
  }
  const output=await pptx.write({outputType:'uint8array',compression:true});
  if(!(output instanceof Uint8Array))throw new Error('PPTX export did not return bytes');
  const zip=await JSZip.loadAsync(output);
  if(deck.brand){
    const path='ppt/theme/theme1.xml';
    let xml=await zip.file(path).async('string');
    const {background,foreground,accent}=deck.brand;
    for(const [key,value] of Object.entries({dk1:foreground,lt1:background,dk2:foreground,lt2:background,accent1:accent,accent2:accent,accent3:accent,accent4:accent,accent5:accent,accent6:accent,hlink:accent,folHlink:accent})){
      xml=xml.replace(new RegExp('<a:'+key+'>[^]*?</a:'+key+'>'),'<a:'+key+'><a:srgbClr val="'+value.slice(1)+'"/></a:'+key+'>');
    }
    zip.file(path,xml);
  }
  for(const [index,{icons,images,chart,tableId}]of replacements.entries()){
    if(chart)await finishNativeChart(zip,JSZip,index+1,chart);
    if(images.length)await linkImages(zip,index+1,images);
    const name=`ppt/slides/slide${index+1}.xml`;let xml=await zip.file(name).async('string');
    // PptxGenJS assigns table IDs by slide number, which can collide with the title.
    if(tableId)xml=xml.replace(/id="\d+" name="slides-helper-native-table"/,`id="${tableId}" name="slides-helper-native-table"`);
    xml=xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,shape=>{
      const icon=/<p:cNvPr [^>]*\bname="vector-icon-(\d+)"/.exec(shape);
      if(icon)return icons[Number(icon[1])];
      if(shape.includes('name="slide-title"'))return shape.replace(/<p:nvPr(?:\s*\/>|>\s*<\/p:nvPr>)/,'<p:nvPr><p:ph type="title"/></p:nvPr>');
      return shape;
    });
    if(deck.brand)xml=xml.replace(/<p:pic>[^]*?<\/p:pic>/g,pic=>/name="brand-(logo|master)"/.test(pic)?
      pic.replace(/<a:picLocks\b/,'<a:picLocks noMove="1" noResize="1" noRot="1" noCrop="1"'):pic);
    if(narration)xml=await addNarration(zip,xml,index,deck.slides[index].drawings,narration);
    zip.file(name,xml);
  }
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
