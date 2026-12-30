/* File bytes stay in a user-selected company directory, never in Cloud Sync.
   Content-addressed immutable files; references have a version and folder ID.
   Hash is SHA-256 over a fixed-chunk SHA-256 manifest, not a raw file digest. */
(function(global){
  "use strict";
  const MARKER=".toms-iso-attachments.json", CHUNK=4*1024*1024;
  let root=null,folderId=null;
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
  const digest=async b=>hex(await global.crypto.subtle.digest("SHA-256",b));
  async function hash(blob){
    const parts=[];
    for(let offset=0;offset<blob.size;offset+=CHUNK)
      parts.push(await digest(await blob.slice(offset,offset+CHUNK).arrayBuffer()));
    return digest(new TextEncoder().encode("toms-iso-chunks-v1:"+blob.size+":"+parts.join(":")));
  }
  const asBlob=v=>v instanceof Blob?v:v instanceof ArrayBuffer?new Blob([v]):null;
  const extension=name=>String(name||"").match(/\.([a-z0-9]{1,10})$/i)?.[1].toLowerCase()||"bin";
  const uuid=v=>typeof v==="string"&&/^[a-f0-9-]{36}$/i.test(v);
  function valid(ref){
    return !!ref&&ref.version===1&&uuid(ref.folderId)&&/^[a-f0-9]{64}$/.test(ref.hash)&&
      Number.isSafeInteger(ref.size)&&ref.size>=0&&typeof ref.path==="string"&&
      new RegExp("^objects/"+ref.hash.slice(0,2)+"/"+ref.hash+"\\.[a-z0-9]{1,10}$").test(ref.path);
  }
  const has=d=>!!asBlob(d?.attachment)||valid(d?.serverAttachment);
  const size=d=>asBlob(d?.attachment)?.size??(valid(d?.serverAttachment)?d.serverAttachment.size:0);
  const connected=()=>!!root;
  function requireRoot(){
    if(!root)throw Error("กรุณาเชื่อมโฟลเดอร์ N: ที่เมนู Shared Folder ก่อน");
    return root;
  }
  async function permission(handle){
    if(handle.queryPermission&&await handle.queryPermission({mode:"readwrite"})!=="granted")
      throw Error("สิทธิ์เข้าถึงโฟลเดอร์หมดอายุ กรุณาเชื่อม Shared Folder ใหม่");
  }
  async function readMarker(handle){
    try{
      const f=await (await handle.getFileHandle(MARKER)).getFile();
      if(f.size>4096)throw Error("ไฟล์ระบุโฟลเดอร์ไม่ถูกต้อง");
      const m=JSON.parse(await f.text());
      if(m.app!=="TOMS ISO Attachments"||m.version!==1||!uuid(m.folderId))throw Error("ไฟล์ระบุโฟลเดอร์ไม่ถูกต้อง");
      return m.folderId;
    }catch(e){if(e.name==="NotFoundError")return null;throw e;}
  }
  async function write(handle,blob){
    const w=await handle.createWritable({keepExistingData:false});
    await blob.stream().pipeTo(w);
  }
  async function connect(expectedIds=[],picker=global.showDirectoryPicker?.bind(global)){
    if(!picker)throw Error("เบราว์เซอร์นี้ไม่รองรับการเข้าถึงโฟลเดอร์ กรุณาใช้ Microsoft Edge หรือ Chrome บน HTTPS");
    const handle=await picker({mode:"readwrite",id:"toms-iso-share"});
    await permission(handle);
    let id=await readMarker(handle);
    if(expectedIds.length&&(!id||expectedIds.some(x=>x!==id)))
      throw Error("โฟลเดอร์ไม่ตรงกับทะเบียนที่มีพาธอยู่แล้ว กรุณาเลือกโฟลเดอร์เดิม");
    if(!id){
      if(handle.name.toLowerCase()!=="toms iso attachments")
        throw Error("กรุณาสร้างและเลือกโฟลเดอร์ย่อยชื่อ TOMS ISO Attachments บน N: เท่านั้น");
      if(!global.confirm("สร้างที่เก็บไฟล์ TOMS ISO ในโฟลเดอร์ "+handle.name+" นี้ใช่หรือไม่? เลือกเฉพาะพื้นที่บริษัทที่ได้รับอนุญาต"))return false;
      // Refuse a nonempty uninitialized folder (do not overwrite user files).
      for await(const entry of handle.values())throw Error("โฟลเดอร์ยังไม่ได้ตั้งค่าและไม่ว่าง กรุณาเลือกโฟลเดอร์ TOMS ISO Attachments ที่ว่าง");
      id=global.crypto.randomUUID();
      await write(await handle.getFileHandle(MARKER,{create:true}),new Blob([JSON.stringify({app:"TOMS ISO Attachments",version:1,folderId:id})],{type:"application/json"}));
      if(await readMarker(handle)!==id)throw Error("ตรวจสอบโฟลเดอร์ไม่สำเร็จ");
    }
    root=handle;folderId=id;
    return true;
  }
  async function getHandle(ref,create=false){
    if(!valid(ref))throw Error("พาธไฟล์แนบไม่ถูกต้อง");
    const handle=requireRoot();
    if(ref.folderId!==folderId)throw Error("ไฟล์อยู่ใน Shared Folder คนละโฟลเดอร์ กรุณาเชื่อมโฟลเดอร์ที่ถูกต้อง");
    await permission(handle);
    const [dir,prefix,name]=ref.path.split("/");
    return (await (await handle.getDirectoryHandle(dir,{create})).getDirectoryHandle(prefix,{create})).getFileHandle(name,{create});
  }
  async function put(blob,name){
    if(!asBlob(blob))throw Error("ไม่พบข้อมูลไฟล์แนบ");
    blob=asBlob(blob);
    const selected=requireRoot(),id=folderId;
    await permission(selected);
    const h=await hash(blob);
    if(root!==selected||folderId!==id)throw Error("โฟลเดอร์ถูกเปลี่ยนระหว่างบันทึก");
    const ref={version:1,folderId:id,hash:h,size:blob.size,path:"objects/"+h.slice(0,2)+"/"+h+"."+extension(name)};
    let fh;
    try{fh=await getHandle(ref);}catch(e){if(e.name!=="NotFoundError")throw e;}
    if(!fh){
      fh=await getHandle(ref,true);
      // Never replace nonempty files, including concurrent creations.
      const existing=await fh.getFile();
      if(existing.size===0&&blob.size>0)await write(fh,blob);
    }
    const saved=await fh.getFile();
    if(saved.size!==ref.size||await hash(saved)!==h)throw Error("ไฟล์ในโฟลเดอร์ไม่ตรงกับต้นฉบับ: "+ref.path+" (ไม่เขียนทับไฟล์เดิม)");
    return ref;
  }
  async function resolve(d){
    if(valid(d?.serverAttachment)){
      const ref=d.serverAttachment,fh=await getHandle(ref),f=await fh.getFile();
      if(f.size!==ref.size||await hash(f)!==ref.hash)throw Error("ไฟล์บน Server ถูกเปลี่ยนแปลงหรือไม่สมบูรณ์");
      return f;
    }
    if(d?.serverAttachment)throw Error("พาธไฟล์แนบไม่ถูกต้อง");
    const local=asBlob(d?.attachment);
    if(!local)throw Error("ไม่พบไฟล์แนบ");
    return local;
  }
  async function fields(file){
    return {attachment:null,serverAttachment:await put(file,file.name),fileName:file.name};
  }
  async function externalize(d){
    const one=async x=>{
      const blob=asBlob(x.attachment);
      if(!blob)return x;
      const ref=await put(blob,x.fileName);
      if(x.serverAttachment&&(!valid(x.serverAttachment)||x.serverAttachment.hash!==ref.hash||x.serverAttachment.folderId!==ref.folderId))
        throw Error("ไฟล์แนบขัดแย้งกับพาธเดิม: "+x.fileName);
      return {...x,attachment:null,serverAttachment:ref};
    };
    const out=await one(d),history=[];
    for(const h of d.revisionHistory||[])history.push(await one(h));
    return {...out,revisionHistory:history};
  }
  // Only attach to an exact revision and filename; never replace a different file/reference.
  const revision=x=>String(x?.revision||"00").trim();
  const samePart=(a,b)=>revision(a)===revision(b)&&!!a.fileName&&a.fileName===b.fileName;
  function target(local,source,part,isCurrent){
    if(!local)return null;
    if(isCurrent&&samePart(local,part))return {index:-1,value:local};
    const hits=(local.revisionHistory||[]).map((value,index)=>({value,index})).filter(x=>samePart(x.value,part)&&
      (!part.archivedAt||!x.value.archivedAt||part.archivedAt===x.value.archivedAt));
    return hits.length===1?hits[0]:null;
  }
  function disconnect(){root=null;folderId=null;}
  const api={has,size,valid,hash,connected,requireRoot,connect,disconnect,put,resolve,fields,externalize,target,asBlob};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else global.TomsShareFiles=api;
})(globalThis);
