/* TOMS ISO Cloud Sync, Phase 1. Metadata only; no attached binary data.
   Direct Supabase REST using the project's publishable key and per-user Auth.
   Local registry remains usable; cloud updates use a version compare-and-swap. */
(function(){
  'use strict';
  const {base:URL,key:KEY}=globalThis.window?.IsoConfig||{};
  const LIMIT=7*1024*1024; // leave headroom for JSONB whitespace and API overhead
  const idKey=id=>typeof id+':'+String(id);
  const ordered=(a,b)=>a<b?-1:a>b?1:0;
  function strip(d) {
    if(!d||typeof d!=='object'||Array.isArray(d))throw Error('ข้อมูลเอกสารไม่ถูกต้อง');
    return {...d,attachment:null,revisionHistory:(d.revisionHistory||[]).map(h=>({...h,attachment:null}))};
  }
  function makePayload(documents,trash) {
    // All attachments, including archived revisions, are deliberately absent.
    // Never send a Blob, ArrayBuffer or typed array in a metadata request.
    const p={schemaVersion:1,
      documents:documents.map(strip).sort((a,b)=>ordered(idKey(a.id),idKey(b.id))),
      trash:trash.filter(t=>typeof t.key==='string'&&t.key.startsWith('trash:')&&t.doc)
        .map(t=>({...t,doc:strip(t.doc)})).sort((a,b)=>ordered(a.key,b.key))};
    return JSON.parse(JSON.stringify(p,(key,value)=>{
      if(key==='attachment')return null;
      if(value instanceof Blob||value instanceof ArrayBuffer||ArrayBuffer.isView(value))return null;
      return value;
    }));
  }
  function canon(v){
    if(Array.isArray(v))return v.map(canon);
    if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])]));
    return v;
  }
  function validate(p){
    if(!p||p.schemaVersion!==1||!Array.isArray(p.documents)||!Array.isArray(p.trash))throw Error('รูปแบบทะเบียน Cloud ไม่ถูกต้อง');
    const ids=new Set(),trashKeys=new Set();
    function record(d){
      if(!d||!['string','number'].includes(typeof d.id)||d.id===''||
         typeof d.code!=='string'||!d.code.trim()||typeof d.title!=='string'||!d.title.trim()||
         d.attachment!==null||!Array.isArray(d.revisionHistory)||
         d.revisionHistory.some(h=>!h||h.attachment!==null))throw Error('ข้อมูลทะเบียน Cloud ไม่สมบูรณ์');
    }
    p.documents.forEach(d=>{record(d);const key=idKey(d.id);if(ids.has(key))throw Error('ID เอกสารซ้ำ');ids.add(key);});
    p.trash.forEach(t=>{record(t.doc);if(t.key!=='trash:'+t.doc.id||trashKeys.has(t.key))throw Error('ข้อมูลถังขยะไม่ถูกต้อง');trashKeys.add(t.key);});
    return p;
  }
  async function hash(p){
    const bytes=new TextEncoder().encode(JSON.stringify(canon(p)));
    const h=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(h),n=>n.toString(16).padStart(2,'0')).join('');
  }
  const nonempty=p=>p.documents.length+p.trash.length>0;
  if(typeof module==='object'&&module.exports){
    module.exports={makePayload,validate,canon,idKey,nonempty};return;
  }
  const members='toms_iso_cloud_members_v1',snapshots='toms_iso_cloud_snapshots_v1',rpc='toms_iso_cloud_save_v1';
  let userSession=null,remote=null,remoteHash=null,local=null,linked=false,busy=false,pending=false,change=0,timer=0;
  let message='ยังไม่ได้เข้าสู่ระบบ Cloud',tone='local';
  const $c=s=>dialog.querySelector(s);
  const pill=document.createElement('button');
  pill.type='button';pill.className='local-pill iso-cloud-pill';pill.innerHTML='<i></i><span>LOCAL MODE</span>';
  pill.title='จัดการ Cloud Sync / Supabase';pill.setAttribute('aria-label','จัดการ Cloud Sync');
  document.querySelector('.local-pill')?.replaceWith(pill);
  const nav=document.createElement('button');nav.type='button';nav.className='nav iso-cloud-nav';nav.innerHTML='<span aria-hidden="true">☁</span> Cloud Sync';
  document.querySelector('[data-page="backup"]')?.before(nav);
  const dialog=document.createElement('dialog');dialog.className='iso-cloud-dialog';
  dialog.innerHTML=`
    <div class="iso-cloud-head"><div><h2>Cloud Sync · Supabase</h2><small>ทะเบียน ISO ประวัติ Revision และพาธไฟล์ N: (ไม่รวมไฟล์จริง)</small></div><button type="button" class="btn" data-cloud="close" aria-label="ปิด">✕</button></div>
    <div class="iso-cloud-status" role="status" aria-live="polite"></div>
    <form class="iso-cloud-login">
      <div class="field"><label for="iso-cloud-email">อีเมลบัญชี ISO Auth</label><input id="iso-cloud-email" type="email" autocomplete="username" required></div>
      <div class="field"><label for="iso-cloud-password">รหัสผ่านบัญชี ISO Auth</label><input id="iso-cloud-password" type="password" autocomplete="current-password" required></div>
      <button type="submit" class="btn primary">เข้าสู่ระบบ Cloud</button>
      <p class="muted">ใช้บัญชีที่สร้างใน Authentication ของโปรเจกต์ ISO ไม่ใช่รหัสผ่าน GitHub</p>
    </form>
    <div class="iso-cloud-workspace" hidden>
      <div class="iso-cloud-summary">
        <div><small>ทะเบียนในเครื่อง</small><strong data-cloud-count="local">—</strong></div>
        <div><small>ทะเบียนใน Cloud</small><strong data-cloud-count="remote">—</strong></div>
        <div><small>ซิงก์ล่าสุด</small><strong data-cloud-count="time">—</strong></div>
      </div>
      <p class="muted iso-cloud-account"></p>
      <div class="iso-cloud-buttons">
        <button class="btn primary" data-cloud="push">บันทึกทะเบียนเครื่องนี้ขึ้น Cloud</button>
        <button class="btn" data-cloud="restore">กู้ทะเบียน Cloud ลงเครื่องว่าง</button>
        <button class="btn" data-cloud="download">ดาวน์โหลดทะเบียน Cloud (.json)</button>
        <button class="btn" data-cloud="check">ตรวจสอบสถานะอีกครั้ง</button>
        <button class="btn" data-cloud="signout">ออกจากระบบ Cloud</button>
      </div>
      <p class="notice">เมื่อยืนยันซิงก์แล้ว การบันทึกทะเบียน การแก้ไข Revision และถังขยะจะซิงก์ขึ้น Cloud อัตโนมัติ ข้อมูลไม่ตรงกันจะหยุดซิงก์แทนการเขียนทับ</p>
    </div>
    <p class="muted">Cloud เก็บทะเบียน ชื่อไฟล์ พาธ Shared Folder ประวัติ Revision และการรับทราบ ไม่เก็บไฟล์จริงบน N: หรือไฟล์เดิมใน Browser ใช้เมนูเตรียมตัวอย่างแยกต่างหากสำหรับการเผยแพร่ภาพมีลายน้ำ กรุณาสำรองโฟลเดอร์ N: แยกต่างหาก เก็บ Backup ต้นฉบับไว้</p>`;
  document.body.append(dialog);
  function paint(){
    pill.classList.toggle('iso-cloud-ok',tone==='ok');
    pill.classList.toggle('iso-cloud-warn',tone==='warn');
    pill.querySelector('span').textContent=tone==='ok'?'CLOUD SYNC':tone==='warn'?'SYNC PAUSED':userSession?'CLOUD READY':'LOCAL MODE';
    pill.title=message;
    $c('.iso-cloud-status').textContent=message;
    $c('.iso-cloud-status').dataset.tone=tone;
    $c('.iso-cloud-login').hidden=!!userSession;
    $c('.iso-cloud-workspace').hidden=!userSession;
    $c('[data-cloud-count="local"]').textContent=local?.documents.length??'—';
    $c('[data-cloud-count="remote"]').textContent=remote?.payload?.documents.length??(userSession&&local?'0':'—');
    $c('[data-cloud-count="time"]').textContent=remote?.updated_at?new Date(remote.updated_at).toLocaleString('th-TH'):'—';
    $c('.iso-cloud-account').textContent=userSession?.user?.email||'';
    $c('.iso-cloud-login button').disabled=busy;
    dialog.querySelectorAll('[data-cloud]:not([data-cloud="close"])').forEach(b=>{
      const action=b.dataset.cloud;
      b.disabled=busy||(action==='push'&&(!local||!nonempty(local)))||
        (action==='restore'&&(!remote||!local||nonempty(local)||!nonempty(remote.payload)))||
        (action==='download'&&!remote);
    });
  }
  function setStatus(text,kind='local'){message=text;tone=kind;paint();}
  function open(){
    if(!dialog.open)dialog.showModal();
    paint();
  }
  pill.onclick=nav.onclick=open;
  window.IsoCloud={
    open,
    id:()=>userSession?.user.id,
    linked:()=>!!userSession&&linked&&!busy&&!pending,
    token:authHeaders
  };
  function readLocal(){
    if(!db)throw Error('ฐานข้อมูลใน Browser ยังไม่พร้อม');
    return new Promise((resolve,reject)=>{
      let tx,timeout;
      const fail=e=>{clearTimeout(timeout);reject(e||Error('ไม่สามารถอ่านทะเบียนใน Browser'))};
      try{
        tx=db.transaction(['documents','settings'],'readonly');
        const d=tx.objectStore('documents').getAll(),s=tx.objectStore('settings').getAll();
        tx.onabort=tx.onerror=()=>fail(tx.error||Error('การเชื่อมต่อ IndexedDB ถูกยกเลิก'));
        tx.oncomplete=()=>{clearTimeout(timeout);try{resolve(validate(makePayload(d.result,s.result)));}catch(e){fail(e);}};
        timeout=setTimeout(()=>{try{tx.abort();}catch{} fail(Error('IndexedDB ไม่ตอบสนอง กรุณาตรวจสอบทะเบียนเดิม'));},20000);
      }catch(e){fail(e);}
    });
  }
  function restoreLocal(p){
    validate(p);
    return new Promise((resolve,reject)=>{
      let tx,timeout,problem;
      const fail=e=>{clearTimeout(timeout);reject(e||Error('กู้คืนไม่สำเร็จ'));};
      try{
        tx=db.transaction(['documents','settings'],'readwrite');
        const documents=tx.objectStore('documents'),settings=tx.objectStore('settings');
        const a=documents.count(),b=settings.getAllKeys();let applied=false;
        a.onsuccess=b.onsuccess=()=>{
          if(applied||a.readyState!=='done'||b.readyState!=='done')return;
          applied=true;
          try{
            if(a.result||b.result.some(k=>String(k).startsWith('trash:')))throw Error('เครื่องนี้มีข้อมูลอยู่แล้ว ไม่อนุญาตให้กู้ทับ');
            p.documents.forEach(d=>documents.add(d)); p.trash.forEach(t=>settings.add(t));
          }catch(e){problem=e;tx.abort();}
        };
        tx.oncomplete=()=>{clearTimeout(timeout);resolve();};
        tx.onerror=tx.onabort=()=>fail(problem||tx.error||Error('การกู้คืนถูกยกเลิก'));
        timeout=setTimeout(()=>{problem=Error('การบันทึก IndexedDB ใช้เวลานานเกินกำหนด');try{tx.abort();}catch{} fail(problem);},30000);
      }catch(e){fail(e);}
    });
  }
  async function request(path,{method='GET',body,token}={}){
    const ctl=new AbortController(),stop=setTimeout(()=>ctl.abort(),45000);
    try{
      const headers={apikey:KEY,Accept:'application/json'};
      if(token)headers.Authorization='Bearer '+token;
      if(body!==undefined)headers['Content-Type']='application/json';
      const res=await fetch(URL+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:ctl.signal,cache:'no-store'});
      const t=await res.text();let data=null;
      if(t){try{data=JSON.parse(t);}catch{if(res.ok)throw Error('Supabase ส่งข้อมูลไม่ถูกต้อง');}}
      if(!res.ok){const err=new Error(data?.message||data?.msg||data?.error_description||('Supabase HTTP '+res.status));err.status=res.status;throw err;}
      return data;
    }catch(e){if(e.name==='AbortError')throw Error('Supabase ไม่ตอบสนองใน 45 วินาที ตรวจสอบสถานะก่อนลองใหม่');throw e;}
    finally{clearTimeout(stop);}
  }
  function acceptSession(s,expected){
    if(!s?.access_token||!s.refresh_token||!s.user?.id||(expected&&s.user.id!==expected))throw Error('เข้าสู่ระบบไม่สมบูรณ์');
    userSession={access:s.access_token,refresh:s.refresh_token,user:s.user,expiresAt:s.expires_at?Number(s.expires_at)*1000:Date.now()+Number(s.expires_in||3600)*1000};
  }
  async function authHeaders(){
    if(!userSession)throw Error('กรุณาเข้าสู่ระบบ Cloud');
    if(Date.now()+60000>userSession.expiresAt){
      const id=userSession.user.id;
      try{acceptSession(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:userSession.refresh}}),id);}
      catch(e){userSession=null;linked=false;remote=null;remoteHash=null;throw Error('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');}
    }
    return userSession.access;
  }
  async function api(path,opts={}){
    return request('/rest/v1/'+path,{...opts,token:await authHeaders()});
  }
  async function fetchRemote(){
    const uid=encodeURIComponent(userSession.user.id);
    const allowed=await api(members+'?select=user_id&user_id=eq.'+uid);
    if(!Array.isArray(allowed)||allowed.length!==1)throw Error('บัญชีนี้ยังไม่ได้รับสิทธิ์ ISO กรุณาเพิ่ม User UID ใน SQL Editor');
    const rows=await api(snapshots+'?select=version,updated_at,payload&owner_id=eq.'+uid);
    if(!Array.isArray(rows)||rows.length>1)throw Error('ข้อมูล Cloud ไม่ถูกต้อง');
    if(rows.length){validate(rows[0].payload);if(!Number.isInteger(rows[0].version)||rows[0].version<1)throw Error('เลขเวอร์ชัน Cloud ไม่ถูกต้อง');}
    remote=rows[0]||null;
    remoteHash=remote?await hash(remote.payload):null;
  }
  async function check(){
    linked=false;
    await fetchRemote();const stamp=change;local=await readLocal();
    if(remote&&await hash(local)===remoteHash){
      linked=true;pending=change!==stamp;
      setStatus('ทะเบียนตรงกับ Cloud • เปิดซิงก์อัตโนมัติ','ok');
    }else if(remote&&!nonempty(local)){
      setStatus('พบทะเบียน Cloud • กดกู้ทะเบียนลงเครื่องว่างก่อน');
    }else if(remote){
      setStatus('ทะเบียนในเครื่องและ Cloud ต่างกัน • หยุดซิงก์เพื่อป้องกันการเขียนทับ ตรวจสอบและดาวน์โหลด Cloud ก่อน','warn');
    }else{
      setStatus('ยังไม่มีทะเบียนใน Cloud • กดบันทึกทะเบียนเครื่องนี้ขึ้น Cloud เพื่อเริ่มซิงก์');
    }
  }
  async function login(e){
    e.preventDefault();if(busy)return;
    const email=$c('#iso-cloud-email').value.trim(),password=$c('#iso-cloud-password').value;
    $c('#iso-cloud-password').value='';
    await run(async()=>{
      acceptSession(await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}));
      try{await check();}
      catch(e){userSession=null;remote=null;remoteHash=null;linked=false;throw e;}
    });
  }
  $c('.iso-cloud-login').onsubmit=login;
  async function push(explicit){
    if(!userSession)return;
    if(backupImportBusy||window.restoring)throw Error('กำลังนำเข้า Backup กรุณารอให้เสร็จก่อนซิงก์');
    const stamp=change;
    const snapshot=await readLocal();local=snapshot;
    if(!nonempty(snapshot))throw Error('ทะเบียนและถังขยะว่าง ไม่อนุญาตให้เขียนทับ Cloud');
    const h=await hash(snapshot);
    if(remote&&h===remoteHash){linked=true;pending=change!==stamp;setStatus('ทะเบียนตรงกับ Cloud • เปิดซิงก์อัตโนมัติ','ok');return;}
    if(!linked){
      if(!explicit)return;
      const confirmText=remote
        ?'ทะเบียนต่างกัน: เครื่องนี้ '+snapshot.documents.length+' รายการ, Cloud '+remote.payload.documents.length+' รายการ\nต้องการบันทึกทะเบียนเครื่องนี้แทนทะเบียน Cloud และเปิดซิงก์อัตโนมัติหรือไม่? Cloud จะเก็บข้อมูลก่อนหน้าไว้อีก 1 รุ่น แนะนำดาวน์โหลดข้อมูล Cloud ก่อน'
        :'นำทะเบียนเครื่องนี้ '+snapshot.documents.length+' รายการ และถังขยะ '+snapshot.trash.length+' รายการขึ้น Supabase โปรเจกต์ ISO (ไม่รวมไฟล์จริง) และเปิดซิงก์อัตโนมัติใช่หรือไม่?';
      if(!confirm(confirmText)){setStatus('ยังไม่ส่งข้อมูลขึ้น Cloud');return;}
    }
    const bytes=new TextEncoder().encode(JSON.stringify(snapshot)).length;
    if(bytes>LIMIT)throw Error('ทะเบียน metadata เกิน 7 MiB กรุณาใช้วิธีแบ่งชุดก่อนซิงก์');
    const result=await api('rpc/'+rpc,{method:'POST',body:{p_expected_version:remote?.version||0,p_payload:snapshot}});
    if(!Number.isInteger(result?.version)||result.version!==(remote?.version||0)+1)throw Error('ไม่ได้รับการยืนยันเวอร์ชันใหม่ กรุณาตรวจสอบสถานะ Cloud');
    remote={version:result.version,updated_at:result.updated_at,payload:snapshot}; remoteHash=h;
    linked=true;pending=change!==stamp;
    setStatus('ซิงก์สำเร็จ '+snapshot.documents.length+' รายการ • ไม่รวมไฟล์จริง','ok');
  }
  async function restore(){
    if(!remote)throw Error('ไม่มีทะเบียน Cloud');
    if(backupImportBusy||window.restoring)throw Error('กำลังนำเข้า Backup อยู่');
    local=await readLocal();
    if(nonempty(local))throw Error('ไม่อนุญาตให้กู้ทับทะเบียนที่มีอยู่ในเครื่อง');
    await fetchRemote();
    if(!remote||!nonempty(remote.payload))throw Error('ไม่มีทะเบียน Cloud ให้กู้');
    if(!confirm('กู้ '+remote.payload.documents.length+' เอกสาร และ '+remote.payload.trash.length+' รายการถังขยะลงเครื่องว่างนี้หรือไม่? ต้องเชื่อม Shared Folder เพื่อเปิดไฟล์จริง'))return;
    await restoreLocal(remote.payload);
    docs=await allDocs();render();local=await readLocal();
    if(await hash(local)!==remoteHash){linked=false;throw Error('กู้ทะเบียนแล้ว แต่ข้อมูลยังไม่ตรงกับ Cloud กรุณาตรวจสอบ');}
    linked=true;pending=false;setStatus('กู้ทะเบียน Cloud สำเร็จ '+local.documents.length+' รายการ • ไม่รวมไฟล์จริง','ok');
  }
  async function signout(){
    clearTimeout(timer);
    const access=userSession?.access;
    linked=false;pending=false;userSession=null;remote=null;remoteHash=null;local=null;
    try{if(access)await request('/auth/v1/logout?scope=local',{method:'POST',token:access});}
    catch{ /* Local session is still cleared; expired server token will not be reused. */ }
    setStatus('ออกจากระบบ Cloud แล้ว • ข้อมูลในเครื่องยังคงอยู่');
  }
  function exportRemote(){
    if(!remote)return;
    const p={app:'TOMS ISO Digital Center',formatVersion:3,exportedAt:remote.updated_at,metadataOnly:true,
      documents:remote.payload.documents,trash:remote.payload.trash};
    download(new Blob([JSON.stringify(p)],{type:'application/json'}),'TOMS-ISO-CLOUD-METADATA-'+new Date().toISOString().slice(0,10)+'.json');
  }
  async function run(action){
    if(busy)return;
    busy=true;paint();
    try{await action();}
    catch(e){
      linked=false;
      const reason=String(e?.message||e);
      setStatus(reason.includes('ISO_SYNC_CONFLICT')?'มีข้อมูล Cloud รุ่นใหม่กว่า • หยุดซิงก์ กรุณาตรวจสอบสถานะและดาวน์โหลด Cloud ก่อน':('หยุดซิงก์: '+reason),'warn');
    }finally{busy=false;paint();if(linked&&pending)schedule();}
  }
  function schedule(){
    if(!userSession||!linked||busy||!pending)return;
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(backupImportBusy||window.restoring)return; // final import event re-schedules
      run(()=>push(false));
    },1800);
  }
  window.addEventListener('iso-data-changed',()=>{
    change++;pending=true;
    if(linked&&userSession){setStatus('มีการเปลี่ยนแปลง • กำลังรอซิงก์ Cloud');schedule();}
  });
  window.addEventListener('online',()=>{if(userSession&&linked&&pending)schedule();});
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('[data-cloud]');if(!b)return;
    const action=b.dataset.cloud;
    if(action==='close'){dialog.close();return;}
    if(action==='push')run(()=>push(true));
    if(action==='restore')run(restore);
    if(action==='check')run(check);
    if(action==='signout')run(signout);
    if(action==='download')exportRemote();
  });
  paint();
})();
