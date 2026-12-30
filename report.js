// เพิ่มตารางอนุมัติและการรับทราบท้าย Audit Report (รวมในฉบับพิมพ์)
(()=>{
  const base=renderReport;
  renderReport=function(){
    base();
    const list=docs.filter(d=>d.status!=='Obsolete'&&(!reportDep||getDepartments(d).includes(reportDep))).sort((a,b)=>a.code.localeCompare(b.code));
    const rows=list.map(d=>{
      const rev=String(d.revision||'00'),a=d.approval?.revision===rev?d.approval:null;
      const changed=!!a?.steps.length&&a.file!==`${d.fileName||''}|${d.attachment?.size??d.attachment?.byteLength??0}`;
      const sign=i=>{const s=a?.steps[i];return changed?'ต้องลงชื่อใหม่':s?`${s.name} (${fmtDate(s.date)})`:'—';};
      return [d.code,rev,sign(0),sign(1),sign(2),(d.ack||[]).filter(x=>x.revision===rev).length];
    });
    const heads=['รหัส','Rev.','จัดทำ','ทบทวน','อนุมัติ','รับทราบ (คน)'];
    document.querySelector('#content').insertAdjacentHTML('beforeend',`<h3 class="approval-report">การอนุมัติและการรับทราบ</h3><div class="panel"><div class="table-wrap"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="6">ไม่มีรายการ</td></tr>'}</tbody></table></div></div>`);
  };
})();
