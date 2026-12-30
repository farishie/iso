const test=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
globalThis.crypto??=webcrypto;
globalThis.confirm=()=>true;
const S=require('../share-files.js');
const Stream=require('../backup-stream.js');
const {makePayload,validate}=require('../cloud-sync.js');
class F {
  constructor(){this.blob=new Blob([]);this.writes=0;}
  async getFile(){return this.blob;}
  async createWritable(){let parts=[];return new WritableStream({write:c=>parts.push(c),close:()=>{this.blob=new Blob(parts);this.writes++;}});}
}
class D {
  constructor(name='TOMS ISO Attachments'){this.name=name;this.files=new Map();this.dirs=new Map();this.state='granted';}
  async queryPermission(){return this.state;}
  async *values(){yield* this.files.values();yield* this.dirs.values();}
  async getFileHandle(name,{create=false}={}){if(!this.files.has(name)){if(!create)throw new DOMException('missing','NotFoundError');this.files.set(name,new F());}return this.files.get(name);}
  async getDirectoryHandle(name,{create=false}={}){if(!this.dirs.has(name)){if(!create)throw new DOMException('missing','NotFoundError');this.dirs.set(name,new D(name));}return this.dirs.get(name);}
}
test('shared folder writes, verifies, deduplicates, rejects corruption and wrong folder',async()=>{
  const root=new D();
  await assert.rejects(S.connect([],async()=>new D('N:')));
  const nonempty=new D();await nonempty.getFileHandle('existing.pdf',{create:true});
  await assert.rejects(S.connect([],async()=>nonempty));
  assert(await S.connect([],async()=>root));
  const file=new File([new Uint8Array(4*1024*1024+3).fill(23)],'รายการ.pdf');
  const fields=await S.fields(file),ref=fields.serverAttachment;
  assert.equal(fields.attachment,null);
  assert(S.valid(ref));assert(S.has(fields));assert.equal(S.size(fields),file.size);
  assert.deepEqual(await S.put(file,file.name),ref);
  const [dir,prefix,name]=ref.path.split('/');
  const fh=root.dirs.get(dir).dirs.get(prefix).files.get(name);
  assert.equal(fh.writes,1);assert.equal(await S.hash(await S.resolve(fields)),ref.hash);
  assert(!S.valid({...ref,path:'../secret.pdf'}));
  assert(!S.valid({...ref,path:ref.path+'/x'}));
  S.disconnect();
  await assert.rejects(S.resolve(fields),/เชื่อมโฟลเดอร์/);
  await assert.rejects(S.connect([ref.folderId],async()=>new D()),/โฟลเดอร์ไม่ตรง/);
  assert(await S.connect([ref.folderId],async()=>root));
  root.state='denied';await assert.rejects(S.resolve(fields),/สิทธิ์/);root.state='granted';
  fh.blob=new Blob([new Uint8Array(file.size).fill(13)]);
  await assert.rejects(S.resolve(fields),/เปลี่ยนแปลง/);
  await assert.rejects(S.put(file,file.name),/ไม่เขียนทับ/);
  assert.equal(fh.writes,1);
});
test('stream original backup, preserve revision links and metadata without binaries',async()=>{
  S.disconnect();const root=new D();await S.connect([],async()=>root);
  const old={revision:'00',fileName:'old.pdf',archivedAt:'2025-01-01',attachment:Buffer.from('old').toString('base64')};
  const doc={id:'a',code:'SP-01',title:'original',revision:'01',fileName:'current.pdf',attachment:Buffer.from('current').toString('base64'),revisionHistory:[old]};
  const backup=new Blob([JSON.stringify({documents:[doc],trash:[]})]);
  const scanned=[];
  await Stream.walk(backup,{documents:d=>scanned.push(Stream.attachmentSize(d.attachment),Stream.attachmentSize(d.revisionHistory[0].attachment))},{attachmentMode:'summary'});
  assert.deepEqual(scanned,[7,3]);
  let stored;
  await Stream.walk(backup,{documents:async d=>{stored=await S.externalize(d);}},{attachmentMode:'blob'});
  assert.equal(stored.attachment,null);assert.equal(stored.revisionHistory[0].attachment,null);
  assert.equal(await (await S.resolve(stored)).text(),'current');
  assert.equal(await (await S.resolve(stored.revisionHistory[0])).text(),'old');
  assert.equal(S.target(stored,doc,doc,true).index,-1);
  assert.equal(S.target(stored,doc,old,false).index,0);
  assert.equal(S.target(stored,doc,{...old,fileName:'other.pdf'},false),null);
  assert.equal(S.target({...stored,revisionHistory:[old,old]},doc,old,false),null);
  const payload=validate(makePayload([stored],[]));
  assert.deepEqual(payload.documents[0].serverAttachment,stored.serverAttachment);
  assert.deepEqual(payload.documents[0].revisionHistory[0].serverAttachment,stored.revisionHistory[0].serverAttachment);
  assert.equal(payload.documents[0].attachment,null);
  assert.equal(payload.documents[0].revisionHistory[0].attachment,null);
});
