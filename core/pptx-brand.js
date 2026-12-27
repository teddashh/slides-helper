// Master and layout use the same 1280×720 canvas as the editor. Empty
// placeholders give newly inserted Office slides editable, styled regions.
function placeholder(id,kind,x,y,w,h,pt){
 const index=kind==='title'?'':' idx="'+(id-2)+'"';
 const style='<a:lvl1pPr algn="l"><a:buNone/><a:defRPr sz="'+pt*100+'"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr>';
 return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="brand-'+kind+'"/><p:cNvSpPr/><p:nvPr><p:ph type="'+kind+'"'+index+'/></p:nvPr></p:nvSpPr>'+
  '<p:spPr><a:xfrm><a:off x="'+x*9525+'" y="'+y*9525+'"/><a:ext cx="'+w*9525+'" cy="'+h*9525+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'+
  '<p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle>'+style+'</a:lstStyle><a:p/></p:txBody></p:sp>';
}

export async function writeBrandMaster(zip,brand,media,logo){
 const {background,foreground,accent,font,titlePt,bodyPt,captionPt}=brand;
 const themePath='ppt/theme/theme1.xml';
 let theme=await zip.file(themePath).async('string');
 for(const [key,value] of Object.entries({dk1:foreground,lt1:background,dk2:foreground,lt2:background,accent1:accent,accent2:accent,accent3:accent,accent4:accent,accent5:accent,accent6:accent,hlink:accent,folHlink:accent})){
  theme=theme.replace(new RegExp('<a:'+key+'>[^]*?</a:'+key+'>'),'<a:'+key+'><a:srgbClr val="'+value.slice(1)+'"/></a:'+key+'>');
 }
 // The approved typeface also governs East Asian text in newly inserted slides.
 zip.file(themePath,theme.replace(/(<a:(?:ea|font script="Han[st]") typeface=")[^"]*"/g,'$1'+font+'"'));
 const masterPath='ppt/slideMasters/slideMaster1.xml',linksPath='ppt/slideMasters/_rels/slideMaster1.xml.rels';
 const layoutPath='ppt/slideLayouts/slideLayout1.xml';
 let master=await zip.file(masterPath).async('string'),links=await zip.file(linksPath).async('string');
 const layout=await zip.file(layoutPath).async('string');
 const areas=placeholder(2,'title',64,74,1152,128,titlePt)+placeholder(3,'body',64,224,1152,402,bodyPt);
 const footer=placeholder(4,'ftr',244,670,940,40,captionPt);
 const image=(id,target)=>{
  const type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
  links=links.replace('</Relationships>','<Relationship Id="'+id+'" Type="'+type+'" Target="'+target+'"/></Relationships>');
 };
 const paper=media.get(brand.master);
 if(paper){
  image('paper',paper.target);
  const fill='<p:bg><p:bgPr><a:blipFill><a:blip r:embed="paper"/><a:stretch><a:fillRect/></a:stretch></a:blipFill></p:bgPr></p:bg>';
  master=master.replace('<p:cSld>','<p:cSld>'+fill);
 }
 if(logo){
  // Reuse the exact bounds, locks and bytes of the placed logo. The source
  // slides already have a locked copy and suppress inherited master graphics.
  image('mark',media.get(brand.logo).target);
  logo=logo.replace(/<p:cNvPr id="\d+"/,'<p:cNvPr id="5"').replace(/r:embed="[^"]+"/,'r:embed="mark"');
 }
 for(const [style,size] of [['titleStyle',titlePt],['bodyStyle',bodyPt],['otherStyle',bodyPt]]){
  master=master.replace(new RegExp('<p:'+style+'>[^]*?</p:'+style+'>'),xml=>xml.replace(/sz="\d+"/g,'sz="'+Number(size)*100+'"'));
 }
 zip.file(masterPath,master.replace('</p:spTree>',areas+footer+logo+'</p:spTree>'));
 zip.file(linksPath,links);
 zip.file(layoutPath,layout.replace('preserve="1"','preserve="1" type="tx"').replace('name="DEFAULT"','name="Title and text"')
  .replace(/<p:bg>[^]*?<\/p:bg>/,'').replace('</p:spTree>',areas+'</p:spTree>'));
}
