import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createDeck,createSlide} from '../core/deck.js';
import {GenerationService} from '../lib/generation.js';

const input={apiKey:'local-test-only',prompt:'Clarify the heading without changing the numbers'};
function imported(){
  const deck=createDeck('Forecast');
  const page=deck.slides[0];
  page.image='data:image/jpeg;base64,/9j/AA==';
  page.body='-24%';
  page.notes='Speaker introduction';
  page.lockedRegions=3;
  page.regions=['Forecast','-24%'].map((text,i)=>({
    text,original:i?text:'Earlier wording',role:i?'cell':'title',
    x:30,y:30+i*60,w:500,h:50,size:24,font:'Arial',color:'#123456',align:'left',bold:!i
  }));
  deck.slides.push({...createSlide('Locked figure'),image:page.image,regions:[],lockedRegions:1});
  return deck;
}

function mock(t,answer){
  const database=new DatabaseSync(':memory:');
  const api=new GenerationService({database,fetchImpl:async(_url,options)=>{
    const supplied=JSON.parse(options.body).messages[1].content;
    assert.doesNotMatch(supplied,/base64|Earlier wording/);
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(answer)}}]}));
  }});
  t.after(()=>{api.close();database.close();});
  return api;
}

test('direct AI revision of a fresh import preserves editable geometry and locked pages',async t=>{
  const deck=imported(),original=structuredClone(deck);
  const api=mock(t,{title:'New deck',slides:[{title:'Outlook',body:'-24%'},{title:'Invented replacement'}]});
  const result=await api.begin({...input,deck}).run();
  assert.equal(result.workflow.stage,'design');
  const [page,locked]=result.slides;
  assert.deepEqual(locked,original.slides[1]);
  const expected=structuredClone(original.slides[0]);
  expected.title='Outlook';expected.regions[0].text='Outlook';
  assert.deepEqual(page,expected);
  assert.deepEqual(deck,original);
});

test('unscoped AI revision cannot replace imported numbers or bypass the design size limit',async t=>{
  const deck=imported();
  const api=mock(t,{title:'Bad edit',slides:[{title:'Forecast',body:'24%'},{title:'Other'}]});
  await assert.rejects(api.begin({...input,deck}).run(),/numeric evidence/);
  assert.equal(deck.slides[0].regions[1].text,'-24%');
  const oversized={...deck,slides:Array.from({length:31},(_,i)=>({...deck.slides[0],id:'page-'+i}))};
  assert.throws(()=>api.begin({...input,deck:oversized}),/30 slides/);
  assert.equal(api.status().used,1);
});
