import {parentPort,workerData} from 'node:worker_threads';
import {exportPptx,importPptx} from './pptx.js';
import {importVisualPptx} from './visual-import.js';
try {
  const result=workerData.operation==='export'?await exportPptx(workerData.value):workerData.operation==='visual'?await importVisualPptx(Buffer.from(workerData.value)):await importPptx(workerData.value);
  parentPort.postMessage({result});
} catch(error) {
  parentPort.postMessage({error:error.message,statusCode:error.statusCode||400});
}
