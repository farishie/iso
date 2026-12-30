// Private Storage. All uploads are generated pages, never original attachments.
(()=>{
'use strict';
const {base,key}=IsoConfig,bucket='toms-iso-views-v1';
async function request(path,{method='GET',token,body,headers={},image=false}={}){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),60000);
  try{
    const h={apikey:key,...headers};
    if(token)h.Authorization='Bearer '+token;
    if(body instanceof Blob){if(body.type!=='image/jpeg')throw Error('ส่งได้เฉพาะภาพตัวอย่าง JPEG');h['Content-Type']='image/jpeg';}
    else if(body){h['Content-Type']='application/json';body=JSON.stringify(body);}
    const res=await fetch(base+path,{method,body,headers:h,cache:'no-store',signal:ctl.signal,redirect:'error'});
    if(!res.ok){
      const error=await res.json().catch(()=>({}));
      const reason=error.message||error.msg||'';
      if(/ISO_STALE_DOCUMENT/.test(reason))throw Error('ทะเบียนเปลี่ยนแล้ว กรุณาตรวจ Cloud Sync ก่อนเผยแพร่ใหม่');
      if(res.status===401)throw Error('เซสชันสิ้นสุด กรุณาเข้าสู่ระบบใหม่');
      if(image)throw Error('เปิดหน้านี้ไม่ได้ กรุณารีเฟรชรายการเพื่อตรวจสิทธิ์และฉบับล่าสุด');
      if(path.startsWith('/auth/'))throw Error('ตรวจสอบอีเมลและรหัสผ่านของบัญชี ISO');
      if(res.status===404||res.status===403)throw Error('ตรวจการตั้งค่า iso-preview-setup.sql และสิทธิ์ของบัญชี ISO');
      throw Error('ติดต่อระบบไม่สำเร็จ ('+res.status+') '+reason.slice(0,120));
    }
    if(image)return res.blob();
    const text=await res.text();return text?JSON.parse(text):null;
  }catch(e){if(e.name==='AbortError')throw Error('หมดเวลารอการตอบกลับ โปรดตรวจสอบสถานะอีกครั้ง');throw e;}
  finally{clearTimeout(timer);}
}
const table='/rest/v1/toms_iso_publications_v1';
async function list(getToken,owner){
  const result=[];
  for(let offset=0;;){
    const path=table+'?select=owner_id,batch,page_count,info,issued_at'+(owner?',doc_key,source_hash,source_stamp&owner_id=eq.'+encodeURIComponent(owner):'')+'&order=owner_id.asc,doc_key.asc&limit=200&offset='+offset;
    const rows=await request(path,{token:await getToken()});
    if(!Array.isArray(rows))throw Error('ข้อมูลรายการไม่ถูกต้อง');
    if(!rows.length)break;
    result.push(...rows);offset+=rows.length;
    if(offset>100000)throw Error('จำนวนรายการมากเกินกำหนด');
  }
  return [...new Map(result.map(row=>[row.batch,row])).values()];
}
const filePath=(owner,batch,n)=>bucket+'/'+owner+'/'+batch+'/'+n+'.jpg';
function provider(row,getToken){
  return {count:row.page_count,label:'อ่านอย่างเดียว',async get(n){
    if(!Number.isInteger(n)||n<1||n>row.page_count||![row.owner_id,row.batch].every(s=>/^[a-f0-9-]{36}$/.test(s)))throw Error('ข้อมูลหน้าเอกสารไม่ถูกต้อง');
    return request('/storage/v1/object/authenticated/'+filePath(row.owner_id,row.batch,n),{token:await getToken(),image:true});
  }};
}
async function publish(owner,d,k,entry,token,update){
  const batch=crypto.randomUUID(),count=entry.pages.length;
  for(const [i,blob] of entry.pages.entries()){
    update(i+1,count);
    await request('/storage/v1/object/'+filePath(owner,batch,i+1),{method:'POST',body:blob,token:await token(),headers:{'Cache-Control':'max-age=0','x-upsert':'false'}});
  }
  // Commit last. A partially uploaded batch is not readable or listed.
  const body={owner_id:owner,doc_key:JSON.stringify(d.id),batch,page_count:count,source_hash:k.split('/').pop(),source_stamp:d.updatedAt||''};
  const result=await request(table+'?on_conflict=owner_id,doc_key',{method:'POST',token:await token(),body,headers:{Prefer:'resolution=merge-duplicates,return=representation'}});
  if(result?.[0]?.batch!==batch)throw Error('ยังไม่ได้รับการยืนยันจากระบบ');
}
async function unpublish(owner,batch,token){
  const result=await request(table+'?owner_id=eq.'+owner+'&batch=eq.'+batch,{method:'DELETE',token:await token(),headers:{Prefer:'return=representation'}});
  if(result?.[0]?.batch!==batch)throw Error('รายการอาจเปลี่ยนแล้ว กรุณาตรวจสอบใหม่');
}
window.IsoPages={request,list,provider,publish,unpublish};
})();
