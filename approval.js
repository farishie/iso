// ขั้นตอนอนุมัติ: จัดทำ → ทบทวน → อนุมัติ (บันทึกชื่อไว้เป็นหลักฐาน ไม่ใช่การยืนยันตัวตน)
(()=>{
  const STEPS=['จัดทำ','ทบทวน','อนุมัติ'];
  const rev=d=>String(d.revision||'00');
  const sign=d=>`${d.fileName||''}|${d.attachment?.size??d.attachment?.byteLength??0}`;
  const stale=d=>!!d.approval?.steps.length&&d.approval.file!==sign(d);
  const stepsOf=d=>d.approval&&!stale(d)?d.approval.steps:[];
  // คงผลอนุมัติเมื่อแก้ไขข้อมูล และย้ายเข้าประวัติเมื่อเปลี่ยน Rev.
  const save=saveDoc;
  // สวิตช์ล็อก (ปิดเป็นค่าเริ่มต้น): เอกสารใหม่ Rev. ใหม่ หรือการตั้งเป็น Active ต้องอนุมัติครบก่อน
  const KEY='toms-require-approval';
  const locked=()=>{try{return localStorage.getItem(KEY)==='1';}catch{return false;}};
  const full=d=>d?.approval?.revision===rev(d)&&d.approval.steps.length===3&&!stale(d);
  let held=0;
  function guard(doc){
    const prev=docs.find(d=>d.id===doc.id);
    if(window.restoring||!locked()||doc.status!=='Active'||full(doc))return doc;
    if(prev?.status==='Active'&&rev(prev)===rev(doc)&&!full(prev))return doc;
    if(!held++)setTimeout(()=>{alert(`${held} รายการยังอนุมัติไม่ครบ จึงบันทึกเป็นสถานะ Review`);held=0;},300);
    return {...doc,status:'Review'};
  }
  saveDoc=doc=>{
    const approval=doc.approval||docs.find(d=>d.id===doc.id)?.approval;
    if(!approval)return save(guard(doc));
    if(approval.revision===rev(doc))return save(guard({...doc,approval}));
    const {approval:_,...next}=doc;
    next.revisionHistory=(doc.revisionHistory||[]).map(h=>rev(h)===approval.revision&&!h.approval?{...h,approval}:h);
    return save(guard(next));
  };
  const line=(s,i)=>`<li>${STEPS[i]}: ${esc(s.name)} (${fmtDate(s.date)})</li>`;
  const logList=a=>(a?.log||[]).map(l=>`<li>${fmtDate(l.date)} ส่งกลับโดย ${esc(l.name)}: ${esc(l.reason)}</li>`).join('');
  function open(id){
    const d=docs.find(x=>x.id===id);if(!d)return;
    const done=stepsOf(d),n=done.length,box=document.createElement('dialog');box.className='approve';
    const past=(d.revisionHistory||[]).filter(h=>h.approval).map(h=>`<p>Rev. ${esc(rev(h))}</p><ul>${h.approval.steps.map(line).join('')}${logList(h.approval)}</ul>`).join('');
    box.innerHTML=`<h3>${esc(d.code)} Rev. ${esc(rev(d))}</h3><p>${esc(d.title)}</p>
      ${stale(d)?'<p class="notice">ไฟล์แนบเปลี่ยนหลังลงชื่อ ต้องเริ่มขั้นตอนใหม่</p>':''}
      <div class="approval-timeline">${STEPS.map((step,i)=>`<div class="approval-step ${i<n?'done':''}"><b>${i<n?'✓':i+1} · ${step}</b><span>${['Prepared','Reviewed','Approved'][i]}</span><span>${done[i]?esc(done[i].name):'รอดำเนินการ'}</span>${done[i]?`<small>${fmtDate(done[i].date)}</small>`:''}</div>`).join('')}</div>
      <ul>${done.map(line).join('')||'<li>ยังไม่มีการลงชื่อ</li>'}</ul>
      ${n<3?`<div class="field"><label>ชื่อผู้${STEPS[n]}<input name="who"></label></div><div class="field"><label>วันที่<input name="date" type="date" value="${new Date().toLocaleDateString('en-CA')}"></label></div>`:''}
      ${d.approval?.log?.length?`<p>ประวัติการส่งกลับ</p><ul>${logList(d.approval)}</ul>`:''}
      ${past?`<details><summary>การอนุมัติ Rev. ก่อนหน้า</summary>${past}</details>`:''}
      <div class="toolbar">${n?'<button class="btn danger" data-a="back">ส่งกลับแก้ไข</button>':''}<button class="btn" data-a="close">ปิด</button>${n<3?`<button class="btn primary" data-a="sign">ลงชื่อ${STEPS[n]}</button>`:''}</div>`;
    box.onclose=()=>box.remove();
    box.onclick=async e=>{
      const a=e.target.dataset.a;if(!a)return;
      if(a==='close')return box.close();
      const who=box.querySelector('[name=who]'),date=box.querySelector('[name=date]');
      if(a==='sign'&&(!who.value.trim()||!date.value))return alert('กรุณากรอกชื่อและวันที่');
      const log=[...(d.approval?.log||[])];
      if(a==='back'){
        const name=prompt('ชื่อผู้ส่งกลับ')?.trim();if(!name)return;
        const reason=prompt('เหตุผลที่ส่งกลับ (การลงชื่อของ Rev. นี้จะถูกล้าง)')?.trim();if(!reason)return;
        log.push({name,reason,date:new Date().toLocaleDateString('en-CA')});
      }
      const steps=a==='back'?[]:[...done,{name:who.value.trim(),date:date.value}];
      let status=d.status;
      if(a==='back')status='Draft';else if(steps.length===3)status='Active';else if(status==='Draft')status='Review';
      e.target.disabled=true;
      try{
        await save({...d,status,approval:{revision:rev(d),file:sign(d),steps,log},updatedAt:new Date().toISOString()});
        docs=await allDocs();box.close();render();open(id);
      }catch(err){alert('บันทึกไม่สำเร็จ: '+err.message);e.target.disabled=false;}
    };
    document.body.append(box);box.showModal();
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-approve]');if(!b)return;e.preventDefault();e.stopPropagation();open(b.dataset.approve);},true);
  // รายการค้างในหน้า Dashboard: ลงชื่อยังไม่ครบ ถูกส่งกลับ หรือไฟล์เปลี่ยนหลังลงชื่อ
  function pending(){
    const content=document.querySelector('#content'),grid=content.querySelector('.welcome~.grid');
    if(!grid||content.querySelector('.pending'))return;
    const list=docs.filter(d=>d.status!=='Obsolete'&&d.approval&&(stale(d)||stepsOf(d).length<3));
    const box=document.createElement('div');box.className='pending';
    box.innerHTML=`<div class="section-head"><h2>รออนุมัติ (${list.length})</h2></div><div class="panel">${list.map(d=>{
      const n=stepsOf(d).length,back=!n&&d.approval.log?.length;
      return `<div class="pending-row"><span><b>${esc(d.code)}</b> Rev. ${esc(rev(d))} ${esc(d.title)}</span><button class="btn" data-approve="${esc(d.id)}">${back?'ถูกส่งกลับ':stale(d)?'ไฟล์เปลี่ยน':'รอ'+STEPS[n]}</button></div>`;
    }).join('')||'<div class="pending-row">ไม่มีเอกสารค้างอนุมัติ</div>'}</div>`;
    const toggle=document.createElement('label');
    toggle.innerHTML='<input type="checkbox"> บังคับอนุมัติครบก่อนเป็น Active';
    const input=toggle.firstChild;input.checked=locked();
    input.onchange=()=>{try{localStorage.setItem(KEY,input.checked?'1':'0');}catch{input.checked=false;alert('Browser นี้บันทึกการตั้งค่าไม่ได้');}};
    box.firstChild.append(toggle);
    grid.after(box);
  }
  new MutationObserver(()=>{
    pending();
    document.querySelectorAll('#content tr [data-edit]').forEach(edit=>{
      const cell=edit.parentElement,d=docs.find(x=>x.id===edit.dataset.edit);
      if(!d||d.status==='Obsolete'||cell.querySelector('[data-approve]'))return;
      const b=document.createElement('button'),n=stepsOf(d).length;
      b.className='btn';b.dataset.approve=d.id;b.textContent=n<3?`อนุมัติ ${n}/3`:'✓ อนุมัติแล้ว';
      cell.append(b);
    });
  }).observe(document.querySelector('#content'),{childList:true,subtree:true});
})();
