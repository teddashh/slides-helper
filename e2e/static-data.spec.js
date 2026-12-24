import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {XMLParser} from 'fast-xml-parser';
import {importPptx} from '../lib/pptx.js';

const demo=process.env.STATIC_EXPORT_URL||'http://127.0.0.1:4174/dist/';
const parser=new XMLParser({ignoreAttributes:false,parseTagValue:false});

test('static spreadsheet slides export a native table and chart with an editable Excel workbook',async({page,context})=>{
 const blocked=[];
 await context.route('**/*',route=>{
  const request=route.request(),url=request.url();
  if(request.method()==='GET'&&url.startsWith(demo)&&!url.includes('/api/'))return route.continue();
  blocked.push(url);
  return route.abort();
 });
 await page.goto(demo);
 await page.locator('[data-theme=editorial]').click();
 await page.locator('#workflow-resume').click();
 await page.locator('[data-design-slide="0"]').click();
 for(const [mode,title,data] of [
  ['bar-chart','Change by region','Region\tChange\n東區 & West\t2.50%\nSouth\t-4%\nNorth\t0%'],
  ['table','Branch totals','Branch,Prior,Current\nA & B,,0045\n"East, HQ",7,0']
 ]){
  await page.locator('#paste-data').click();
  await page.locator('#data-source').fill(data);
  await page.locator('#data-title').fill(title);
  await page.locator('#data-mode').selectOption(mode);
  await page.locator('#data-position').selectOption('insert');
  await expect(page.locator('#data-native')).toBeChecked();
  await page.locator('#data-save').click();
  await expect(page.locator('#design-title')).toHaveValue(title);
 }
 await page.locator('#design-open-canvas').click();
 const download=page.waitForEvent('download');
 await page.locator('#export-pptx').click();
 const bytes=await readFile(await(await download).path());
 expect(blocked).toEqual([]);

 const zip=await JSZip.loadAsync(bytes);
 expect(await zip.file('ppt/slides/slide2.xml').async('string')).toContain('<c:chart ');
 expect(await zip.file('ppt/slides/slide3.xml').async('string')).toContain('<a:tbl>');
 const charts=zip.file(/^ppt\/charts\/chart\d+\.xml$/);
 expect(charts).toHaveLength(1);
 const chart=charts[0].name.split('/').pop();
 const links=await zip.file('ppt/charts/_rels/'+chart+'.rels').async('string');
 const target=parser.parse(links).Relationships.Relationship['@_Target'];
 expect(target).toMatch(/^\.\.\/embeddings\/[^/]+\.xlsx$/);
 const workbook=await JSZip.loadAsync(await zip.file('ppt/'+target.slice(3)).async('uint8array'));
 const rows=parser.parse(await workbook.file('xl/worksheets/sheet1.xml').async('string')).worksheet.sheetData.row;
 const strings=parser.parse(await workbook.file('xl/sharedStrings.xml').async('string')).sst.si;
 const styles=parser.parse(await workbook.file('xl/styles.xml').async('string')).styleSheet;
 const formats=new Map(styles.numFmts.numFmt.map(f=>[f['@_numFmtId'],f['@_formatCode']]));
 expect(rows.slice(1).map(({c:[label,value]})=>{
  expect(label['@_t']).toBe('s');
  expect(value['@_t']??'n').toBe('n');
  const style=styles.cellXfs.xf[value['@_s']];
  return [strings[label.v].t,value.v,formats.get(style['@_numFmtId'])];
 })).toEqual([['東區 & West','0.025','0.00%'],['South','-0.04','0%'],['North','0','0%']]);

 const {slides}=await importPptx(bytes);
 expect(slides[1]).toMatchObject({title:'Change by region',design:{composition:'bar-chart',nativeData:true,
  columns:['Region','Change'],items:[{label:'東區 & West',detail:'2.50%',value:2.5},{label:'South',detail:'-4%',value:-4},{label:'North',detail:'0%',value:0}]}});
 expect(slides[2]).toMatchObject({title:'Branch totals',design:{composition:'table',nativeData:true,
  columns:['Branch','Prior','Current'],rows:[['A & B','','0045'],['East, HQ','7','0']]}});
});

test('the guide example yields a three-page audience deck with a chart, a table and no speaker notes',async({page})=>{
 await page.goto(demo+'guide.html');
 const file=page.waitForEvent('download');
 await page.locator('a[download][href="./reading-room.json"]').click();
 const sample=await readFile(await(await file).path());
 expect(JSON.parse(sample).slides.every(slide=>slide.notes)).toBe(true);
 await page.goto(demo);
 await page.locator('#file-input').setInputFiles({name:'reading-room.json',mimeType:'application/json',buffer:sample});
 await page.locator('#export-audience-pptx').click();
 await page.locator('#export-range').fill('1-3');
 const download=page.waitForEvent('download');
 await page.locator('#export-selected').click();
 const result=await importPptx(await readFile(await(await download).path()));
 expect(result.slides).toHaveLength(3);
 expect(result.slides.every(slide=>!slide.notes)).toBe(true);
 expect(result.slides[1].design.items.map(i=>i.value)).toEqual([25,12.5,0,-10]);
 expect(result.slides[2].design.rows[3]).toEqual(['港邊','60','54','-6','-10%']);
});
