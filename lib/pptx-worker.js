import {handoff} from './handoff.js';
import {synthesizeNarration} from './speech.js';
import {parentPort,workerData} from 'node:worker_threads';
import {exportPptx,importPptx} from './pptx.js';
import {extractMaterial} from './material.js';
import {importVisualPptx} from './visual-import.js';
try {
  const result=workerData.operation==='handoff'?await handoff(workerData.value):workerData.operation==='narration'?await synthesizeNarration(workerData.value):workerData.operation==='material'?await extractMaterial(workerData.value):workerData.operation==='export'?await exportPptx(workerData.value):workerData.operation==='visual'?await importVisualPptx(Buffer.from(workerData.value)):await importPptx(workerData.value);
  parentPort.postMessage({result});
} catch(error) {
  parentPort.postMessage({error:error.message,statusCode:error.statusCode||400});
}
