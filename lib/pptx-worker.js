import {handoff,renderProof} from './handoff.js';
import {synthesizeNarration} from './speech.js';
import {parentPort,workerData} from 'node:worker_threads';
import {exportPptx,importPptx} from './pptx.js';
import {extractMaterial} from './material.js';
import {importVisualPptx} from './visual-import.js';
try {
  const {operation,value}=workerData;
  let result;
  switch(operation){
    case 'proof': result=(await renderProof(value)).images;break;
    case 'handoff': result=await handoff(value);break;
    case 'narration': result=await synthesizeNarration(value);break;
    case 'material': result=await extractMaterial(value);break;
    case 'export': result=await exportPptx(value);break;
    case 'editable':
    case 'visual': result=await importVisualPptx(Buffer.from(value),operation==='editable');break;
    case 'import': result=await importPptx(value);break;
    default: throw new Error('Unsupported conversion');
  }
  parentPort.postMessage({result});
} catch(error) {
  parentPort.postMessage({error:error.message,statusCode:error.statusCode||400});
}
