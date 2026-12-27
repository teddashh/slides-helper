import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createApp} from '../server.js';

for(const embedded of [false,true]){
  test('PowerPoint worker libraries are same-origin and allowlisted, embedded='+embedded,async t=>{
    const app=createApp({database:':memory:',embedded,externalServices:false});
    await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
    t.after(()=>app.close());
    const root='http://127.0.0.1:'+app.address().port+'/powerpoint/';
    for(const name of ['jszip.min.js','pptxgen.min.js','fxparser.min.js']){
      const response=await fetch(root+name);
      assert.equal(response.status,200);
      assert.match(response.headers.get('content-type'),/^application\/javascript/);
      assert.ok((await response.arrayBuffer()).byteLength>1000);
    }
    for(const name of ['index.js','package.json','dist/jszip.min.js','pptxgen.min.js.map','jszip/LICENSE.markdown']){
      assert.equal((await fetch(root+name)).status,404);
    }
  });
}
