// บันทึกการรับทราบเอกสารแยกตาม Rev. (ผู้ควบคุมเอกสารพิมพ์ชื่อเอง ไม่ใช่การยืนยันตัวตน)
(()=>{
  const rev=d=>String(d.revision||'00');
  const current=d=>(d.ack||[]).filter(a=>a.revision===rev(d));
  // หน้าแก้ไขเอกสารสร้างข้อมูลใหม่ทั้งชุด จึงต้องคงรายชื่อเดิมไว้
  const save=saveDoc;
  saveDoc=doc=>{const ack=doc.ack||docs.find(d=>d.id===doc.id)?.ack;return save(ack?{...doc,ack}:doc);};
  function exportCsv(d){
    const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`;};
    const rows=[['Document No.','Title','Rev.','Name','Date'],...(d.ack||[]).map(a=>[d.code,d.title,a.revision,a.name,a.date])];
    download(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'}),`Acknowledge-${d.code.replace(/[^\w-]+/g,'_')}.csv`);
  }
  function open(id){
    const d=docs.find(x=>x.id===id);if(!d)return;
    const list=current(d),box=document.createElement('dialog');box.className='approve';
    box.innerHTML=`<h3>รับทราบ ${esc(d.code)} Rev. ${esc(rev(d))}</h3>
      <ol>${list.map(a=>`<li>${esc(a.name)} (${fmtDate(a.date)})</li>`).join('')||'<li>ยังไม่มีผู้รับทราบ</li>'}</ol>
      <div class="field"><label>เพิ่มชื่อ (บรรทัดละ 1 คน)<textarea rows="4"></textarea></label></div>
      <div class="field"><label>วันที่รับทราบ<input type="date" value="${new Date().toLocaleDateString('en-CA')}"></label></div>
      <div class="toolbar"><button class="btn" data-a="csv">ส่งออก CSV</button><button class="btn" data-a="close">ปิด</button><button class="btn primary" data-a="add">บันทึกรายชื่อ</button></div>`;
    box.onclose=()=>box.remove();
    box.onclick=async e=>{
      const a=e.target.dataset.a;if(!a)return;
      if(a==='close')return box.close();
      if(a==='csv')return exportCsv(d);
      const date=box.querySelector('input').value,have=new Set(list.map(x=>x.name));
      const names=[...new Set(box.querySelector('textarea').value.split('\n').map(x=>x.trim()).filter(Boolean))].filter(x=>!have.has(x));
      if(!names.length||!date)return alert('กรุณาใส่ชื่อใหม่และวันที่');
      e.target.disabled=true;
      try{
        await saveDoc({...d,ack:[...(d.ack||[]),...names.map(name=>({revision:rev(d),name,date}))]});
        docs=await allDocs();box.close();render();open(id);
      }catch(err){alert('บันทึกไม่สำเร็จ: '+err.message);e.target.disabled=false;}
    };
    document.body.append(box);box.showModal();
  }
  // รับทราบหลายเอกสารพร้อมกัน จากรายการที่ติ๊กเลือก
  function openBulk(){
    const ids=new Set(picked().map(x=>x.value)),all=docs.filter(d=>ids.has(d.id)),chosen=all.filter(d=>d.status==='Active');
    if(!chosen.length)return alert('กรุณาติ๊กเลือกเอกสารสถานะ Active');
    const box=document.createElement('dialog');box.className='approve bulk-ack';
    box.innerHTML=`<h3>รับทราบ ${chosen.length} เอกสาร</h3>${all.length>chosen.length?`<p class="notice">ข้าม ${all.length-chosen.length} เอกสารที่ไม่ใช่ Active</p>`:''}
      <ul>${chosen.map(d=>`<li>${esc(d.code)} Rev. ${esc(rev(d))}</li>`).join('')}</ul>
      <div class="field"><label>รายชื่อ (บรรทัดละ 1 คน)<textarea rows="5"></textarea></label></div>
      <div class="field"><label>วันที่รับทราบ<input type="date" value="${new Date().toLocaleDateString('en-CA')}"></label></div>
      <div class="toolbar"><button class="btn" data-a="close">ปิด</button><button class="btn primary" data-a="add">บันทึกทั้งหมด</button></div>`;
    box.onclose=()=>box.remove();
    box.onclick=async e=>{
      const a=e.target.dataset.a;if(!a)return;
      if(a==='close')return box.close();
      const date=box.querySelector('input').value;
      const names=[...new Set(box.querySelector('textarea').value.split('\n').map(x=>x.trim()).filter(Boolean))];
      if(!names.length||!date)return alert('กรุณาใส่ชื่อและวันที่');
      e.target.disabled=true;
      let done=0;
      try{
        for(const d of chosen){
          const have=new Set(current(d).map(x=>x.name)),add=names.filter(x=>!have.has(x));
          if(add.length)await saveDoc({...d,ack:[...(d.ack||[]),...add.map(name=>({revision:rev(d),name,date}))]});
          done++;
        }
        alert(`บันทึกแล้ว ${done} เอกสาร`);
      }catch(err){alert(`บันทึกได้ ${done}/${chosen.length} เอกสาร: ${err.message}`);}
      docs=await allDocs();box.close();render();
    };
    document.body.append(box);box.showModal();
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-ack]');if(!b)return;e.preventDefault();e.stopPropagation();open(b.dataset.ack);},true);
  new MutationObserver(()=>{
    const bar=document.querySelector('#bulk-delete')?.closest('.toolbar');
    if(bar&&!bar.querySelector('#bulk-ack')){
      const b=document.createElement('button');b.className='btn';b.id='bulk-ack';b.textContent='รับทราบที่เลือก';b.onclick=openBulk;bar.prepend(b);
    }
    document.querySelectorAll('#content tr [data-edit]').forEach(edit=>{
      const cell=edit.parentElement,d=docs.find(x=>x.id===edit.dataset.edit);
      if(!d||d.status!=='Active'||cell.querySelector('[data-ack]'))return;
      const b=document.createElement('button');b.className='btn';b.dataset.ack=d.id;b.textContent=`รับทราบ ${current(d).length}`;
      cell.append(b);
    });
  }).observe(document.querySelector('#content'),{childList:true,subtree:true});
})();
