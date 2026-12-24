import {createSlide} from './deck.js';
import {validateDesign} from './design.js';
import {saveSlideVersion,replaceWorkflowSlides} from './workflow.js';

// Copy/paste from spreadsheets is normally tab-delimited. CSV is accepted
// with doubled quotes. Each record must fit a single line of the slide body.
function records(source,tr){
 const lines=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n');
 if(source.length>16000||lines.length<2||lines.length>11)throw new Error(tr('請提供欄名與 1 至 10 列資料。','Include a header and 1–10 data rows.'));
 const separator=lines[0].includes('\t')?'\t':',';
 return lines.map((line,r)=>{
  const fields=[];let cell='',quoted=false,closed=false;
  for(let i=0;i<line.length;i++){
   const ch=line[i];
   if(quoted){
    if(ch!=='"')cell+=ch;
    else if(line[i+1]==='"'){cell+='"';i++;}
    else{quoted=false;closed=true;}
   }else if(ch===separator){fields.push(cell.trim());cell='';closed=false;}
   else if(!cell&&!closed&&ch==='"')quoted=true;
   else if(closed&&ch.trim())throw new Error(tr(`第 ${r+1} 列引號後有多餘字元。`,`Unexpected text after quote in row ${r+1}.`));
   else cell+=ch;
  }
  if(quoted)throw new Error(tr(`第 ${r+1} 列引號未關閉。請移除儲存格內的換行。`,`Unclosed quote on row ${r+1}. Remove line breaks within cells.`));
  fields.push(cell.trim());
  return fields;
 });
}

export function sheetDesign(source,composition,native=true,tr=(_,en)=>en){
 const [columns,...rows]=records(source,tr);
 if(columns.length<2||columns.length>6||columns.some(c=>!c))throw new Error(tr('首列需要 2 至 6 個欄名，用 Tab 或逗號分隔。','Use 2–6 column names separated by tabs or commas.'));
 const bad=rows.findIndex(row=>row.length!==columns.length);
 if(bad!==-1)throw new Error(tr(`第 ${bad+2} 列需要 ${columns.length} 欄。`,`Row ${bad+2} needs ${columns.length} columns.`));
 if(composition==='table')return validateDesign({composition,columns,rows,nativeData:native});
 if(composition!=='bar-chart'||columns.length!==2)throw new Error(tr('橫條圖需要兩欄，第一欄為名稱，第二欄為數值。','A bar chart needs two columns, a label and a number.'));
 const percent=/[%％]$/.test(rows[0][1]);
 const items=rows.map(([label,raw],r)=>{
  if(!label||!/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?\s*[%％]?$/.test(raw)||percent!==/[%％]$/.test(raw))
   throw new Error(tr(`請檢查第 ${r+2} 列的名稱、數值與百分比單位。`,`Check the label, number and percentage unit on row ${r+2}.`));
  const detail=raw.replace(/[+,\s]/g,'');
  const numeric=detail.replace(/[%％]$/,'');
  if(numeric.replace(/^-?0*\.?0*/,'').replace('.','').length>15||Math.abs(Number(numeric))>1e12||/\.\d{11}/.test(numeric))throw new Error(tr('數字精度超過圖表範圍，請使用表格。','Use a table to preserve numbers of this precision.'));
  return {label,detail,value:Number(numeric)};
 });
 return validateDesign({composition,columns,items,nativeData:native});
}

export function formatSheet(design){
 if(!design)return '';
 const table=design.composition==='table';
 if(!table&&design.composition!=='bar-chart')return '';
 const rows=table?design.rows:design.items.map(item=>[item.label,item.detail||String(item.value??'')]);
 if(!rows?.length)return '';
 const columns=design.columns?.length?design.columns:['Label','Value'];
 return [columns,...rows].map(row=>row.map(s=>/["\t]/.test(s)?'"'+s.replaceAll('"','""')+'"':s).join('\t')).join('\n');
}

export function dataBody(design){
 return design.composition==='table'?[design.columns,...design.rows].map(row=>row.join(' | ')).join('\n')
  :design.items.map(item=>item.label+'：'+item.detail).join('\n');
}

export function placeDataSlide(deck,index,title,design,replace){
 const current=deck.slides[index];
 if(!current||deck.workflow?.stage!=='design'||(replace&&current.image))throw new Error('Select an editable slide first.');
 const previous=replace?saveSlideVersion(deck,index,'Before data edit'):deck;
 const slides=previous.slides.slice();
 const slide=replace?{...current}:createSlide();
 const footer=current.design?.footer??deck.workflow.input.footer;
 slide.title=title.trim();
 slide.layout='bullets';
 slide.design={...design,...(footer?{footer}:{}),...(replace?{eyebrow:current.design?.eyebrow||'',summary:current.design?.summary||''}:{})};
 slide.body=dataBody(design);
 slides.splice(index+(replace?0:1),replace?1:0,slide);
 const next=replaceWorkflowSlides(previous,slides);
 if(replace&&next.workflow.sourceCoverage.some(s=>!s.covered&&deck.workflow.sourceCoverage.some(old=>old.sourceId===s.sourceId&&old.covered)))throw new Error('保留必用素材，請改為新增頁面。 / Insert a new page to keep required sources.');
 return next;
}
