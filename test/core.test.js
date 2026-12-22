import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck, validateDeck, fromMarkdown} from '../core/deck.js';

test('one shape carries notes and timed drawing data through validation', () => {
  const deck = createDeck('A talk', 'editorial');
  deck.slides[0].notes = 'Speaker notes';
  deck.slides[0].drawings = [{color:'#eab308',width:4,points:[{x:0.1,y:0.2,t:0},{x:0.2,y:0.3,t:400}]}];
  assert.deepEqual(validateDeck(deck), deck);
  assert.notEqual(createDeck().id, deck.id);
});
test('Markdown creates slides and private notes without executing markup', () => {
  const deck = fromMarkdown('# A talk\nFirst point\n???\nSpeaker note\n---\n## Next\n<script>alert(1)</script>');
  assert.equal(deck.slides.length,2);
  assert.equal(deck.slides[0].notes,'Speaker note');
  assert.equal(deck.slides[1].body,'<script>alert(1)</script>');
});
test('reject malformed, oversized and duplicate state before saving', () => {
  const deck = createDeck();
  assert.throws(()=>validateDeck({...deck,schemaVersion:9}));
  assert.throws(()=>validateDeck({...deck,id:'../bad'}));
  assert.throws(()=>validateDeck({...deck,slides:[deck.slides[0],deck.slides[0]]}));
  assert.throws(()=>validateDeck({...deck,slides:[]}));
  assert.throws(()=>validateDeck({...deck,title:'x'.repeat(301)}));
  deck.slides[0].drawings=[{color:'#fff',width:4,points:[{x:Infinity,y:0,t:0}]}];
  assert.throws(()=>validateDeck(deck));
});

test('visual slide images survive validation while executable URLs are rejected',()=>{
  const deck=createDeck();deck.slides[0].image='data:image/jpeg;base64,/9j/AA==';
  assert.equal(validateDeck(deck).slides[0].image,deck.slides[0].image);
  deck.slides[0].image='https://external.example/secret';assert.throws(()=>validateDeck(deck),/image/);
});
