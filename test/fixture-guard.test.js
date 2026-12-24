import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server.js';
import {requireFixture} from '../e2e/require-fixture.js';

test('AI browser suites refuse an ordinary app server before submitting synthetic decks',async t=>{
 const app=createApp({database:':memory:'});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>app.close(resolve)));
 const request={get:async url=>{
  const res=await fetch(url,{redirect:'manual'});
  return {status:()=>res.status,text:()=>res.text()};
 }};
 await assert.rejects(requireFixture({request,baseURL:'http://127.0.0.1:'+app.address().port}),/local provider/);
 await assert.rejects(requireFixture({request,baseURL:'https://example.invalid/'}),/loopback origin/);
});
