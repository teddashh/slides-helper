import {test,expect} from '@playwright/test';
import {createApp} from '../server.js';
test('rendered AI review includes the actual local cover artwork',async({page})=>{
 const app=createApp({database:':memory:'});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 try{
  await page.goto(`http://127.0.0.1:${app.address().port}/`);
  const result=await page.evaluate(async()=>{
   const {captureSlide}=await import('/studio-tools.js');const themes=await(await fetch('/templates/themes.json')).json();const theme=themes.find(item=>item.id==='ink');
   const slide={id:'cover',title:'Design review',body:'Source artwork',notes:'',layout:'title',duration:60,drawings:[],design:{composition:'cover',eyebrow:'',summary:'',items:[]}};
   const captured=await captureSlide(slide,theme);
   const load=async url=>{const image=new Image();image.src=url;await image.decode();return image;};
   const artwork=await load('/'+theme.cover),actual=await load(captured),expectedCanvas=document.createElement('canvas'),actualCanvas=document.createElement('canvas');
   for(const canvas of [expectedCanvas,actualCanvas]){canvas.width=1280;canvas.height=720;}
   const expected=expectedCanvas.getContext('2d'),observed=actualCanvas.getContext('2d');expected.fillStyle=theme.background;expected.fillRect(0,0,1280,720);
   const scale=Math.max(608/artwork.width,720/artwork.height),w=artwork.width*scale,h=artwork.height*scale;expected.drawImage(artwork,672+(608-w)/2,(720-h)/2,w,h);observed.drawImage(actual,0,0);
   let darkest={sum:765,x:0,y:0};for(let y=160;y<620;y+=4)for(let x=700;x<1240;x+=4){const pixel=expected.getImageData(x,y,1,1).data,sum=pixel[0]+pixel[1]+pixel[2];if(sum<darkest.sum)darkest={sum,x,y};}
   const reference=[...expected.getImageData(darkest.x,darkest.y,1,1).data],pixel=[...observed.getImageData(darkest.x,darkest.y,1,1).data];return {reference,pixel,difference:reference.slice(0,3).reduce((sum,value,i)=>sum+Math.abs(value-pixel[i]),0),darkness:darkest.sum};
  });
  expect(result.darkness).toBeLessThan(600);expect(result.difference,JSON.stringify(result)).toBeLessThan(24);
 }finally{app.closeAllConnections();await new Promise(resolve=>app.close(resolve));}
});
