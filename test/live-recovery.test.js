import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck} from '../core/deck.js';
import {createApp} from '../server.js';

function send(url,method,data){
  return fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
}

test('malformed URL and null request bodies are client errors without affecting stored revisions',async t=>{
  const app=createApp({database:':memory:'});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const origin='http://127.0.0.1:'+app.address().port;
  const deck=await (await send(origin+'/api/decks','POST',createDeck('Kept'))).json();
  const key='/api/decks/'+deck.id;
  for(const path of ['/%ZZ','/%00.html','/%ff']){
    const result=await fetch(origin+path);
    assert.equal(result.status,400,path);
    assert.equal(typeof (await result.json()).error,'string');
  }
  for(const [method,path] of [['POST','/api/decks'],['PUT',key],['POST',key+'/restore'],['POST','/api/notebooks/connections']]){
    const response=await send(origin+path,method,null);
    assert.equal(response.status,400,path);
    assert.equal(typeof (await response.json()).error,'string');
  }
  assert.deepEqual(await (await fetch(origin+key)).json(),deck);
});
