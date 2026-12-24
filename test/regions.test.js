import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck,validateDeck,editRegion} from '../core/deck.js';
import {adoptWorkflow,saveSlideVersion,restoreSlideVersion} from '../core/workflow.js';

function imported(){
  const deck=createDeck('Budget');
  const slide=deck.slides[0];
  slide.image='data:image/jpeg;base64,/9j/';
  slide.lockedRegions=2;
  slide.regions=['Budget','Sales','430'].map((text,i)=>({
    role:i===0?'title':i===1?'text':'cell',text,original:text,
    x:24,y:24+i*60,w:264,h:52,size:22,font:'Noto Sans CJK TC',color:'#112233',bold:i===0,align:'left'
  }));
  slide.body='Sales\n430';
  return deck;
}

test('targeted edits preserve the original value and synchronize plain text in the deck and history',()=>{
  const deck=imported(),original=deck.slides[0],snapshot=structuredClone(original);
  const edited=editRegion(original,2,'510');
  assert.equal(edited.body,'Sales\n510');
  assert.equal(edited.regions[2].original,'430');
  assert.deepEqual(original,snapshot);
  assert.equal(edited.lockedRegions,2);
  const heading=editRegion(edited,0,'Targets');
  assert.equal(heading.title,'Targets');
  assert.equal(heading.body,edited.body);
  assert.deepEqual(editRegion(edited,2,'430'),original);
  const saved=saveSlideVersion(adoptWorkflow(deck),0,'Original');
  const version=saved.workflow.versions[original.id].at(-1);
  assert.deepEqual(version.slide.regions,original.regions);
  saved.slides[0]=heading;
  assert.equal(restoreSlideVersion(saved,0,version.id).slides[0].regions[2].text,'430');
});

test('malformed region geometry, invalid styles and disconnected backgrounds never persist',()=>{
  for(const change of [{x:Infinity},{x:1280},{y:-1},{h:800},{size:0},{color:'none'},{align:'unknown'},{font:'javascript:'},{role:'video'},{text:'\x01'},{bold:'0'}]){
    const deck=imported();
    Object.assign(deck.slides[0].regions[0],change);
    assert.throws(()=>validateDeck(deck),/region/i);
  }
  const deck=imported(),slide=deck.slides[0];
  assert.throws(()=>editRegion(slide,1.5,'4'));
  assert.throws(()=>editRegion(slide,3,'4'));
  assert.throws(()=>editRegion(slide,2,'4'.repeat(2001)));
  delete slide.image;
  assert.throws(()=>validateDeck(deck),/region/i);
});
