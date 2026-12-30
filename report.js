// Keep the per-revision acknowledgement totals on the QMR audit report.
(()=>{
  const base=renderReport;
  renderReport=function(){
    base();
    const list=docs.filter(d=>d.status!=='Obsolete'&&(!reportDep||getDepartments(d).includes(reportDep)));
    const rows=list.map(d=>{
      const rev=String(d.revision||'00');
      return [d.code,rev,(d.ack||[]).filter(x=>x.revision===rev).length];
    });
    document.querySelector('#content').insertAdjacentHTML('beforeend',`<h3>การรับทราบฉบับปัจจุบัน</h3><div class="panel"><div class="table-wrap"><table><thead><tr><th>รหัส</th><th>Rev.</th><th>รับทราบ (คน)</th></tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="3">ไม่มีรายการ</td></tr>'}</tbody></table></div></div>`);
  };
})();
