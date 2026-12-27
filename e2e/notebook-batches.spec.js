import {test,expect} from '@playwright/test';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../server.js';

const adapter=`import json,sys,time
r=json.load(sys.stdin)
c=r['command']
if c=='capabilities': out={'available':True}
elif c=='connect': out={'ok':True}
elif c=='notebooks': out={'notebooks':[{'id':'l1','title':'Library'}]}
elif c=='docs': out={'summary':'Project summary','sources':[{'id':'s','title':'Price list'}],'notes':[{'id':'n','title':'Meeting'}],'reports':[{'id':'r','title':'Procurement'}],'infographics':[{'id':'i','title':'Draft','ready':False}]}
elif c=='ingest':
 docs=r['docs']
 if not docs: out={'error':'UPSTREAM'}
 elif any(d['id']=='n' for d in docs): out={'error':'UPSTREAM'}
 else:
  if any(d['id']=='r' for d in docs): time.sleep(0.3)
  out={'sources':[{'title':d['title'],'text':'Content '+d['id']} for d in docs]}
else: out={'error':'UPSTREAM'}
print(json.dumps(out))`;
let dir,server;
test.beforeEach(async({page})=>{
 dir=await mkdtemp(path.join(os.tmpdir(),'slides-batch-'));
 const adapterPath=path.join(dir,'adapter.py'); await writeFile(adapterPath,adapter);
 server=createApp({database:':memory:',notebookOptions:{adapterPath}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const storageState={cookies:[{name:'SID',value:'fixture',domain:'.google.com',path:'/',expires:-1,httpOnly:true,secure:true}],origins:[]};
 const result=await fetch(origin+'/api/notebooks/connections',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({label:'Library',storageState})});
 expect(result.status).toBe(201);
 await page.goto(origin);await page.click('#workflow-start');await page.click('#notebooks-panel summary');
 await page.selectOption('#notebook-account',{label:'Library'});await page.selectOption('#notebook-picker','l1');
 await expect(page.locator('#notebook-documents')).toBeVisible();
});
test.afterEach(async()=>{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});});

test('explicit summary only never forwards an empty selection that would ingest the whole notebook',async({page})=>{
 const ingests=[];page.on('request',r=>{if(r.url().endsWith('/ingest'))ingests.push(r.url());});
 await page.click('#notebook-clear');
 await expect(page.locator('#notebook-ingest')).toBeDisabled();
 await page.check('#notebook-include-summary');await page.click('#notebook-ingest');
 await expect(page.locator('#source-list strong')).toHaveCount(1);
 await expect(page.locator('#source-list textarea')).toHaveValue('Project summary');
 expect(ingests).toEqual([]);
});

test('select project skips unfinished items and recovers each healthy document from a failed batch',async({page})=>{
 await page.click('#notebook-all');await page.uncheck('#notebook-include-summary');
 await expect(page.locator('#notebook-documents input:checked')).toHaveCount(3);
 await page.click('#notebook-ingest');await page.click('#notebook-recover');
 await expect(page.locator('#source-list strong')).toHaveText(['Price list','Procurement']);
 await expect(page.locator('#notebook-documents input:checked')).toHaveCount(1);
 await expect(page.locator('[data-notebook-id=n]')).toBeChecked();
 await expect(page.locator('#notebook-errors')).toContainText('Meeting');
 await page.click('#outline-create');await expect(page.locator('#outline-approve')).toBeVisible();
});

test('starting the outline cannot silently lose an in-flight notebook selection',async({page})=>{
 await page.fill('#brief-text','Pending evidence');
 await page.click('#notebook-clear');
 await page.check('[data-notebook-id=r]');
 await page.click('#notebook-ingest');
 await expect(page.locator('#notebook-cancel')).toBeVisible();
 await page.click('#outline-create');
 await expect(page.locator('#source-list strong')).toHaveText(['Procurement'],{timeout:3000});
 await page.click('#outline-create');await expect(page.locator('#outline-approve')).toBeVisible();
});
