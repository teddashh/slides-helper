import {readFile,writeFile} from 'node:fs/promises';
import {validateDeck} from '../core/deck.js';
import {applyAIDesign,reopenWorkflow} from '../core/workflow.js';
import {searchIcons} from '../core/icons.js';

const [id,change,output,source='project.json']=process.argv.slice(2);
if(id==='--render'){
 const port=Number(process.argv[5]??4173);
 if(!Number.isSafeInteger(port)||port<1||port>65535)throw new Error('Provide a local port number');
 if(!change||!output||!output.endsWith('.zip'))throw new Error('Usage: node resume.mjs --render revised.json checked.zip [port]');
 const deck=validateDeck(JSON.parse(await readFile(change,'utf8')));
 const proof=await fetch('http://127.0.0.1:'+port+'/api/export/pptx?mode=handoff',{
  method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',
  body:JSON.stringify(deck),signal:AbortSignal.timeout(125000)
 });
 if(!proof.ok||proof.headers.get('content-type')!=='application/zip')throw new Error('Export failed. Check the local app and its CPU renderer.');
 await writeFile(output,new Uint8Array(await proof.arrayBuffer()),{flag:'wx',mode:0o600});
}else if(id==='--icons'){
 console.log(JSON.stringify(searchIcons(change,'',16,0,true).map(icon=>icon.id)));
}else{
 if(!id||!change||!output)throw new Error('Usage: node resume.mjs SLIDE_ID edit.json revised.json [project.json]');
 let deck=validateDeck(JSON.parse(await readFile(source,'utf8')));
 const index=deck.slides.findIndex(slide=>slide.id===id);
 if(index<0)throw new Error('Unknown slide ID');
 if(deck.workflow?.stage==='ready')deck=reopenWorkflow(deck);
 const patch=JSON.parse(await readFile(change,'utf8'));
 if(!patch||typeof patch!=='object'||!Object.keys(patch).length||Object.keys(patch).some(key=>!['title','body','notes','design'].includes(key)))throw new Error('Provide title, body, notes or a complete design');
 const next=applyAIDesign(deck,{slides:[patch]},index);
 await writeFile(output,JSON.stringify(next),{flag:'wx',mode:0o600});
 console.log(JSON.stringify(next.workflow.reports.find(report=>report.slideId===id)));
}
