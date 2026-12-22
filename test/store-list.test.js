import test from 'node:test';
import assert from 'node:assert/strict';
import {DeckStore} from '../lib/store.js';
import {createDeck,createSlide} from '../core/deck.js';
test('library summaries match saved state after edits without exposing speaker notes',()=>{
 const store=new DeckStore(':memory:');
 try{
  let deck=store.create(createDeck('A title','ink'));
  deck.slides.push({...createSlide('Next'),notes:'Private notes'});deck.title='Revised';deck=store.update(deck.id,deck);
  const [summary]=store.list();
  assert.deepEqual(Object.keys(summary).sort(),['id','revision','slideCount','theme','title','updatedAt'].sort());
  assert.equal(summary.title,deck.title);assert.equal(summary.theme,'ink');assert.equal(summary.slideCount,2);assert.equal(summary.revision,2);
  assert.ok(!JSON.stringify(summary).includes('Private notes'));
 }finally{store.close();}
});
