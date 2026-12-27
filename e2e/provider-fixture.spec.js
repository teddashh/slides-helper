import {test,expect} from '@playwright/test';
import {startFixture} from './server.mjs';
import {requireFixture} from './require-fixture.js';
import {generationEvents} from '../public/generation.js';

// Each provider gets its own real SQLite quota and HTTP upstream.
test.use({baseURL:async({playwright:_playwright},use)=>{
 const server=await startFixture(0,{compatible:true});
 try{await use('http://127.0.0.1:'+server.address().port);}
 finally{await new Promise(resolve=>server.close(resolve));}
}});
test.beforeEach(requireFixture);

const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a11cAAAAASUVORK5CYII=';
for(const provider of ['openai','gemini','xai','anthropic','openrouter','compatible']){
 test(provider+' checks credentials without generating, then runs draft, outline and visual review',async({request})=>{
  const apiKey='test-direct-'+provider;
  const settings=provider==='openrouter'?{provider,model:'openai/gpt-5.4-mini'}:provider==='compatible'?{provider,model:'studio/text'}:{provider};
  const check=key=>request.post('/api/generation/check',{data:{...settings,apiKey:key}});
  const bad=await check('test-invalid-'+provider);
  expect(bad.status()).toBe(401);
  expect(await bad.text()).not.toContain('test-invalid');
  const valid=await check(apiKey);
  expect(valid.ok()).toBe(true);
  const checked=await valid.json();
  expect(checked).toEqual({ok:true,provider,model:settings.model||expect.any(String)});
  expect((await(await request.get('/api/generation/status')).json()).used).toBe(0);
  const generate=async data=>{
   const result=await request.post('/api/generate',{data:{...settings,apiKey,prompt:'Keep the text concise.',...data}});
   expect(result.ok()).toBe(true);
   const text=await result.text();
   expect(text).not.toContain(apiKey);
   expect(text).not.toContain('event: error');
   for await(const {event,data} of generationEvents(new Response(text).body)){
    if(event==='complete')return data.deck;
   }
   throw new Error('Missing completion event');
  };
  const draft=await generate({});
  expect(draft.title).toBe('Generated example');
  const plan=await generate({stage:'outline',input:{brief:'Library planning. Compare current service. Agree the next action.',targetLength:3}});
  expect(plan.workflow.proposals).toHaveLength(3);
  expect(plan.workflow.engine).toBe('direct-ai');
  const deck=await generate({stage:'design',deck:plan});
  const review=await generate({stage:'review',deck,slideIndex:0,options:{referenceImage:pixel}});
  expect(review.workflow.reports.some(report=>report.slideId===deck.slides[0].id)).toBe(true);
  const calls=await(await request.get('/__fixture__/calls')).json();
  expect(calls.map(c=>c.kind)).toEqual(['draft','proposal','proposal','critique','critique','synthesis','design','review']);
  expect(calls.every(c=>c.provider===provider&&c.model===checked.model)).toBe(true);
  expect(calls.at(-1).images).toBe(1);
  expect(JSON.stringify(calls)).not.toContain(apiKey);
  expect((await(await request.get('/api/generation/status')).json()).used).toBe(4);
 });
}
