const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../share-ui.js'),'utf8');
function harness(){
  let nav,box,walks=[],writes=0,events=0;
  const file=new Blob(['backup']);
  const nodes=new Map();
  const get=s=>{
    if(!nodes.has(s))nodes.set(s,{hidden:true,disabled:false,textContent:'',value:0,files:[file],focus(){this.focused=true;}});
    return nodes.get(s);
  };
  const context={
    TomsShareFiles:{valid:()=>true,connected:()=>true,asBlob:x=>x,target:()=>null,put:async()=>{writes++;return {hash:'h'};}},
    TomsBackupStream:{
      attachmentSize:v=>v?.size??null,
      walk:async(f,vis,opts)=>{
        assert.equal(f,file);walks.push(opts.attachmentMode);
        opts.onProgress(1,1);
        await vis.documents({id:'1',code:'DOC',fileName:'doc.pdf',attachment:new Blob(['hello'])});
      }
    },
    docs:[],allDocs:async()=>[],readTrash:async()=>[],backupRecord:()=>{},backupSize:n=>n+' B',backupImportBusy:false,
    renderBackup(){},render(){},window:{restoring:false,dispatchEvent(){events++;}},Event,
    confirm(){throw Error('native confirm must not be called');},alert(){throw Error('unexpected alert');},
    document:{
      createElement(tag){if(tag==='dialog'){box={style:{},querySelector:get,showModal(){},remove(){}};return box;}return {};},
      querySelector(s){if(s==='#share-dialog')return box;return {before(b){nav=b;}};},
      body:{append(){}}
    }
  };
  vm.runInNewContext(source,context);
  nav.onclick();
  return {get,context,walks,writes:()=>writes,events:()=>events};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('scan 100% reveals inline confirmation, no write until user approves; second pass uses same file',async()=>{
  const h=harness();await settle();
  const operation=h.get('[data-restore-files]').onclick();
  await settle();
  assert.deepEqual(h.walks,['summary']);
  assert.equal(h.writes(),0);assert.equal(h.get('[data-confirm-restore]').hidden,false);
  assert.match(h.get('[data-status]').textContent,/รอการยืนยัน/);
  assert.equal(h.get('[data-backup]').disabled,true);
  h.get('[data-confirm-restore]').onclick();
  await operation;
  assert.deepEqual(h.walks,['summary','blob']);
  assert.equal(h.writes(),1);
  assert.equal(h.get('[data-confirm-restore]').hidden,true);
  assert.match(h.get('[data-status]').textContent,/กู้ไฟล์เสร็จแล้ว/);
  assert.equal(h.context.window.restoring,false);
  assert.equal(h.get('[data-report]').hidden,false);
});
test('cancel after scan exits without writing, changing registry or dispatching sync',async()=>{
  const h=harness();await settle();
  const operation=h.get('[data-restore-files]').onclick();
  await settle();
  h.get('[data-cancel]').onclick();
  await operation;
  assert.deepEqual(h.walks,['summary']);assert.equal(h.writes(),0);assert.equal(h.events(),0);
  assert.match(h.get('[data-status]').textContent,/ยกเลิกก่อนกู้ไฟล์/);
  assert.equal(h.context.window.restoring,false);
  assert.equal(h.get('[data-backup]').disabled,false);
});
