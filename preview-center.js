(()=>{
'use strict';
const P=IsoPreviews,S=TomsShareFiles,C=IsoCloud;
const nav=document.createElement('button');nav.className='nav';nav.id='preview-center';
nav.innerHTML='<span><svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></span><div class="nav-copy">เตรียมตัวอย่าง<small>เปิดดูโดยไม่เชื่อม N:</small></div>';
nav.setAttribute('aria-label','เตรียมตัวอย่าง');
document.querySelector('[data-page="documents"]').after(nav);
nav.onclick=open;
const base=renderDashboard;
renderDashboard=function(){
  base();
  const banner=document.createElement('div');banner.className='ir-banner';
  banner.innerHTML='<div><strong>อ่านเอกสารโดยไม่ต้องเชื่อม N:</strong><small>เตรียมภาพพร้อมลายน้ำสำหรับเครื่องนี้ หรือเผยแพร่ฉบับ Active ให้ผู้มีสิทธิ์ดู</small></div><div class="ir-row"><button class="btn" data-portal>หน้าผู้ดู</button><button class="btn primary" data-prepare>เตรียมตัวอย่าง</button></div>';
  banner.querySelector('[data-prepare]').onclick=open;
  banner.querySelector('[data-portal]').onclick=()=>window.open('viewer.html','_blank','noopener');
  document.querySelector('#content .welcome')?.after(banner);
};
function open(selection){
  if(!db||document.querySelector('.ir-manager'))return;
  document.body.classList.remove('nav-open');
  const dlg=document.createElement('dialog');dlg.className='ir-manager';dlg.setAttribute('aria-label','เตรียมตัวอย่าง');
  const q=s=>dlg.querySelector(s);
  const scoped=Array.isArray(selection);
  const pickedIds=new Set(scoped?selection:picked().map(x=>x.value));
  if(scoped&&!pickedIds.size)return;
  dlg.innerHTML=`<div class="ir-head"><div><small>QMR · UNCONTROLLED COPY</small><h2>เตรียมตัวอย่างเอกสาร</h2></div><button data-close>✕ ปิด</button></div>
    <select aria-label="ขอบเขต" data-scope>
      <option value="chosen" ${pickedIds.size?'selected':'disabled'}>${scoped?'เลือกจากการตรวจเอกสาร':'ที่ติ๊กใน Document Center'} (${pickedIds.size})</option>
      <option value="active" ${!pickedIds.size?'selected':''}>ฉบับใช้งานทั้งหมด (Active)</option>
      <option value="all">ทุกสถานะในทะเบียน</option>
    </select>
    <article><h3>1 · เก็บภาพไว้ในเบราว์เซอร์นี้</h3>
    <p data-local></p><p>ไฟล์บน N: ที่ยังไม่มีภาพต้องเชื่อมครั้งแรก ไฟล์ที่มีต้นฉบับในเบราว์เซอร์เตรียมได้เลย ระบบข้ามภาพที่มีแล้ว</p>
    <label><input type="checkbox" data-history-incl>รวม Rev. เก่าเฉพาะในเครื่องนี้</label>
    <div class="ir-row"><button data-folder>เชื่อม N:</button><button class="ir-main" data-local-build>เตรียมในเครื่อง</button></div></article>
    <article><h3>2 · ให้ผู้มีสิทธิ์เปิดจากเครื่องอื่น</h3>
    <p>ใช้เมื่อตั้งค่า Supabase สำหรับผู้ดูแล้วเท่านั้น ซิงก์ทะเบียนก่อนเผยแพร่ ระบบส่งภาพทุกหน้าพร้อมลายน้ำขึ้นพื้นที่ส่วนตัว เผยแพร่เฉพาะฉบับ Active ตามขอบเขตด้านบน</p>
    <div class="ir-row"><button data-cloud-open>Cloud Sync</button><button data-upload class="ir-main">เผยแพร่ภาพ Active</button><a href="viewer.html" target="_blank" rel="noopener">เปิดหน้าผู้ดู ↗</a></div>
    <details style="margin-top:12px"><summary>ตรวจสอบ / ถอนการเผยแพร่</summary>
      <p>ถอนสิทธิ์ดูภาพชุดนี้โดยไม่ลบต้นฉบับหรือทะเบียน</p>
      <button data-reload>โหลดรายการที่เผยแพร่</button>
      <select data-live aria-label="รายการที่เผยแพร่" hidden></select><button data-revoke class="ir-danger" hidden>ถอนรายการนี้</button>
    </details></article>
    <div class="ir-progress"><progress max="1" value="0" hidden></progress><div role="status" data-result>เลือกขอบเขตแล้วกดเตรียมในเครื่องเพื่อเริ่ม</div>
    <button hidden data-stop>หยุดหลังจบไฟล์นี้</button><ol class="ir-errors"></ol></div>
    <details><summary>ไฟล์ Office และการจัดการพื้นที่</summary>
      <p>สำหรับ Word, Excel หรือ PowerPoint เปิดรายการแล้วเลือก PDF ประกอบที่ตรงกับฉบับนั้น ภาพตัวอย่างแยกจากไฟล์เดิม เก็บเฉพาะในโปรไฟล์เบราว์เซอร์นี้จนกว่าจะเผยแพร่</p>
      <button data-clear class="ir-danger">ล้างภาพในเครื่องนี้</button>
    </details>`;
  document.body.append(dlg);dlg.showModal();
  const scope=q('[data-scope]'),incl=q('[data-history-incl]'),result=q('[data-result]'),errs=q('ol'),progress=q('progress'),stop=q('[data-stop]'),live=q('[data-live]');
  if(scoped){
    scope.disabled=true;
    q('[data-clear]').hidden=true;
    for(const opt of [...scope.options])if(opt.value!=='chosen')opt.remove();
  }
  let running=false,stopping=false,run=0;
  const current=()=>docs.filter(d=>scope.value==='chosen'?pickedIds.has(scoped?d.id:String(d.id)):scope.value==='active'?d.status==='Active':true);
  const localList=()=>current().flatMap(d=>[d,...(incl.checked?d.revisionHistory||[]:[])]);
  const status=t=>{result.textContent=t;};
  function busy(on){
    running=on;stop.hidden=!on;
    for(const e of dlg.querySelectorAll('button:not([data-stop]),input,select'))e.disabled=on;
    if(scoped)scope.disabled=true;
    if(on){stopping=false;stop.disabled=false;errs.replaceChildren();progress.hidden=true;}
  }
  function failure(d,e){const li=document.createElement('li');li.textContent=d.code+' · Rev. '+(d.revision||'00')+' — '+e.message;errs.append(li);}
  async function stats(){
    const ticket=++run,list=localList(),refs=list.filter(d=>S.valid(d.serverAttachment));
    const keys=new Set(await P.keys().catch(()=>[]));
    if(ticket!==run)return;
    q('[data-folder]').textContent=S.connected()?'เชื่อม N: แล้ว':'เชื่อม N:';
    q('[data-local]').textContent='เลือก '+list.length+' รายการ · บน N: '+refs.length+' · มีภาพจาก N: แล้ว '+refs.filter(d=>keys.has(P.refKey(d))).length+' · มีต้นฉบับในเครื่อง '+list.filter(d=>!d.serverAttachment&&S.asBlob(d.attachment)).length+' · ไม่มีไฟล์ '+list.filter(d=>!S.has(d)).length;
  }
  scope.onchange=incl.onchange=stats;stats();
  q('[data-close]').onclick=()=>dlg.close();dlg.oncancel=e=>{if(running)e.preventDefault();};dlg.onclose=()=>dlg.remove();
  // Gather the expected marker IDs before the click, preserving the picker gesture.
  const connect=q('[data-folder]');let ids;
  connect.disabled=true;
  readTrash().then(trash=>{
    ids=[...new Set([...docs,...trash.map(t=>t.doc)].flatMap(d=>[d,...(d.revisionHistory||[])]).filter(d=>S.valid(d.serverAttachment)).map(d=>d.serverAttachment.folderId))];
    if(!running)connect.disabled=false;
  }).catch(e=>status(e.message));
  connect.onclick=async()=>{
    if(!ids||running)return;
    if(S.connected()){status('เชื่อม N: แล้ว กดเตรียมในเครื่องได้เลย');return;}
    try{
      connect.disabled=true;
      if(await S.connect(ids)){status('เชื่อม N: แล้ว กดเตรียมในเครื่องได้เลย');await stats();}
    }catch(e){status(e.name==='AbortError'?'ยกเลิกการเชื่อมแล้ว':e.message);}
    finally{connect.disabled=false;}
  };
  q('[data-cloud-open]').onclick=()=>{C.open();};
  stop.onclick=()=>{stopping=true;stop.disabled=true;status('กำลังดำเนินการไฟล์สุดท้าย…');};
  q('[data-clear]').onclick=async()=>{
    if(P.busy)return status('กำลังสร้างภาพ กรุณารอให้เสร็จก่อน');
    if(!confirm('ล้างภาพทุกชุดในเบราว์เซอร์นี้ รวมภาพจาก PDF ประกอบด้วยหรือไม่? ต้องเตรียมใหม่หากต้องการดูแบบไม่เชื่อม N: ทะเบียนและไฟล์ต้นฉบับยังอยู่'))return;
    try{await P.clear();status('ล้างภาพในเครื่องแล้ว');stats();}catch(e){status(e.message);}
  };
  async function runBatch(upload){
    if(running)return;
    const list=upload?current().filter(d=>d.status==='Active'):localList();
    if(!list.length)return status('ไม่มีเอกสารในขอบเขตที่เลือก');
    const owner=C.id(),token=async()=>{
      if(!C.linked()||C.id()!==owner)throw Error('กรุณาซิงก์ทะเบียนให้ตรงกันก่อน');
      return C.token();
    };
    if(upload){
      if(!C.linked())return status('เปิด Cloud Sync และตรวจให้ทะเบียนตรงกันก่อนเผยแพร่');
      if(!confirm('เผยแพร่ภาพมีลายน้ำของเอกสาร Active ในกลุ่มที่เลือก '+list.length+' รายการ รวม PDF ประกอบที่เตรียมไว้ ไปยัง Supabase ส่วนตัวให้บัญชีผู้ดูที่กำหนดไว้ทุกคนหรือไม่? ใช้เมื่อบริษัทอนุญาตเท่านั้น'))return;
    }
    busy(true);let success=0,skips=0,errors=0,totalBytes=0;
    try{
      status('กำลังตรวจสอบรายการ…');
      const existing=new Map(upload?(await IsoPages.list(token,owner)).map(r=>[r.doc_key,r]):[]);
      const seen=new Set(await P.keys().catch(()=>[]));
      progress.max=list.length;progress.value=0;progress.hidden=false;progress.scrollIntoView({block:'nearest'});
      for(const [i,d] of list.entries()){
        if(stopping)break;
        const label=(i+1)+' / '+list.length+' · '+d.code+' · Rev. '+(d.revision||'00');
        status(label);
        try{
          const k=await P.identity(d),row=existing.get(JSON.stringify(d.id));
          if((!upload&&seen.has(k))||(upload&&row?.source_hash===k.split('/').pop()&&row.source_stamp===(d.updatedAt||''))){skips++;continue;}
          const entry=await P.prepare(d);seen.add(k);
          if(upload)await IsoPages.publish(owner,d,k,entry,token,(n,total)=>status(label+' · ส่งภาพหน้า '+n+'/'+total));
          totalBytes+=entry.bytes||0;success++;
        }catch(e){
          errors++;failure(d,e);
          if(upload&&(!C.linked()||/ระบบ|สิทธิ์|ตอบกลับ|Failed to fetch/.test(e.message))){stopping=true;}
        }finally{progress.value=i+1;}
        if(i%8===0)await new Promise(r=>setTimeout(r,0));
      }
      status((stopping?'หยุดแล้ว · ':'')+(upload?'เผยแพร่แล้ว ':'เตรียมแล้ว ')+success+' · มีอยู่แล้ว '+skips+' · ยังไม่สำเร็จ '+errors+' · ตรวจแล้ว '+progress.value+'/'+list.length+(totalBytes?' · '+(totalBytes/1048576).toFixed(1)+' MB':''));
      if(upload){live.hidden=q('[data-revoke]').hidden=true;live.replaceChildren();}
    }catch(e){status(e.message);}finally{busy(false);stats();}
  }
  q('[data-local-build]').onclick=()=>runBatch(false);q('[data-upload]').onclick=()=>runBatch(true);
  async function reload(){
    if(!C.id())return status('กรุณาเข้าสู่ระบบ Cloud Sync');
    live.hidden=q('[data-revoke]').hidden=true;
    const rows=(await IsoPages.list(C.token,C.id())).filter(r=>!scoped||selection.some(id=>JSON.stringify(id)===r.doc_key));
    live.replaceChildren(...rows.map(r=>new Option(r.info.code+' · Rev. '+r.info.revision+' · '+(r.info.language||'')+' · '+r.info.title,r.batch)));
    live.hidden=q('[data-revoke]').hidden=!rows.length;
    status('เผยแพร่อยู่ '+rows.length+' รายการ');
  }
  q('[data-reload]').onclick=async()=>{try{await reload();}catch(e){status(e.message);}};
  q('[data-revoke]').onclick=async()=>{
    if(!live.value||!confirm('ถอนการเผยแพร่ '+live.selectedOptions[0].textContent+' หรือไม่?'))return;
    try{await IsoPages.unpublish(C.id(),live.value,C.token);await reload();}catch(e){status(e.message);}
  };
  return dlg;
}
window.IsoPreviewCenter={openSelection:open};
})();
