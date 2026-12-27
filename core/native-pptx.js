// One tagged scene group maps to one Office object. Keep the fitted sizes and
// palette of the matching text, row fill and rule in the browser scene.
export function addNativeTable(slide,scene,header,box){
  const {columns,rows}=scene.source,parts=scene.nodes.filter(n=>n.dataObject==='part');
  const fg=header.fill.slice(1),bg=scene.background.slice(1);
  const panel=parts.find(n=>n.type==='rect').fill.slice(1),rule=parts.find(n=>n.type==='line').color.slice(1);
  const labels=parts.filter(n=>n.type==='text').values();
  const cells=[columns,...rows].map((row,index)=>row.map(text=>{
    // Empty cells have no scene text node, but still need an Office cell.
    const size=text?labels.next().value.size:16;
    return {text,options:{
      bold:index===0,fontFace:scene.brand?scene.brand.font:/[\u2e80-\uffff]/.test(text)?'Noto Sans CJK TC':'Arial',fontSize:size*.75,
      color:index?fg:bg,fill:{color:index===0?fg:index%2?panel:bg}
    }};
  }));
  const none={type:'none'};
  slide.addTable(cells,{...box,h:box.h*cells.length,rowH:box.h,autoPage:false,
    objectName:'slides-helper-native-table',align:'left',valign:'middle',
    border:[none,none,{color:rule,pt:.75},none],margin:[0,14/96,0,14/96]});
}

export function addNativeChart(slide,scene,axis){
  const {items,columns}=scene.source,parts=scene.nodes.filter(n=>n.dataObject==='part');
  const labels=items.map(item=>item.label),percent=/[%％]/.test(items[0].detail);
  // Parse the validated decimal once so 11.20% becomes 0.112, avoiding
  // extra binary rounding from dividing the already-parsed number by 100.
  const values=items.map(item=>percent?Number(item.detail.replace(/\s*[%％]$/,'e-2')):item.value);
  const formats=items.map(item=>{
    const source=item.detail||String(item.value);
    const digits=(source.match(/\.(\d+)/)?.[1].length||0)+Number(source.split('e-')[1]||0);
    return '0'+(digits?'.'+'0'.repeat(Math.min(digits,15)):'')+(percent?'%':'');
  });
  const format=formats.reduce((a,b)=>a.length>=b.length?a:b);
  const text=parts.find(n=>n.type==='text'),fg=text.color.slice(1);
  const accent=parts.find(n=>n.type==='rect').fill.slice(1);
  const category=columns?.[0]||'',series=columns?.[1]||'Value';
  slide.addChart('bar',[{name:series,labels,values}],{
    objectName:'slides-helper-native-bar',altText:category,x:text.x/96,y:axis.y/96,w:(scene.width-2*text.x)/96,h:axis.h/96,
    barDir:'bar',barGrouping:'clustered',barGapWidthPct:Math.max(50,Math.round(100*(axis.h/items.length/36-1))),
    chartColors:[accent],showValue:true,dataLabelColor:fg,dataLabelFontSize:scene.brand?.bodyPt||15,dataLabelFontFace:scene.brand?.font,dataLabelFontBold:true,
    dataLabelFormatCode:format,valLabelFormatCode:format,valAxisLabelFormatCode:format,
    catAxisOrientation:'maxMin',catAxisLabelPos:'low',catAxisLineColor:axis.color.slice(1),
    catAxisLabelFontSize:Math.min(...parts.filter(n=>n.type==='text').map(n=>n.size))*.75,
    catAxisLabelFontFace:scene.brand?scene.brand.font:labels.some(label=>/[\u2e80-\uffff]/.test(label))?'Noto Sans CJK TC':'Arial',
    catAxisLabelColor:fg,valAxisHidden:true,valGridLine:{style:'none'}
  });
  return {category,series,formats,format};
}

// PptxGenJS 4.0.1 emits empty worksheet cells for zero, a stray apostrophe
// in the table range, and no cell styles. Repair just our single-series sheets.
export async function finishNativeChart(zip,JSZip,page,{category,series,formats,format}){
  // Chart numbers are global to the library across successive exports.
  const rels=await zip.file(`ppt/slides/_rels/slide${page}.xml.rels`).async('string');
  const id=rels.match(/\/charts\/chart(\d+)\.xml"/)[1];
  const name=`ppt/embeddings/Microsoft_Excel_Worksheet${id}.xlsx`;
  const book=await JSZip.loadAsync(await zip.file(name).async('uint8array'));
  const edit=async(path,change)=>book.file(path,change(await book.file(path).async('string')));
  const codes=[...new Set(formats)];
  await edit('xl/styles.xml',styles=>{
    const nums=codes.map((code,i)=>`<numFmt numFmtId="${164+i}" formatCode="${code}"/>`).join('');
    const cells=[0,...codes.map((_,i)=>164+i)].map(id=>`<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>`).join('');
    return styles.replace(/<numFmts [^]*?<\/numFmts>/,`<numFmts count="${codes.length}">${nums}</numFmts>`)
      .replace('</borders>',`</borders><cellXfs count="${codes.length+1}">${cells}</cellXfs>`);
  });
  await edit('xl/worksheets/sheet1.xml',sheet=>sheet.replace(/<c r="B(\d+)"><v>([^<]*)<\/v>/g,(_,row,value)=>
    `<c r="B${row}" s="${1+codes.indexOf(formats[row-2])}"><v>${value||'0'}</v>`));

  // Keep both original column names. The library leaves A1 blank and
  // silently rewrites any occurrence of “X-Axis” in B1 to “X-Values”.
  const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  await edit('xl/tables/table1.xml',table=>table.replace(/(ref="A1:B\d+)'"/,'$1"')
    .replace('name="Column1"',()=>`name="${escape(category||'Column1')}"`));
  await edit('xl/sharedStrings.xml',strings=>strings.replace(/<si><t xml:space="preserve"><\/t><\/si><si><t>[^<]*<\/t><\/si>/,
    ()=>[category,series].map(name=>`<si><t xml:space="preserve">${escape(name)}</t></si>`).join('')));
  zip.file(name,await book.generateAsync({type:'uint8array',compression:'DEFLATE'}));
  // A series format alone would pad all labels to the longest decimal.
  if(codes.length>1){
    const path=`ppt/charts/chart${id}.xml`,chart=await zip.file(path).async('string');
    // LibreOffice defaults to showing category and series on overridden points.
    const valueOnly='<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>';
    const overrides=formats.map((code,i)=>code===format?'':
      `<c:dLbl><c:idx val="${i}"/><c:numFmt formatCode="${code}" sourceLinked="0"/>${valueOnly}</c:dLbl>`).join('');
    zip.file(path,chart.replace('<c:dLbls>','<c:dLbls>'+overrides));
  }
}
