import {test,expect} from '@playwright/test';
import JSZip from 'jszip';

test('local narrated export keeps imported PNG and JPEG bytes under the worker CSP',async({page})=>{
 const response=await page.goto('/');
 expect(response.headers()['content-security-policy']).toContain("connect-src 'self';");
 const {bytes,images}=await page.evaluate(async()=>{
  const {createDeck,createSlide}=await import('./core/deck.js');
  const {browserPowerPoint}=await import('./browser-pptx.js');
  const deck=createDeck('Images');
  deck.slides.push(createSlide('Imported photo'));
  const canvas=document.createElement('canvas');
  canvas.width=64;canvas.height=36;
  canvas.getContext('2d').fillRect(0,0,30,20);
  const images=['png','jpeg'].map(type=>canvas.toDataURL('image/'+type));
  deck.slides.forEach((slide,i)=>{slide.image=images[i];});
  const wav=new Uint8Array(44+320),header=new DataView(wav.buffer);
  for(const [index,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])wav.set(new TextEncoder().encode(tag),index);
  for(const [index,n] of [[4,wav.length-8],[16,16],[24,8000],[28,16000],[40,wav.length-44]])header.setUint32(index,n,true);
  for(const [index,n] of [[20,1],[22,1],[32,2],[34,16]])header.setUint16(index,n,true);
  const pptx=await browserPowerPoint(deck,{narration:{pages:[{wav,durationMs:20},null],autoAdvance:true}});
  return {bytes:Array.from(new Uint8Array(await pptx.arrayBuffer())),images};
 });
 const archive=await JSZip.loadAsync(Buffer.from(bytes));
 const media=await Promise.all(archive.file(/^ppt\/media\//).map(file=>file.async('base64')));
 for(const data of images)expect(media).toContain(data.split(',')[1]);
 expect(archive.file(/\.wav$/)).toHaveLength(1);
});
