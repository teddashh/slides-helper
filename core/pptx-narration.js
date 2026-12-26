// The recorder and import pipeline normalize to a canonical PCM WAV. Validate
// the complete byte range before trusting a saved clip or its claimed duration.
export function wavDurationMs(wav){
 const invalid='請使用完整的 16 位元 PCM WAV。 / Expected a complete 16-bit PCM WAV.';
 if(!(wav instanceof Uint8Array)||wav.byteLength<=44)throw new Error(invalid);
 const view=new DataView(wav.buffer,wav.byteOffset,wav.byteLength);
 const word=at=>view.getUint16(at,true),uint=at=>view.getUint32(at,true);
 const tag=at=>String.fromCharCode(...wav.subarray(at,at+4));
 const rate=uint(24),channels=word(22),frame=channels*2,length=wav.byteLength-44;
 if(tag(0)!=='RIFF'||uint(4)!==wav.byteLength-8||tag(8)!=='WAVE'||
    tag(12)!=='fmt '||uint(16)!==16||word(20)!==1||![1,2].includes(channels)||
    rate<8000||rate>48000||uint(28)!==rate*frame||word(32)!==frame||word(34)!==16||
    tag(36)!=='data'||uint(40)!==length||length%frame)throw new Error(invalid);
 return Math.max(1,Math.round(length*1000/(rate*frame)));
}
