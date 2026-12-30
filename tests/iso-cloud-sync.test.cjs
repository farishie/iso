const test=require('node:test');
const assert=require('node:assert/strict');
const {makePayload,validate,canon,nonempty}=require('../cloud-sync.js');
const makeDoc=(id)=>({id,code:'TOMS-SP-MS-'+id,title:'ชื่อเอกสาร '+id,type:'SP',revision:'01',attachment:new Blob(['binary']),fileName:'file.pdf',
    approval:{revision:'01',file:'file.pdf|6',steps:[{name:'QMR',date:'2026-12-30'}]},
    revisionHistory:[{revision:'00',fileName:'old.pdf',attachment:new Uint8Array([1,2,3]).buffer}],ack:[{name:'QMR',revision:'01'}]});
test('1028 documents, revision/approval metadata and trash persist without attachments',()=>{
  const source=Array.from({length:1028},(_,i)=>makeDoc(String(i)));
  const trash=[{key:'trash:old',doc:makeDoc('old'),deletedAt:'2026-12-30'}];
  const p=validate(makePayload(source,trash));
  assert.equal(p.documents.length,1028);assert.equal(p.trash.length,1);
  for(const d of [...p.documents,p.trash[0].doc]){
    assert.equal(d.attachment,null);assert.equal(d.revisionHistory[0].attachment,null);
    assert.equal(d.fileName,'file.pdf');assert.equal(d.revisionHistory[0].fileName,'old.pdf');
    assert.equal(d.approval.steps.length,1);assert.equal(d.ack.length,1);
  }
  assert(source[0].attachment instanceof Blob);
  assert(source[0].revisionHistory[0].attachment instanceof ArrayBuffer);
  assert(!JSON.stringify(p).includes('binary'));
});
test('canonical JSON handles reordering of JSON object keys by Postgres JSONB',()=>{
  const d=makeDoc('a'),p=makePayload([d],[]);
  const scrambled=JSON.parse(JSON.stringify(p,(_,v)=>v&&!Array.isArray(v)&&typeof v==='object'?Object.fromEntries(Object.keys(v).reverse().map(k=>[k,v[k]])):v));
  assert.equal(JSON.stringify(canon(p)),JSON.stringify(canon(scrambled)));
  assert.deepEqual(makePayload([makeDoc('2'),makeDoc('1')],[]),makePayload([makeDoc('1'),makeDoc('2')],[]));
});
test('invalid IDs, unknown format, attachments, duplicates and malformed trash are rejected',()=>{
  const valid=makePayload([makeDoc('a')],[]);
  assert.throws(()=>validate({...valid,schemaVersion:2}));
  assert.throws(()=>validate({...valid,documents:[valid.documents[0],valid.documents[0]]}));
  assert.throws(()=>validate({...valid,documents:[{...valid.documents[0],attachment:'abc='}]}));
  assert.throws(()=>validate({...valid,documents:[{...valid.documents[0],title:''}]}));
  assert.throws(()=>validate({...valid,trash:[{key:'wrong',doc:valid.documents[0]}]}));
  assert(!nonempty(makePayload([],[])));
  assert(nonempty(valid));
});

// Integration harness with simulated Auth, Data API, IDB and dialog controls.
// No real account is contacted; tests cover the browser-side state transitions.
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const sourceCode=fs.readFileSync(require.resolve('../cloud-sync.js'),'utf8');
function harness({initial=[],cloud=null}={}){
  const records=structuredClone(initial),trash=[];
  const called=[],events=new Map(),controls=new Map();
  let dialog,server=cloud?structuredClone(cloud):null;
  const fake=()=>({dataset:{},classList:{toggle(){}},style:{},value:'',withActions:[],
    setAttribute(){},before(){},replaceWith(){},showModal(){this.open=true;},close(){this.open=false;},
    querySelector(s){if(!controls.has(s))controls.set(s,fake());return controls.get(s);},
    querySelectorAll(){return ['push','restore','download','check','signout'].map(x=>({...fake(),dataset:{cloud:x}}));},
    addEventListener(_,fn){this.clickListener=fn;}});
  const db={transaction(_names,mode){
    let aborted=false,tx={error:null,abort(){aborted=true;tx.onabort?.();}};
    const store=name=>({
      getAll(){return {result:structuredClone(name==='documents'?records:trash)};},
      count(){const r={readyState:'pending'};queueMicrotask(()=>{r.readyState='done';r.result=records.length;r.onsuccess?.();});return r;},
      getAllKeys(){const r={readyState:'pending'};queueMicrotask(()=>{r.readyState='done';r.result=trash.map(t=>t.key);r.onsuccess?.();});return r;},
      add(d){(name==='documents'?records:trash).push(structuredClone(d));}
    });
    tx.objectStore=store;
    setImmediate(()=>{if(!aborted)tx.oncomplete?.();});
    return tx;
  }};
  const userId='11111111-1111-1111-1111-111111111111';
  const ctx={document:{createElement(tag){const e=fake();if(tag==='dialog')dialog=e;return e;},querySelector(){return fake();},body:{append(){}}},
    window:{IsoConfig:{base:'https://mock.invalid',key:'test-only'},addEventListener(n,fn){events.set(n,fn);}},db,docs:records,render(){},allDocs:async()=>records,
    backupImportBusy:false,Blob,ArrayBuffer,Uint8Array,TextEncoder,AbortController,crypto:webcrypto,Date,console,
    confirm:()=>true,download(){},clearTimeout,setTimeout:(fn,ms)=>setTimeout(fn,ms===1800?5:ms),
    fetch:async(url,opts)=>{
      const path=new URL(url).pathname,body=opts.body?JSON.parse(opts.body):undefined;called.push({path,body,headers:opts.headers});
      const reply=(value,status=200)=>({ok:status<400,status,text:async()=>JSON.stringify(value)});
      if(path.endsWith('/token'))return reply({access_token:'fake-jwt',refresh_token:'fake-refresh',expires_in:3600,user:{id:userId,email:'qmr@example.test'}});
      if(path.endsWith('/toms_iso_cloud_members_v1'))return reply([{user_id:userId}]);
      if(path.endsWith('/toms_iso_cloud_snapshots_v1'))return reply(server?[server]:[]);
      if(path.endsWith('/toms_iso_cloud_save_v1')){
        if(body.p_expected_version!==(server?.version||0))return reply({message:'ISO_SYNC_CONFLICT'},409);
        server={version:body.p_expected_version+1,payload:body.p_payload,updated_at:new Date().toISOString()};
        return reply({version:server.version,updated_at:server.updated_at});
      }
      throw Error('Unexpected call: '+path);
    }
  };
  ctx.URL=URL;vm.createContext(ctx);vm.runInContext(sourceCode,ctx);
  const status=()=>controls.get('.iso-cloud-status').textContent;
  const wait=async pred=>{for(let i=0;i<200;i++){if(pred())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timed out: '+status());};
  return {records,called,get server(){return server;},set server(v){server=v;},status,
    async login(){controls.get('#iso-cloud-email')||controls.set('#iso-cloud-email',fake());controls.get('#iso-cloud-email').value='qmr@example.test';controls.get('#iso-cloud-password')||controls.set('#iso-cloud-password',fake());controls.get('#iso-cloud-password').value='test-only';await controls.get('.iso-cloud-login').onsubmit({preventDefault(){}});},
    action(name){dialog.clickListener({target:{closest(){return {dataset:{cloud:name}};}}});},changed(){events.get('iso-data-changed')();},wait};
}
test('manual initial cloud sync, automatic change and stale-version conflict protection',async()=>{
  const h=harness({initial:[makeDoc('1'),makeDoc('2')]});
  await h.login();assert.match(h.status(),/ยังไม่มีทะเบียน/);
  h.action('push');await h.wait(()=>h.server?.version===1&&/ซิงก์สำเร็จ/.test(h.status()));
  assert.equal(h.server.payload.documents.length,2);
  assert.equal(h.server.payload.documents[0].attachment,null);
  const req=h.called.find(x=>x.path.endsWith('/toms_iso_cloud_save_v1'));
  assert.equal(req.headers.Authorization,'Bearer fake-jwt');
  assert.equal(req.body.p_expected_version,0);
  h.records[0].title='แก้ไขชื่อ';h.changed();
  await h.wait(()=>h.server?.version===2&&/ซิงก์สำเร็จ/.test(h.status()));
  assert(h.server.payload.documents.some(d=>d.title==='แก้ไขชื่อ'));
  h.server={...h.server,version:3};h.records.push(makeDoc('3'));h.changed();
  await h.wait(()=>/รุ่นใหม่กว่า/.test(h.status()));
  assert.equal(h.server.version,3);assert.equal(h.server.payload.documents.length,2);
});
test('empty local does not overwrite cloud; explicit restore and counts are verified',async()=>{
  const cloud={version:2,payload:makePayload([makeDoc('1'),makeDoc('2')],[]),updated_at:new Date().toISOString()};
  const h=harness({cloud});
  await h.login();assert.match(h.status(),/พบทะเบียน Cloud/);
  h.action('push');await h.wait(()=>/ทะเบียนและถังขยะว่าง/.test(h.status()));
  assert.equal(h.server.version,2);assert.equal(h.records.length,0);
  // Refresh state and explicitly restore to the empty local database.
  h.action('check');await h.wait(()=>/พบทะเบียน Cloud/.test(h.status()));
  h.action('restore');await h.wait(()=>/กู้ทะเบียน Cloud สำเร็จ/.test(h.status()));
  assert.equal(h.records.length,2);assert.equal(h.records[0].attachment,null);
  assert.equal(h.server.version,2);
});
