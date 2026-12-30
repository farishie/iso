// QMR only. IndexedDB stores stamped rasters in a separate cache. Nothing in
// this file uploads an original or changes the registry, history or trash.
(()=>{
'use strict';
const S=TomsShareFiles;
const ext=d=>String(d.fileName||'').split('.').pop().toLowerCase();
const supported=d=>/^(pdf|jpe?g|png|webp|gif|bmp|txt|csv)$/.test(ext(d));
const fail=(s,extra={})=>Object.assign(Error(s),extra);
const missing='ยังไม่มีภาพสำหรับฉบับนี้ ให้ QMR เตรียมตัวอย่างจาก N: หนึ่งครั้ง หรือเลือกไฟล์ที่ตรงกับทะเบียน';
let storage;
function cache(){
  if(!storage)storage=new Promise((res,rej)=>{
    const req=indexedDB.open('toms_iso_previews_v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('images');
    req.onsuccess=()=>res(req.result);
    req.onerror=()=>rej(req.error);
  }).catch(e=>{storage=null;throw e;});
  return storage;
}
async function store(operation,write=false){
  const db=await cache();
  return new Promise((res,rej)=>{
    const tx=write?db.transaction('images','readwrite',{durability:'strict'}):db.transaction('images','readonly'),req=operation(tx.objectStore('images'));
    tx.oncomplete=()=>res(req.result);
    tx.onerror=tx.onabort=()=>rej(tx.error||Error('ไม่สามารถใช้พื้นที่เก็บภาพตัวอย่าง'));
  });
}
const changed=()=>window.dispatchEvent(new Event('iso-preview-ready'));
const read=k=>store(s=>s.get(k)),clear=()=>store(s=>s.clear(),true).then(changed);
const keys=()=>store(s=>s.getAllKeys());
// Bind a human-chosen PDF to a specific revision and language, even if
// two entries happen to share identical source bytes.
const keyOf=(d,hash)=>{
  const manualPart=supported(d)?'':JSON.stringify([d.code,d.language,d.revision||'00',d.fileName])+'/';
  return 'r11/'+ext(d)+'/'+manualPart+hash;
};
const refKey=d=>S.valid(d.serverAttachment)?keyOf(d,d.serverAttachment.hash):null;
const hashes=new WeakMap();
async function identity(d){
  const ref=refKey(d);
  if(ref)return ref;
  if(d.serverAttachment)throw fail('ข้อมูลอ้างอิงไฟล์ไม่ถูกต้อง',{permanent:true});
  const b=S.asBlob(d.attachment);
  if(!b)throw fail(d.fileName?'พบเฉพาะชื่อไฟล์ กรุณาผูกต้นฉบับในทะเบียนก่อน':'ยังไม่มีไฟล์แนบในทะเบียน',{permanent:true});
  if(!crypto.subtle)throw fail('กรุณาเปิดผ่าน HTTPS หรือเปิดจากไฟล์ในเครื่องเพื่อใช้การตรวจสอบไฟล์',{permanent:true});
  if(!hashes.has(b))hashes.set(b,S.hash(b).catch(e=>{hashes.delete(b);throw e;}));
  return keyOf(d,await hashes.get(b));
}
function canvas(width,height){
  const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(width));c.height=Math.max(1,Math.ceil(height));
  const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);return c;
}
function mark(c){
  const w=c.width,h=c.height,ctx=c.getContext('2d'),size=Math.min(w/13,h/5);
  ctx.save();ctx.font='bold '+size+'px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const text='UNCONTROLLED COPY';
  // Burn ink into pixels before encoding. There is no clean page in the DOM or cache.
  for(const y of h>w*.55?[.22,.5,.78]:[.5]){
    ctx.save();ctx.translate(w*.5,h*y);ctx.rotate(-Math.min(.42,h/w*.5));
    ctx.lineWidth=Math.max(1,size/24);ctx.strokeStyle='rgba(255,255,255,.5)';ctx.strokeText(text,0,0,w*.8);
    ctx.fillStyle='rgba(182,37,69,.235)';ctx.fillText(text,0,0,w*.8);ctx.restore();
  }
  ctx.restore();
}
async function stamped(c){
  try{
    mark(c);
    return await new Promise((res,rej)=>c.toBlob(b=>b?.type==='image/jpeg'?res(b):rej(Error('สร้างภาพตัวอย่างไม่ได้')),'image/jpeg',.88));
  }finally{c.width=c.height=0;}
}
const scale=(w,h)=>Math.min(2240/Math.max(w,h),Math.sqrt(3500000/(w*h)));
async function raster(blob,format){
  if(format==='pdf'){
    await loadPdf();
    const task=pdfjsLib.getDocument(isoPdfOptions(await blob.arrayBuffer()));
    let pdf;
    try{pdf=await task.promise;}catch(e){
      await task.destroy().catch(()=>{});
      throw fail(e.name==='PasswordException'?'PDF มีรหัสผ่าน กรุณาใช้ฉบับที่บริษัทอนุญาตให้แสดง':'อ่าน PDF ไม่สำเร็จ กรุณาตรวจสอบไฟล์ต้นฉบับ ('+e.message+')');
    }
    return {count:pdf.numPages,close:()=>task.destroy(),async draw(n){
      const p=await pdf.getPage(n);
      try{
        const v=p.getViewport({scale:1}),vp=p.getViewport({scale:scale(v.width,v.height)});
        const c=canvas(vp.width,vp.height);
        await p.render({canvasContext:c.getContext('2d'),viewport:vp,annotationMode:pdfjsLib.AnnotationMode.ENABLE}).promise;
        return stamped(c);
      }finally{p.cleanup();}
    }};
  }
  if(['txt','csv'].includes(format)){
    if(blob.size>1500000)throw Error('ไฟล์ข้อความมีขนาดใหญ่ กรุณาใช้ PDF');
    const text=await blob.text(),rows=[],c=canvas(1460,2020),ctx=c.getContext('2d');
    ctx.font='26px "Noto Sans Thai",Tahoma,sans-serif';
    for(let line of text.replace(/\t/g,'    ').split(/\r\n?|\n/)){
      let t='';
      for(const ch of line){
        if(ctx.measureText(t+ch).width>1310){rows.push(t);t='';}
        t+=ch;
      }
      rows.push(t);
    }
    c.width=0;
    return {count:Math.ceil(rows.length/44),draw(n){
      const c=canvas(1460,2020),ctx=c.getContext('2d');ctx.fillStyle='#202437';ctx.font='26px "Noto Sans Thai",Tahoma,sans-serif';
      rows.slice((n-1)*44,n*44).forEach((s,i)=>ctx.fillText(s,70,90+42*i));return stamped(c);
    }};
  }
  if(!/^(png|jpe?g|webp|bmp|gif)$/.test(format))throw fail('กรุณาแนบ PDF หรือรูปภาพเพื่อให้เปิดดูในเว็บได้',{permanent:true});
  const image=await createImageBitmap(blob);
  return {count:1,close:()=>image.close(),draw(){
    const z=Math.min(3,scale(image.width,image.height)),c=canvas(image.width*z,image.height*z);
    c.getContext('2d').drawImage(image,0,0,c.width,c.height);return stamped(c);
  }};
}
const cached=entry=>({count:entry.pages.length,label:entry.manual?'ภาพจาก PDF ประกอบ':'พร้อมดูในเครื่อง',get:n=>entry.pages[n-1]});
const pending=new Map();
async function original(d){
  if(d.serverAttachment&&!S.connected()){
    const local=S.asBlob(d.attachment);
    if(local&&await S.hash(local)===d.serverAttachment.hash)return local;
    throw fail(missing,{pick:true});
  }
  return S.resolve(d);
}
// The first page resolves before the rest. Subsequent work uses just one
// canvas at a time and commits an entire set of JPEG blobs atomically.
function build(k,d,{file,manual=false,temporary=false}={}){
  if(pending.has(k))return pending.get(k);
  let ready,rejectReady;
  const start=new Promise((r,j)=>{ready=r;rejectReady=j;});
  start.catch(()=>{});
  const job={start};
  job.done=(async()=>{
    const input=file||await original(d);
    const renderer=await raster(input,manual?'pdf':ext(d));
    try{
      const pages=[],waiters=new Map();
      let error;
      const source={count:renderer.count,label:'กำลังเตรียมภาพ',get:n=>{
        if(pages[n-1])return Promise.resolve(pages[n-1]);
        if(error)return Promise.reject(error);
        if(!waiters.has(n)){
          let resolve,reject;
          const promise=new Promise((r,j)=>{resolve=r;reject=j;});waiters.set(n,{promise,resolve,reject});
        }
        return waiters.get(n).promise;
      }};
      try{
        if(!renderer.count)throw Error('เอกสารไม่มีหน้า');
        ready(source);
        for(let i=1;i<=renderer.count;i++){
          const page=await renderer.draw(i);pages.push(page);
          waiters.get(i)?.resolve(page);waiters.delete(i);
          if(i%3===0)await new Promise(r=>setTimeout(r,0));
        }
        if(temporary){source.label='ก่อนบันทึก';return {pages,manual};}
        const entry={pages,manual,bytes:pages.reduce((sum,p)=>sum+p.size,0)};
        try{await store(s=>s.put(entry,k),true);source.label='พร้อมดูในเครื่อง';changed();}
        catch{source.label='ดูได้ครั้งนี้ • พื้นที่เก็บภาพไม่พอ';throw Error('เก็บภาพไม่สำเร็จ ตรวจพื้นที่ว่างของเบราว์เซอร์');}
        return entry;
      }catch(e){error=e;for(const w of waiters.values())w.reject(e);throw e;}
    }finally{await renderer.close?.();}
  })().finally(()=>pending.delete(k));
  job.done.catch(rejectReady);
  pending.set(k,job);return job;
}
async function obtain(d,full){
  const k=await identity(d);
  const entry=await read(k).catch(()=>null);
  if(entry?.pages?.length)return full?entry:cached(entry);
  if(!supported(d))throw fail('ไฟล์ชนิดนี้ต้องใช้ PDF สำหรับแสดงผล ให้ QMR เลือก PDF ประกอบของ Rev. นี้ โดยเก็บไฟล์เดิมไว้',{pick:true,permanent:true});
  const job=build(k,d);if(full)return job.done;const source=await job.start;source.completion=job.done;return source;
}
async function pick(d,refresh){
  const input=document.createElement('input');input.type='file';
  const manual=!supported(d);
  if(manual)input.accept='.pdf,application/pdf';
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    try{
      const k=await identity(d);
      if(manual){
        if(!/\.pdf$/i.test(file.name))throw Error('กรุณาเลือก PDF');
        if(!confirm('ใช้ '+file.name+' แสดงแทน '+d.fileName+' ในเครื่องนี้ใช่ไหม? กรุณาตรวจว่าตรงกับฉบับและภาษาเดียวกัน ระบบไม่ตรวจเนื้อหา PDF ประกอบ ถ้าเปลี่ยนภาพที่เคยเผยแพร่ ให้ถอนแล้วเผยแพร่ใหม่'))return;
      }else if(await S.hash(file)!==d.serverAttachment?.hash)throw Error('ไฟล์ที่เลือกไม่ตรงกับต้นฉบับในทะเบียน จึงไม่บันทึกภาพ');
      await build(k,d,{file,manual}).done;refresh();
    }catch(e){alert(e.message);}
  };input.click();
}
window.IsoPreviews={source:d=>obtain(d,false),prepare:d=>obtain(d,true),identity,keys,clear,pick,refKey,supported,
  get busy(){return !!pending.size||queued>0;},
  whenIdle:async()=>{await queue;await Promise.allSettled([...pending.values()].map(x=>x.done));}};
window.showIsoDocument=function(d,{archived=false}={}){
  const history=()=>{const btn=document.createElement('button');btn.hidden=true;btn.dataset.history=d.id;document.body.append(btn);btn.click();btn.remove();};
  const reopen=()=>{dlg.close();showIsoDocument(d,{archived});};
  const dlg=IsoReader.open(d,()=>IsoPreviews.source(d),{archived,onMissing:()=>pick(d,reopen),
    actions:[
      ...(!supported(d)&&S.has(d)?[['เลือก PDF ประกอบใหม่',()=>pick(d,()=>showIsoDocument(d,{archived}))]]:[]),
      ...(archived?[]:[['ประวัติ Revision ('+(d.revisionHistory||[]).length+')',history],['แก้ไขข้อมูล',()=>addForm(d)]])
    ]});
};
window.showIsoFile=file=>IsoReader.open({title:file.name},()=>{
  const d={fileName:file.name};
  if(!supported(d))throw fail('ไฟล์นี้ต้องบันทึกในทะเบียนก่อน แล้วเลือก PDF ประกอบสำหรับแสดงผล',{permanent:true});
  return build('temp/'+crypto.randomUUID(),d,{file,temporary:true}).start;
});
// Queue new attachments without delaying saves or changing their N: destination.
let queue=Promise.resolve(),queued=0,skipped=0;
const info=document.createElement('div');
info.id='iso-auto-progress';info.setAttribute('role','status');info.hidden=true;
document.body.append(info);
function leaving(e){e.preventDefault();e.returnValue='';}
function updateQueue(){
  info.hidden=!queued&&!skipped;
  info.textContent=queued?'กำลังเตรียมภาพอีก '+queued+' รายการ · โปรดเปิดแท็บไว้':'';
  if(!queued&&skipped){
    const dismiss=document.createElement('button');
    dismiss.textContent='ปิด';dismiss.onclick=()=>{skipped=0;updateQueue();};
    info.append('เตรียมภาพไม่สำเร็จ '+skipped+' รายการ · ลองอีกครั้งที่เมนูเตรียมตัวอย่าง ',dismiss);
  }
  if(queued)window.addEventListener('beforeunload',leaving);
  else window.removeEventListener('beforeunload',leaving);
}
const oldFields=S.fields;
S.fields=async file=>{
  const fields=await oldFields(file);
  if(supported(fields)){
    queued++;updateQueue();
    queue=queue.then(async()=>{
      const k=refKey(fields);
      if(!await read(k))await build(k,fields,{file}).done;
    }).catch(()=>{skipped++;}).finally(()=>{queued--;updateQueue();});
  }
  return fields;
};
})();
