'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../catalog.js');
const d={code:'TOMS-SP-MS-01',title:'เอกสารสื่อสาร',language:'ไทย',departments:['MS','QI'],type:'SP',revision:'02',status:'Active',effectiveDate:'2026-07-01',updatedAt:'date'};
const first='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';
test('search combines normalized code, department, language, type and revision',()=>{
 const keywords=H.index(d);
 assert(H.match(keywords,H.words('SPMS–01 QI ไทย Support Rev02')));
 assert(!H.match(keywords,H.words('SP-Ms-01 EN')));
 assert(H.compare('F-9','F-10')<0);
 assert.equal(H.dateText('2026-07-01'),'1 July 2026');
 assert.equal(H.dateText('2026-02-29'),'');
});
test('stars and pages are isolated by account and publication and do not persist names',()=>{
 const items=new Map(),storage={setItem:(k,v)=>items.set(k,v),getItem:k=>items.get(k),removeItem:k=>items.delete(k)};
 const a=H.shelf('a',storage);a.toggle(first);a.visit(first,3);a.visit(second,5);a.visit(first,2);
 assert.deepEqual(a.order(),[first,second]);
 assert.equal(H.shelf('b',storage).page(first),0);
 assert.equal(H.shelf('b',storage).has(first),false);
 const same=H.shelf('a',storage);assert.equal(same.page(first),2);assert(same.has(first));
 same.reconcile(new Set([second]));assert(!same.has(first));assert.deepEqual(same.order(),[second]);
 same.clearHistory();assert.equal(items.size,0);
});
test('memory fallback and invalid data never block reading',()=>{
 const shelf=H.shelf('a',undefined);
 shelf.toggle('bad');shelf.visit(first,-1);shelf.visit(second,2);
 assert.equal(shelf.saved,false);assert(!shelf.has('bad'));assert.equal(shelf.page(first),0);
 assert.equal(shelf.page(second),2);
 for(let n=0;n<60;n++)shelf.visit(String(n).padStart(36,'0'),n+1);
 assert.equal(shelf.order().length,50);
});
test('local preview state distinguishes no file, unchecked file, pending PDF, Office, and saved image',()=>{
 const row={attached:true,key:'image',keys:new Set(),supported:true};
 assert.equal(H.localState({...row,attached:false}),'missing');
 assert.equal(H.localState({...row,key:null}),'unchecked');
 assert.equal(H.localState({...row,keys:null}),'unchecked');
 assert.equal(H.localState({...row,invalid:true}),'error');
 assert.equal(H.localState(row),'pending');
 assert.equal(H.localState({...row,supported:false}),'companion');
 row.keys.add('image');assert.equal(H.localState(row),'ready');
});
test('unverified cloud state is distinct from unpublished or stale records',()=>{
 const live={info:{...d},source_stamp:d.updatedAt,source_hash:'x'},key='cache/x';
 assert.equal(H.publication(d,key,null,false),'unknown');
 assert.equal(H.publication(d,key,null,true),'unpublished');
 assert.equal(H.publication(d,key,live,true),'published');
 assert.equal(H.publication(d,null,live,true),'unverified');
 for(const ch of [{status:'Draft'},{updatedAt:'new'},{revision:'03'},{language:'EN'},{departments:['MS']},{title:'changed'}])
   assert.equal(H.publication({...d,...ch},key,live,true),'stale');
 assert.equal(H.publication(d,'cache/y',live,true),'stale');
});
