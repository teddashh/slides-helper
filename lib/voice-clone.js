import {spawn} from 'node:child_process';
import {statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {StoreError} from './store.js';

const script=fileURLToPath(new URL('../scripts/zipvoice.py',import.meta.url));
const maxBytes=44+24000*2*300;

function pcm(bytes,rate){
  return bytes.length>44&&bytes.length%2===0&&bytes.toString('latin1',0,4)==='RIFF'&&
    bytes.readUInt32LE(4)===bytes.length-8&&bytes.toString('latin1',8,16)==='WAVEfmt '&&
    bytes.readUInt32LE(16)===16&&bytes.readUInt16LE(20)===1&&bytes.readUInt16LE(22)===1&&
    bytes.readUInt32LE(24)===rate&&bytes.readUInt32LE(28)===rate*2&&
    bytes.readUInt16LE(32)===2&&bytes.readUInt16LE(34)===16&&
    bytes.toString('latin1',36,40)==='data'&&bytes.readUInt32LE(40)===bytes.length-44;
}

function validText(text,max){
  return typeof text==='string'&&text.length<=max&&!/\p{Surrogate}/u.test(text)&&/[\p{L}\p{N}]/u.test(text)&&
    !Array.from(text).some(c=>c.charCodeAt(0)<32&&!'\n\r\t'.includes(c));
}

export function validateVoiceRequest(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||input.consent!==true||
     Object.keys(input).some(k=>!['text','referenceText','referenceWav','consent'].includes(k))){
    throw new StoreError('Only condition speech on your own voice with explicit consent.',400);
  }
  if(!validText(input.text,600)||!validText(input.referenceText,300)){
    throw new StoreError('Provide up to 600 characters of narration and 300 characters of matching reference text.',400);
  }
  const encoded=input.referenceWav;
  const invalid=new StoreError('Use a 3–15 second mono PCM WAV at 16 kHz, 16 bit.',400);
  if(typeof encoded!=='string'||encoded.length>640060)throw invalid;
  const buffer=Buffer.from(encoded,'base64');
  if(buffer.toString('base64')!==encoded||buffer.length<44+32000*3||buffer.length>44+32000*15||!pcm(buffer,16000))throw invalid;
  let energy=0;
  for(let i=44;i<buffer.length;i+=2)energy+=buffer.readInt16LE(i)**2;
  if(energy<(buffer.length-44)/2*32**2)throw new StoreError('Reference is too quiet. Record your voice again.',400);
}

// One short-lived CPU process per request. No script, voice or reference is
// written to disk, passed in process arguments or included in server logs.
export function createVoiceClone(directory,{timeoutMs=900000}={}){
  const python=path.resolve(directory||'.','venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const files=[python,'NOTICE.txt','tokens.txt','encoder.int8.onnx','decoder.int8.onnx','lexicon.txt','lexicon-en-us.txt','vocos_24khz.onnx'];
  let active=null;
  function available(){
    if(!directory)return false;
    try{return files.every(name=>statSync(path.resolve(directory,name)).isFile());}
    catch{return false;}
  }
  async function run(input,signal){
    if(!available())throw new StoreError('Local voice conditioning is not configured.',403);
    if(active)throw new StoreError('A voice job is running. Please try again when it finishes.',429);
    validateVoiceRequest(input);
    if(signal.aborted)throw new StoreError('Voice generation cancelled.',499);
    return new Promise((resolve,reject)=>{
      const child=spawn(python,['-IB',script],{cwd:directory,stdio:['pipe','pipe','ignore'],windowsHide:true,
        env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,LANG:'C.UTF-8'}});
      const chunks=[];
      let size=0,failure;
      function fail(message,code){
        if(failure)return;
        failure=new StoreError(message,code);
        child.kill('SIGKILL');
      }
      const abort=()=>fail('Voice generation cancelled.',499);
      active=abort;
      const timer=setTimeout(()=>fail('The local voice job timed out. Try a shorter script.',408),timeoutMs);
      signal.addEventListener('abort',abort,{once:true});
      child.once('error',()=>fail('The local voice engine could not start.',422));
      child.stdin.on('error',()=>fail('The local voice engine stopped.',422));
      child.stdout.on('data',chunk=>{
        if(failure)return;
        size+=chunk.length;
        if(size>maxBytes)return fail('Split long notes into shorter sections.',422);
        chunks.push(chunk);
      });
      child.once('close',code=>{
        clearTimeout(timer);
        signal.removeEventListener('abort',abort);
        active=null;
        if(failure)return reject(failure);
        const wav=Buffer.concat(chunks);
        if(code!==0||!pcm(wav,24000))return reject(new StoreError('Local synthesis failed. Check the transcript or use a shorter script.',422));
        resolve(wav);
      });
      child.stdin.end(JSON.stringify(input));
    });
  }
  return {available,run,cancel:()=>active?.()};
}
