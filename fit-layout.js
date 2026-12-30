/* Responsive records: preserve table cells, row actions, and data handlers.
   Fit the available content width, not the device/viewport width. */
(function () {
  'use strict';
  const fields = {
    'เลือก':'pick', 'document no.':'code', 'document no':'code', 'รหัส':'code', 'รหัสเอกสาร':'code',
    'language':'lang', 'ภาษา':'lang', 'document title':'title', 'ชื่อเอกสาร':'title',
    'type':'type', 'document type':'type', 'ประเภท':'type', 'ประเภทเอกสาร':'type',
    'department(s)':'dep', 'department':'dep', 'แผนก':'dep', 'rev.':'rev', 'revision':'rev',
    'current revision':'rev', 'archived revisions':'archived', 'status':'status', 'สถานะ':'status',
    'effective date':'date', 'last updated':'date', 'วันบังคับใช้':'date', 'deleted at':'date',
    'ลบเมื่อ':'date', 'จัดการ':'actions', 'ไฟล์แนบ':'file', 'ผลตรวจสอบ':'result',
    'สิ่งที่ขาด / ต้องแก้':'result', 'รวม':'number', 'active':'number', 'review':'number',
    'draft':'number', 'obsolete':'number', 'รับทราบ (คน)':'number'
  };
  const weights = {pick:40, code:116, lang:68, title:200, type:155, dep:86, rev:55,
    archived:87, status:80, date:100, actions:118, file:150, result:135, number:60, other:108};
  const normalize = s => String(s || '').trim().toLowerCase().replace(/\s+/g,' ');
  function field(label) { return fields[normalize(label)] || (normalize(label) ? 'other' : 'actions'); }
  function layout(headers, width, bulk=false) {
    const sizes = headers.map(h=>weights[field(h)]);
    const sum = sizes.reduce((a,b)=>a+b,0) || 1;
    return {records:bulk || width < Math.max(760,sum),
      columns: width >= 1040 ? 5 : width >= 760 ? 4 : width >= 510 ? 3 : width >= 300 ? 2 : 1,
      widths:sizes.map(w=>100*w/sum)};
  }
  // Match old nine-cell bulk rows if cached HTML/JS was loaded during an upgrade.
  function cellLabel(headers, length, index, bulk, span) {
    if(span>1) return '';
    const shift=bulk && headers.length===10 && length===9 && normalize(headers[7])==='effective date' && index>=7;
    return headers[index+(shift?1:0)] || 'จัดการ';
  }
  if(typeof module==='object' && module.exports) {
    module.exports={layout,field,cellLabel}; return;
  }
  const root=document.querySelector('#content');
  if(!root)return;
  const tracked=new Map();
  let frame=0, scanNeeded=false;
  // Add a normal wrapping value below wide editable controls in the bulk
  // preview. Do not mirror or modify the actual editable value.
  function showValue(control) {
    const key=control.dataset.key;
    if(!['code','title','type','department'].includes(key))return;
    const cell=control.closest('td');
    if(!cell)return;
    const value=control.tagName==='SELECT' ? control.selectedOptions[0]?.textContent || '' : control.value;
    let full=cell.querySelector('.fit-control-value');
    if(!full) {
      full=document.createElement('span');
      full.className='fit-control-value';
      full.setAttribute('aria-hidden','true');
      control.after(full);
    }
    full.hidden=value.length<24;
    if(full.textContent!==value)full.textContent=value;
  }
  function scan() {
    const seen=new Set();
    root.querySelectorAll('.table-wrap > table').forEach(table=>{
      const head=table.tHead?.rows[0];
      if(!head || !head.cells.length)return;
      const wrap=table.parentElement;
      const headers=Array.from(head.cells,h=>h.textContent.trim());
      const bulk=!!table.querySelector('#bulk-preview');
      seen.add(wrap);
      const old=tracked.get(wrap);
      if(!old)resize?.observe(wrap);
      tracked.set(wrap,{table,headers,head,bulk});
      wrap.classList.add('fit-wrap');
      table.classList.add('fit-table');
      table.classList.toggle('fit-bulk',bulk);
      Array.from(table.tBodies).forEach(body=>Array.from(body.rows).forEach(row=>{
        const cells=Array.from(row.cells);
        cells.forEach((cell,i)=>{
          const label=cellLabel(headers,cells.length,i,bulk,cell.colSpan);
          const key=cell.colSpan>1?'empty':cell.querySelector('.pick')?'pick':field(label);
          cell.dataset.fitLabel=label;
          cell.dataset.fitField=key;
        });
      }));
      if(bulk)table.querySelectorAll('input[data-key],select[data-key]').forEach(showValue);
    });
    for(const wrap of tracked.keys()) {
      if(!seen.has(wrap)){resize?.unobserve(wrap);tracked.delete(wrap);}
    }
  }
  function update() {
    frame=0;
    if(scanNeeded){scanNeeded=false;scan();}
    tracked.forEach(({head,headers,bulk},wrap)=>{
      const width=wrap.getBoundingClientRect().width;
      if(!width)return;
      const plan=layout(headers,width,bulk);
      wrap.classList.toggle('fit-records',plan.records);
      wrap.style.setProperty('--fit-card-cols',String(plan.columns));
      Array.from(head.cells).forEach((h,i)=>h.style.setProperty('--fit-column-width',plan.widths[i]+'%'));
    });
  }
  function schedule(scan=false) {
    if(scan)scanNeeded=true;
    if(!frame)frame=requestAnimationFrame(update);
  }
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>schedule()):null;
  new MutationObserver(()=>schedule(true)).observe(root,{childList:true,subtree:true});
  window.addEventListener('resize',()=>schedule(),{passive:true});
  root.addEventListener('input',e=>{if(e.target.matches('#bulk-preview [data-key]'))showValue(e.target);});
  root.addEventListener('change',e=>{if(e.target.matches('#bulk-preview [data-key]'))showValue(e.target);});
  schedule(true);
})();
