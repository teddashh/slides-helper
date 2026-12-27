import examples from '../templates/examples.json' with {type:'json'};
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import themes from '../templates/themes.json' with {type:'json'};
import {validateDeck,ValidationError} from '../core/deck.js';
import {studyPages} from '../core/direction.js';
import {exportPptx} from './pptx.js';
import {importVisualPptx} from './visual-import.js';

export async function renderProof(deck){
 const bytes=await exportPptx(deck);
 const rendered=await importVisualPptx(bytes);
 return {bytes,images:rendered.slides.map(s=>s.image)};
}
export async function handoff(value){
 const deck=validateDeck(value),workflow=deck.workflow;
 if(!workflow||workflow.stage==='outline')throw new ValidationError('Approve an outline or open a slide design first');
 const {bytes,images}=await renderProof(deck);
 const zip=new JSZip();
 zip.file('project.json',JSON.stringify(deck));
 zip.file('presentation.pptx',bytes);
 const references=studyPages(workflow,deck.theme,examples);
 const ids=new Set(references.flatMap(ref=>ref.samples.map(sample=>sample.id)));
 const studies=examples.flatMap(example=>example.slides.filter(s=>ids.has(s.id)).map(s=>({
  id:s.id,theme:example.theme,composition:s.design.composition,
  components:s.design.items.map(item=>({icon:item.icon,hasDetail:Boolean(item.detail),numeric:item.value!==undefined}))
 })));
 zip.file('references.json',JSON.stringify({themes,studies},null,2));
 zip.file('design.json',JSON.stringify({
  theme:deck.brand||themes.find(t=>t.id===deck.theme)||{id:deck.theme},direction:workflow.direction,
  references,reports:workflow.reports,
  history:workflow.log,coverage:workflow.sourceCoverage
 },null,2));
 images.forEach((image,i)=>zip.file('preview/'+String(i+1).padStart(3,'0')+'.jpg',image.split(',')[1],{base64:true}));
 const read=file=>readFile(new URL('../'+file,import.meta.url));
 for(const file of ['LICENSE','core/brand.js','core/deck.js','core/design.js','core/icons.js','core/workflow.js','core/direction.js','core/workflow-schema.js','core/assets/icon-index.js','core/assets/tabler-LICENSE.txt','core/assets/phosphor-LICENSE.txt']){
  zip.file(file,await read(file));
 }
 zip.file('package.json',JSON.stringify({private:true,type:'module'}));
 zip.file('SKILL.md',await read('skills/slides-helper/SKILL.md'));
 zip.file('resume.mjs',(await read('scripts/resume.mjs')).toString().replaceAll("from '../core/","from './core/"));
 return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:3}});
}
