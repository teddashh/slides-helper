import {parentPort,workerData} from 'node:worker_threads';
import {exportPptx,importPptx} from './pptx.js';
try {
  const result=workerData.operation==='export'?await exportPptx(workerData.value):await importPptx(workerData.value);
  parentPort.postMessage({result});
} catch(error) {
  parentPort.postMessage({error:error.message,statusCode:error.statusCode||400});
}
