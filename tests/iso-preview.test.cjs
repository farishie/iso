'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=name=>fs.readFileSync(require.resolve('../'+name),'utf8');
const ui=source('index.html'),viewer=source('viewer.html');
test('both entry points reference local assets and viewer omits controller and original-file code',()=>{
 for(const html of [ui,viewer])for(const m of html.matchAll(/(?:href|src)="([^"?]+)/g))assert.doesNotThrow(()=>require.resolve('../'+m[1]));
 assert.doesNotMatch(viewer,/cloud-sync|preview-source|share-files|app\.js|pdf\.min|\bdownload\b/);
 assert.doesNotMatch(ui,/approval\.js/);
 for(const name of ['app.js','enhance.js','share-ui.js','reader.js','viewer.js','publish.js']){
   assert.doesNotMatch(source(name),/data-download-rev|<iframe|#toolbar=|data-approve|href="blob:/);
 }
});
function harness(){
 const calls=[];
 const ctx={IsoConfig:{base:'https://unit.test',key:'publishable'},window:{},Blob,AbortController,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout,fetch:async (url,options)=>{
   calls.push({url,options});
   const payload=typeof options.body==='string'?JSON.parse(options.body):null;
   return {ok:true,text:async()=>JSON.stringify([payload]),blob:async()=>new Blob(['view'],{type:'image/jpeg'})};
 }};
 vm.runInNewContext(source('page-api.js'),ctx);
 return {calls,api:ctx.window.IsoPages};
}
const owner='11111111-1111-4111-8111-111111111111',token=async()=>'reader';
test('publishes stamped JPEGs before a catalog entry and excludes private registry fields',async()=>{
 const {api,calls}=harness(),jpg=new Blob(['marked'],{type:'image/jpeg'});
 const d={id:'ab',code:'X01',attachment:new Blob(['secret']),fileName:'private.pdf',note:'original',revisionHistory:[{attachment:'secret'}]};
 await api.publish(owner,d,'r11/pdf/'+'1'.repeat(64),{pages:[jpg,jpg]},token,()=>{});
 assert.equal(calls.length,3);
 for(let i=0;i<2;i++){
   assert.equal(calls[i].options.body,jpg);assert.match(calls[i].url,/\.jpg$/);assert.equal(calls[i].options.headers.Authorization,'Bearer reader');
 }
 assert.match(calls.at(-1).url,/publications_v1/);
 assert.doesNotMatch(calls.at(-1).options.body,/attachment|fileName|secret|private|original|revisionHistory/);
});
test('rejects original formats and does not commit a partial batch',async()=>{
 const {api,calls}=harness(),jpg=new Blob(['marked'],{type:'image/jpeg'}),original=new Blob(['secret'],{type:'application/pdf'});
 await assert.rejects(api.publish(owner,{id:1},'hash',{pages:[jpg,original]},token,()=>{}),/JPEG/);
 assert.equal(calls.length,1);assert.equal(calls[0].options.body,jpg);
});
test('reader uses only authenticated Storage requests and validates page bounds',async()=>{
 const {api,calls}=harness();
 const row={owner_id:owner,batch:owner,page_count:2};
 const p=api.provider(row,token);
 await assert.rejects(p.get(3));await assert.rejects(p.get(0));await assert.rejects(p.get('1'));
 assert.equal(calls.length,0);await p.get(2);
 assert.equal(calls[0].options.cache,'no-store');assert.match(calls[0].url,/object\/authenticated\/toms-iso-views-v1\/.+\/2\.jpg$/);
});

test('Wrangler preview and production build from the same private-data-free dist directory',()=>{
 const config=JSON.parse(source('wrangler.jsonc'));
 assert.equal(config.name,'iso');
 assert.deepEqual(config.previews,{});
 assert.equal(config.assets.directory,'./dist');
 assert.equal(config.build.command,'npm run build');
 assert.equal(JSON.parse(source('package.json')).scripts.build,'node build-site.cjs');
});
