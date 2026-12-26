import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {createApp} from '../server.js';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createVoiceClone,validateVoiceRequest} from '../lib/voice-clone.js';

async function server(t,settings={}){
  const app=createApp({database:':memory:',externalServices:false,...settings});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>app.close());
  const url='http://127.0.0.1:'+app.address().port+'/api/voice-clone';
  return {
    status:async()=> (await fetch(url)).json(),
    post:(input,opts={})=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),...opts}),
  };
}
function reference(){
  const frame=Buffer.alloc(44+32000*4);
  frame.write('RIFF');frame.writeUInt32LE(frame.length-8,4);frame.write('WAVEfmt ',8);
  frame.writeUInt32LE(16,16);frame.writeUInt16LE(1,20);frame.writeUInt16LE(1,22);
  frame.writeUInt32LE(16000,24);frame.writeUInt32LE(32000,28);frame.writeUInt16LE(2,32);frame.writeUInt16LE(16,34);
  frame.write('data',36);frame.writeUInt32LE(frame.length-44,40);
  for(let i=44;i<frame.length;i+=2)frame.writeInt16LE(12000*Math.sin(i/20),i);
  return frame;
}
const request={text:'歡迎大家',referenceText:'A local recording for this presentation.',consent:true,referenceWav:reference().toString('base64')};
test('no local voice cloning on unconfigured machines or embedded shared servers',async t=>{
  for(const settings of [{zipvoiceDirectory:''},{zipvoiceDirectory:'/missing'},{embedded:true,zipvoiceDirectory:process.env.SLIDES_ZIPVOICE_DIR}]){
    const api=await server(t,settings);
    assert.deepEqual(await api.status(),{available:false});
    assert.equal((await api.post({})).status,403);
  }
});
test('local voice conditioning accepts only explicit consent, bounded speech and canonical PCM',async()=>{
  assert.doesNotThrow(()=>validateVoiceRequest(request));
  for(const patch of [{consent:false},{consent:'true'},{consent:undefined},{referenceWav:'not audio'},{referenceText:''},{referenceText:'1'.repeat(301)},{text:'x'.repeat(601)},{text:'\0'},{file:'unexpected'}]){
    assert.throws(()=>validateVoiceRequest({...request,...patch}));
  }
  for(const offset of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
    const bytes=reference();bytes[offset]^=1;
    assert.throws(()=>validateVoiceRequest({...request,referenceWav:bytes.toString('base64')}));
  }
  const silent=reference();silent.fill(0,44);
  assert.throws(()=>validateVoiceRequest({...request,referenceWav:silent.toString('base64')}));
});
test('noncommercial opt-in is required before the CPU installer writes or downloads anything',()=>{
  const run=spawnSync('python3',['scripts/install-zipvoice.py'],{encoding:'utf8'});
  assert.equal(run.status,2);
  assert.match(run.stderr,/--accept-noncommercial/);
});

// Exercise the real HTTP and subprocess boundaries on CI without model downloads.
// A real synthetic reference can be checked with SLIDES_TEST_ZIPVOICE_DIR below.
if(process.platform!=='win32'){
  test('a local CPU job can be cancelled, times out, releases its slot and returns private WAV data',async t=>{
    const dir=await mkdtemp(path.join(tmpdir(),'slides-zipvoice-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const bin=path.join(dir,'venv/bin');
    await mkdir(bin,{recursive:true});
    await writeFile(path.join(bin,'python'),`#!/usr/bin/env node
      let data='';
      process.stdin.on('data',chunk=>data+=chunk);
      process.stdin.on('end',()=>{
        const message=JSON.parse(data);
        if(message.text==='slow')return setTimeout(()=>process.exit(1),60000);
        if(message.text==='bad')return process.stdout.write('incomplete');
        const pcm=Buffer.from(message.referenceWav,'base64');
        pcm.writeUInt32LE(24000,24);
        pcm.writeUInt32LE(48000,28);
        process.stdout.write(pcm);
      });`,{mode:0o700});
    for(const file of ['NOTICE.txt','tokens.txt','lexicon.txt','lexicon-en-us.txt','encoder.int8.onnx','decoder.int8.onnx','vocos_24khz.onnx']){
      await writeFile(path.join(dir,file),'fixture');
    }
    const host=await server(t,{zipvoiceDirectory:dir});
    const managed=await server(t,{zipvoiceDirectory:dir,embedded:true});
    assert.deepEqual(await host.status(),{available:true});
    assert.deepEqual(await managed.status(),{available:false});
    assert.equal((await managed.post(request)).status,403);
    assert.equal((await host.post(request,{headers:{origin:'https://other.invalid','Content-Type':'application/json'}})).status,403);
    assert.equal((await host.post({...request,consent:false})).status,400);
    assert.equal((await host.post({...request,text:'bad'})).status,422);
    const slow={...request,text:'slow'};
    const local=createVoiceClone(dir,{timeoutMs:8000});
    const controller=new AbortController();
    const pending=local.run(slow,controller.signal);
    await assert.rejects(local.run(slow,controller.signal),{statusCode:429});
    controller.abort();
    await assert.rejects(pending,{statusCode:499});
    await assert.rejects(createVoiceClone(dir,{timeoutMs:10}).run(slow,new AbortController().signal),{statusCode:408});
    const result=await local.run(request,new AbortController().signal);
    assert.equal(result.readUInt32LE(24),24000);
    const response=await host.post(request);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.headers.get('content-type'),'audio/wav');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),result);
  });
}

if(process.env.SLIDES_TEST_ZIPVOICE_DIR){
  test('installed CPU model synthesizes Traditional Chinese and English using only a synthetic reference',async t=>{
    const api=await server(t,{zipvoiceDirectory:process.env.SLIDES_TEST_ZIPVOICE_DIR});
    const referenceText='This is a short recording for the community library project. Thank you for listening.';
    const spoken=spawnSync('espeak-ng',['-v','en-us','-s','145',referenceText,'--stdout']);
    assert.equal(spoken.status,0);
    const pcm=spawnSync('ffmpeg',['-loglevel','error','-i','pipe:0','-ar','16000','-ac','1','-f','s16le','pipe:1'],{input:spoken.stdout});
    assert.equal(pcm.status,0);
    const header=reference().subarray(0,44);
    header.writeUInt32LE(pcm.stdout.length+36,4);
    header.writeUInt32LE(pcm.stdout.length,40);
    const referenceWav=Buffer.concat([header,pcm.stdout]).toString('base64');
    for(const text of ['歡迎大家參加圖書館的講座。','The reading room opens in June.']){
      const res=await api.post({text,referenceText,referenceWav,consent:true});
      assert.equal(res.status,200);
      const wav=Buffer.from(await res.arrayBuffer());
      assert.equal(wav.readUInt32LE(24),24000);
      assert.equal(wav.readUInt32LE(40),wav.length-44);
      assert.ok(wav.length>24000);
      assert.ok(wav.subarray(-12000).every(b=>b===0),'250 ms of headroom before advancing');
    }
  });
}
