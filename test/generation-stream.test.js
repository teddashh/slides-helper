import test from 'node:test';
import assert from 'node:assert/strict';
import {generationEvents} from '../public/generation.js';

test('generation readers handle split CRLF, UTF-8 and multi-line data and close on the first outcome',async()=>{
 const bytes=new TextEncoder().encode(': pulse\r\n\r\nevent:status\r\ndata: {"message":\r\ndata:"設計"}\r\n\r\nevent: complete\ndata: {"deck":1}\n\nevent: complete\ndata: {"deck":2}\n\n');
 let offset=0,canceled=false;
 const stream=new ReadableStream({
  pull(controller){if(offset<bytes.length)controller.enqueue(bytes.subarray(offset,++offset));else controller.close();},
  cancel(){canceled=true;}
 });
 const items=await Array.fromAsync(generationEvents(stream));
 assert.deepEqual(items,[{event:'status',data:{message:'設計'}},{event:'complete',data:{deck:1}}]);
 assert.ok(canceled);assert.equal(stream.locked,false);
});
test('malformed responses release the upstream reader even if the connection stays open',async()=>{
 let canceled=false;
 const stream=new ReadableStream({
  start(controller){controller.enqueue(new TextEncoder().encode('event: status\ndata: invalid\n\n'));},
  cancel(){canceled=true;}
 });
 await assert.rejects(Array.fromAsync(generationEvents(stream)),SyntaxError);
 assert.equal(stream.locked,false);assert.ok(canceled);
});
test('a valid terminal event does not hang if the server keeps the connection open', {timeout:2000},async()=>{
 let canceled=false;
 const stream=new ReadableStream({
  start(controller){controller.enqueue(new TextEncoder().encode('event: complete\ndata: {"deck":1}\n\n'));},
  cancel(){canceled=true;}
 });
 assert.deepEqual(await Array.fromAsync(generationEvents(stream)),[{event:'complete',data:{deck:1}}]);
 assert.equal(stream.locked,false);assert.ok(canceled);
});
