// เพิ่ม Rev. เก่าเข้าประวัติ โดยไม่แตะฉบับปัจจุบัน
(()=>{
  let docId="";
  document.addEventListener('click',e=>{const b=e.target.closest('[data-history]');if(b)docId=b.dataset.history;},true);
  new MutationObserver(()=>{
    const close=document.querySelector('[data-close-history]');
    const body=close?.closest('section')?.querySelector('.viewer-body'),d=docs.find(x=>x.id===docId);
    if(!body||!d||body.querySelector('.old-rev'))return;
    const box=document.createElement('details');box.className='old-rev';
    box.innerHTML=`<summary class="btn">＋ เพิ่ม Rev. เก่า</summary><form>
      <div class="field"><label>เลข Rev. เก่า<input name="rev" inputmode="numeric" pattern="[0-9]+" required></label></div>
      <div class="field"><label>ไฟล์ของ Rev. นั้น<input name="file" type="file" required></label></div>
      <div class="field"><label>วันบังคับใช้<input name="date" type="date"></label></div>
      <div class="field"><label>หมายเหตุ<input name="note"></label></div>
      <button class="btn primary">บันทึกเข้าประวัติ</button></form>`;
    box.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const f=e.target.elements,rev=f.rev.value.trim().padStart(2,'0'),file=f.file.files[0],button=e.target.querySelector('button');
      button.disabled=true;
      try{
        const now=(await allDocs()).find(x=>x.id===d.id),history=now?.revisionHistory||[];
        if(!now)throw Error('ไม่พบเอกสารนี้แล้ว');
        if(!(Number(rev)<Number(now.revision||0)))throw Error(`เลข Rev. ต้องน้อยกว่าฉบับปัจจุบัน (${now.revision||'00'})`);
        if(history.some(h=>Number(h.revision||0)===Number(rev)))throw Error(`มี Rev. ${rev} ในประวัติแล้ว`);
        const entry={revision:rev,code:now.code,language:now.language||'ไม่ระบุ',title:now.title,type:now.type,departments:getDepartments(now),status:'Obsolete',effectiveDate:f.date.value,reviewDate:'',note:'',attachment:await file.arrayBuffer(),fileName:file.name,archivedAt:new Date().toISOString(),changeNote:f.note.value.trim()||'เพิ่มย้อนหลัง'};
        await saveDoc({...now,revisionHistory:[...history,entry].sort((a,b)=>Number(a.revision||0)-Number(b.revision||0))});
        docs=await allDocs();close.click();render();
        document.querySelector(`[data-history="${CSS.escape(d.id)}"]`)?.click();
      }catch(err){alert('บันทึกไม่สำเร็จ: '+err.message);button.disabled=false;}
    };
    body.querySelector('.notice').after(box);
  }).observe(document.body,{childList:true,subtree:true});
})();
