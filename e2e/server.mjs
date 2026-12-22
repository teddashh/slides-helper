// Real application and SQLite, with a local HTTP-only generation provider fixture.
import http from 'node:http';
import {createApp} from '../server.js';
const upstream=http.createServer(async(request,response)=>{
 let raw='';for await(const chunk of request)raw+=chunk;
 const payload=JSON.parse(raw);
 if(payload.model!=='openrouter/free'||payload.provider.max_price.prompt!==0||payload.provider.max_price.completion!==0){response.writeHead(400);response.end('{}');return;}
 const content=payload.messages.at(-1).content;
 if(content.includes('MOCK_ERROR')){response.writeHead(429);response.end('{}');return;}
 const send=()=>{if(response.destroyed)return;response.setHeader('Content-Type','application/json');response.end(JSON.stringify({choices:[{message:{content:JSON.stringify({title:'Generated example',slides:[{layout:'title',title:'A useful idea',body:'One clear takeaway',notes:'Generated notes',duration:60},{layout:'bullets',title:'Next steps',body:'Review\nRehearse',notes:'Invite questions',duration:60}]})}}]}));};
 if(content.includes('MOCK_SLOW')){const timer=setTimeout(send,3000);response.on('close',()=>clearTimeout(timer));}else send();
});
await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
const address=upstream.address();
const app=createApp({database:':memory:',generationFetch:(url,options)=>{
 if(url!=='https://openrouter.ai/api/v1/chat/completions')throw new Error('Unexpected provider URL');
 return fetch(`http://127.0.0.1:${address.port}/`,options);
}});
app.listen(4173,'127.0.0.1');
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{app.close();upstream.close();});
