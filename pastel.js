/* Presentation layer for the existing browser-only application.
   No storage key, schema, save/restore, duplicate, approval or attachment logic is replaced. */
(()=>{
'use strict';
const root=document.querySelector('#content');
const paths={
 home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
 file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6m-6 4h6"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
 history:'<path d="M3 12a9 9 0 1 1 2.6 6.4M3 4v8h8M12 7v5l3 2"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M2 21v-3c0-5 14-5 14 0v3M16 5a3 3 0 0 1 0 6m2 3c3 1 4 2 4 5v2"/>',
 report:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
 backup:'<path d="M5 4h14l3 12v4H2v-4zM2 16h20m-13 2h6"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 1-1 1-1 2m0 3h.01"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
 book:'<path d="M12 5c-4-3-7-2-10-1v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-6-2-10 1zM12 5v16"/>',
 wrench:'<path d="M15 3a5 5 0 0 0-5 7L3 17l4 4 7-7a5 5 0 0 0 7-5l-4 3-4-4z"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 clipboard:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6m-6 4h6"/>',
 folder:'<path d="M3 6h7l2 3h9v11H3z"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 14v7h18v-7"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
 chart:'<path d="M12 3v9h9a9 9 0 1 1-9-9zM15 2a8 8 0 0 1 7 7h-7z"/>',
 arrow:'<path d="m9 5 7 7-7 7"/>'
};
const icon=(name,big=false)=>'<svg aria-hidden="true" class="icon'+(big?' big':'')+'" viewBox="0 0 24 24">'+(paths[name]||paths.file)+'</svg>';
const bunny='<img src="bunny.svg" alt="" aria-hidden="true" style="width:100%;height:100%;object-fit:contain">';
document.querySelector('.brand-mark').innerHTML=bunny;
const navs={dashboard:['home','Dashboard','ภาพรวมระบบ'],documents:['file','Document Center','ทะเบียนเอกสาร'],categories:['layers','Document Categories','ประเภทเอกสาร'],revision:['history','Revision Control','ประวัติการแก้ไข'],departments:['users','Departments','แผนก'],report:['report','Audit Report','รายงานตรวจติดตาม'],backup:['backup','Backup & Restore','สำรองและกู้คืน'],help:['help','Help & Guide','คู่มือใช้งาน']};
document.querySelectorAll('.nav').forEach(b=>{
 const [sym,title,sub]=navs[b.dataset.page]||['file',b.textContent.trim(),''];
 b.innerHTML='<span>'+icon(sym)+'</span><div class="nav-copy">'+esc(title)+'<small>'+esc(sub)+'</small></div>';
 b.title=title+' · '+sub;b.setAttribute('aria-label',title);
});
const toggle=document.querySelector('#nav-toggle'),scrim=document.createElement('button'),mobile=matchMedia('(max-width:760px)');
toggle.innerHTML=icon('menu');scrim.className='nav-scrim';scrim.setAttribute('aria-label','ปิดเมนู');document.body.append(scrim);
function syncNav(){toggle.setAttribute('aria-expanded',String(mobile.matches?document.body.classList.contains('nav-open'):!document.body.classList.contains('nav-collapsed')));}
function closeNav(){document.body.classList.remove('nav-open');syncNav();}
toggle.onclick=()=>{document.body.classList.toggle(mobile.matches?'nav-open':'nav-collapsed');syncNav();};
scrim.onclick=closeNav;mobile.addEventListener('change',closeNav);document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNav();});syncNav();
const pageFor={'Dashboard':'dashboard','Document Center':'documents','Document Categories':'categories','Revision Control':'revision','Departments':'departments','Audit Report':'report','Backup & Restore':'backup','คู่มือใช้งาน':'help','Bulk Upload':'documents','Add Document':'documents','Edit Document':'documents'};
const oldShell=shell;
shell=function(title,html){
 oldShell(title,html);
 const page=pageFor[title]||currentPage;
 root.dataset.screen=page;root.dataset.title=title;
 document.querySelector('#breadcrumb').textContent=(['backup','help','report'].includes(page)?'System':'Workspace')+' / '+title;
 document.querySelectorAll('.nav').forEach(b=>{const on=b.dataset.page===page;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 closeNav();
};
const oldDownload=download;
let toastTimer;
download=function(blob,name){
 const result=oldDownload(blob,name);
 let toast=document.querySelector('.toast');
 if(!toast){toast=document.createElement('div');toast.className='toast';toast.setAttribute('role','status');document.body.append(toast);}
 toast.textContent='เริ่มส่งออกไฟล์: '+name;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.remove(),4500);
 return result;
};
const colors=['#b69bdc','#e9abc8','#92cdb5','#9fc7e7','#f0d18a','#cfacd4','#bdc6d9'];
const typeCode=t=>String(t||'').match(/\(([A-Z]+)\)$/)?.[1]||String(t||'—');
const displayType=t=>typeCode(t)==='SP'?'เอกสารสนับสนุน / Support Doc (SP)':t;
const needAction=d=>d.status!=='Obsolete'&&(!TomsShareFiles.has(d)||!d.effectiveDate||d.status!=='Active');
const hasHistory=d=>(d.revisionHistory||[]).length>0;
// Retain existing filters and export, add optional filters without changing source records.
const oldFind=findDocs;
findDocs=function(){return oldFind().filter(d=>(!F.rev||String(d.revision||'00')===F.rev)&&(!F.date||d.effectiveDate===F.date)&&(!F.scope||(F.scope==='history'?hasHistory(d):F.scope==='action'?needAction(d):true)));};
function filtered(extra){F={...EMPTY,...extra};go('documents');}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-open-docs],[data-type-filter],[data-department-filter],[data-pastel-scope]');
 if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(b.hasAttribute('data-open-docs')){const v=b.dataset.openDocs;filtered({status:v==='all'?'':v==='Draft'?'other':v});}
 else if(b.hasAttribute('data-type-filter'))filtered({type:b.dataset.typeFilter});
 else if(b.hasAttribute('data-department-filter'))filtered({dep:b.dataset.departmentFilter});
 else filtered({scope:b.dataset.pastelScope});
},true);
// Dashboard uses existing alerts and approval observer. Add data-derived bento charts.
const oldDash=renderDashboard;
renderDashboard=function(){
 oldDash();
 const hero=root.querySelector('.welcome');
 hero.innerHTML='<div class="hero-art">'+bunny+'</div><div><h2>TOMS ISO DIGITAL CENTER</h2><p>My QMR Workspace · ศูนย์กลางควบคุมเอกสาร</p><span class="welcome-tag">ISO 9001:2015 / ISO 45001:2018</span></div>';
 const grid=root.querySelector('.welcome~.grid'),cards=[...grid.children];
 const definitions=[['file','เอกสารทั้งหมด',docs.length,'รายการในทะเบียน'],['check','เอกสารใช้งาน',docs.filter(d=>d.status==='Active').length,'สถานะ Active'],['history','มีประวัติ Revision',docs.filter(hasHistory).length,'เอกสารที่มีฉบับเก่า'],['alert','ต้องดำเนินการ',docs.filter(needAction).length,'ไม่ Active / ขาดไฟล์หรือวันที่']];
 cards.forEach((card,i)=>{const [sym,label,value,desc]=definitions[i];card.innerHTML='<div class="stat-top">'+label+'<span class="stat-icon">'+icon(sym,true)+'</span></div><strong>'+value+'</strong><small>'+desc+'</small>';if(i>1){delete card.dataset.openDocs;card.dataset.pastelScope=i===2?'history':'action';}});
 const grouped=[...new Set([...TYPE_OPTIONS,...docs.map(d=>d.type||'')])].map((t,i)=>({t,n:docs.filter(d=>(d.type||'')===t).length,c:colors[i%colors.length]}));
 let total=0;const stops=grouped.filter(x=>x.n).map(x=>{const a=total;total+=x.n/(docs.length||1)*100;return x.c+' '+a+'% '+total+'%';});
 const gradient=stops.length?'conic-gradient('+stops.join(',')+')':'#eee7f5';
 const deps=[...new Set(docs.flatMap(getDepartments))].map(t=>({t,n:docs.filter(d=>getDepartments(d).includes(t)).length})).sort((a,b)=>b.n-a.n).slice(0,5);
 const recent=docs.filter(hasHistory).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||'')).slice(0,3);
 const box=document.createElement('div');box.className='bento';
 box.innerHTML='<section class="bento-card"><h3>'+icon('chart')+' เอกสารตามประเภท</h3><div class="distribution"><div class="donut" style="background:'+gradient+'" role="img" aria-label="เอกสารทั้งหมด '+docs.length+' รายการ"><div class="donut-center"><strong>'+docs.length+'</strong>เอกสาร</div></div><div class="legend">'+grouped.map(g=>'<button data-type-filter="'+esc(g.t)+'"><span class="legend-dot" style="background:'+g.c+'"></span>'+esc(typeCode(g.t))+'<strong>'+g.n+'</strong></button>').join('')+'</div></div></section>'+
 '<section class="bento-card"><h3>'+icon('alert')+' รายการที่ต้องตรวจสอบ</h3><div class="action-list"><button data-pastel-scope="action">'+icon('alert')+' ต้องดำเนินการ<strong>'+docs.filter(needAction).length+'</strong></button><button data-pastel-scope="history">'+icon('history')+' เอกสารที่มี Revision History<strong>'+docs.filter(hasHistory).length+'</strong></button><button data-go="report">'+icon('report')+' เปิด Audit Report'+icon('arrow')+'</button><button data-go="backup">'+icon('backup')+' สำรองข้อมูล'+icon('arrow')+'</button></div></section>'+
 '<section class="bento-card"><h3>'+icon('users')+' ภาพรวมแผนก</h3><div class="action-list">'+(deps.map(d=>'<button data-department-filter="'+esc(d.t)+'">'+icon('folder')+esc(d.t)+'<strong>'+d.n+' รายการ</strong></button>').join('')||'<p class="muted">ยังไม่มีข้อมูลแผนกในทะเบียน</p>')+'<button data-go="departments">ดูทุกแผนก'+icon('arrow')+'</button></div></section>'+
 '<section class="bento-card"><h3>'+icon('history')+' เอกสารที่มีประวัติล่าสุด</h3><div class="action-list">'+(recent.map(d=>'<button data-history="'+esc(d.id)+'">'+icon('file')+esc(d.code)+'<strong>Rev. '+esc(d.revision||'00')+'</strong></button>').join('')||'<p class="muted">ยังไม่มีประวัติ Revision</p>')+'<button data-go="revision">เปิด Revision Control'+icon('arrow')+'</button></div></section>';
 grid.after(box);
};
// Categories retain exact stored values in data attributes; labels only.
renderCategories=function(){
 const icons=['book','layers','wrench','folder','globe','clipboard'];
 const types=[...new Set([...TYPE_OPTIONS,...docs.map(d=>d.type).filter(Boolean)])];
 shell('Document Categories','<div class="section-head"><h2>ประเภทเอกสาร</h2><span class="muted">'+types.length+' ประเภท</span></div><div class="grid category-grid">'+types.map((t,i)=>{
 const x=DOCUMENT_TYPES.find(x=>x.code===typeCode(t));const code=typeCode(t);
 const en=code==='SP'?'Support Doc':x?.en||t,th=code==='SP'?'เอกสารสนับสนุน':x?.th||'';
 return '<button class="stat category clickable-card" data-type-filter="'+esc(t)+'"><span class="stat-icon">'+icon(icons[i%icons.length],true)+'</span><strong>'+esc(code)+'</strong><span class="category-name">'+esc(en)+'</span><small>'+esc(th)+'</small><span class="category-count">'+docs.filter(d=>d.type===t).length+' รายการ'+icon('arrow')+'</span></button>';
 }).join('')+'</div><div class="section-head"><h2>มาตรฐานที่เกี่ยวข้อง</h2></div><div class="grid"><div class="stat"><strong style="font-size:18px">ISO 9001:2015</strong><small>Quality Management System</small></div><div class="stat"><strong style="font-size:18px">ISO 45001:2018</strong><small>Occupational Health & Safety</small></div></div>');
};
renderDepartments=function(){
 const deps=[...new Set(['SF',...docs.flatMap(getDepartments)])].sort();
 shell('Departments','<div class="section-head"><h2>แผนกที่เกี่ยวข้อง</h2><span class="muted">'+deps.length+' แผนก</span></div><input class="search help-search" id="dep-search" placeholder="ค้นหารหัสแผนก" aria-label="ค้นหารหัสแผนก"><div class="grid category-grid">'+deps.map((d,i)=>'<button class="stat category clickable-card" data-department-filter="'+esc(d)+'"><span class="stat-icon">'+icon(['users','folder','clipboard','wrench','report','book'][i%6],true)+'</span><strong>'+esc(d)+'</strong><span class="category-name">Department</span><span class="category-count">'+docs.filter(x=>getDepartments(x).includes(d)).length+' เอกสาร'+icon('arrow')+'</span></button>').join('')+'</div><p class="muted">เอกสารหนึ่งรายการสามารถอยู่ได้หลายแผนก โดยระบุรหัสคั่นด้วย ; ในทะเบียนเอกสาร</p>');
 document.querySelector('#dep-search').oninput=e=>root.querySelectorAll('[data-department-filter]').forEach(b=>b.hidden=!b.dataset.departmentFilter.toLowerCase().includes(e.target.value.toLowerCase()));
};
// Pagination keeps all filtered rows mounted so existing bulk-selection semantics stay intact.
let page=1,perPage=50;
function paginate(reset=false){
 const body=root.querySelector('#doc-rows');if(!body)return;
 const rows=[...body.querySelectorAll('tr[data-view]')],panel=body.closest('.panel');
 if(!panel)return;
 let bar=panel.querySelector('.pagination');
 if(!bar){bar=document.createElement('div');bar.className='pagination no-print';
 bar.innerHTML='<span class="page-summary" aria-live="polite"></span><div class="page-controls"><label>แสดง <select aria-label="จำนวนต่อหน้า"><option>25</option><option>50</option><option>100</option><option value="0">ทั้งหมด</option></select></label><button class="btn" data-prev>‹ ก่อนหน้า</button><span class="page-number"></span><button class="btn" data-next>ถัดไป ›</button></div>';panel.append(bar);bar.querySelector('select').value=String(perPage);
 bar.querySelector('select').onchange=e=>{perPage=Number(e.target.value);page=1;paginate();};bar.querySelector('[data-prev]').onclick=()=>{page--;paginate();};bar.querySelector('[data-next]').onclick=()=>{page++;paginate();};
 }
 if(reset)page=1;
 const size=perPage||Math.max(1,rows.length),pages=Math.max(1,Math.ceil(rows.length/size));page=Math.max(1,Math.min(page,pages));
 const start=(page-1)*size,end=Math.min(start+size,rows.length);
 rows.forEach((r,i)=>r.hidden=i<start||i>=end);
 bar.querySelector('.page-summary').textContent=(rows.length?start+1:0)+'–'+end+' จาก '+rows.length+' รายการ · เลือกแล้ว '+picked().length+' (รวมทุกหน้า)';
 bar.querySelector('.page-number').textContent=page+' / '+pages;
 bar.querySelector('[data-prev]').disabled=page===1;bar.querySelector('[data-next]').disabled=page===pages;
}
const oldResults=showResults;showResults=function(){oldResults();paginate(true);};
const oldDocs=renderDocuments;renderDocuments=function(status){
 oldDocs(status);
 const filters=root.querySelector('.filters');if(!filters)return;
 const revs=[...new Set(docs.map(d=>String(d.revision||'00')))].sort();
 const revision=document.createElement('select');revision.setAttribute('aria-label','Revision');revision.innerHTML='<option value="">ทุก Revision</option>'+revs.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');revision.value=F.rev||'';revision.oninput=()=>{F.rev=revision.value;showResults();};filters.insertBefore(revision,filters.lastElementChild);
 const date=document.createElement('label');date.className='date-filter';date.innerHTML='Effective date <input type="date" aria-label="Effective date">';date.firstElementChild.value=F.date||'';date.firstElementChild.oninput=e=>{F.date=e.target.value;showResults();};filters.insertBefore(date,filters.lastElementChild);
 if(F.scope){const scope=document.createElement('button');scope.className='btn';scope.textContent=(F.scope==='history'?'มี Revision History':'ต้องดำเนินการ')+' ×';scope.onclick=()=>{delete F.scope;renderDocuments();};filters.append(scope);}
 paginate(true);
};
root.addEventListener('change',e=>{if(e.target.matches('.pick'))paginate();});
root.addEventListener('click',e=>{if(e.target.closest('.toolbar'))queueMicrotask(()=>{if(root.querySelector('#doc-rows'))paginate();});});
const oldRevision=renderRevision;renderRevision=function(){oldRevision();const s=document.createElement('input');s.type='search';s.className='search help-search';s.placeholder='ค้นหารหัส / ชื่อเอกสาร / Revision';s.setAttribute('aria-label','ค้นหา Revision');root.querySelector('.panel').before(s);s.oninput=()=>{const q=s.value.toLowerCase();root.querySelectorAll('tbody tr').forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(q));};};
const oldReport=renderReport;renderReport=function(){oldReport();const list=docs.filter(d=>!reportDep||getDepartments(d).includes(reportDep));const box=document.createElement('div');box.className='grid no-print';box.innerHTML=[['เอกสารทั้งหมด',list.length,'file'],['Active',list.filter(d=>d.status==='Active').length,'check'],['มีประวัติ Revision',list.filter(hasHistory).length,'history'],['ต้องตรวจสอบ',list.filter(d=>d.status!=='Obsolete'&&(!TomsShareFiles.has(d)||!d.effectiveDate)).length,'alert']].map(([label,n,sym])=>'<div class="stat"><div class="stat-top">'+label+'<span class="stat-icon">'+icon(sym)+'</span></div><strong>'+n+'</strong></div>').join('');root.querySelector('.section-head').after(box);};
const oldBackup=renderBackup;renderBackup=function(){
 const result=oldBackup();const panel=root.querySelector('[data-action=export]')?.closest('.panel');if(!panel)return result;
 const out=panel.querySelector('[data-action=export]'),imp=panel.querySelector('[data-action=import]');const wrap=document.createElement('div');wrap.className='backup-actions';
 wrap.innerHTML='<div class="backup-card">'+icon('backup')+'<h3>Export Backup</h3><p>สำรองทะเบียน พาธไฟล์บน N: และประวัติ Revision</p></div><div class="backup-card">'+icon('upload')+'<h3>Import Backup</h3><p>ตรวจสอบและนำเข้าไฟล์สำรอง JSON</p></div><div class="backup-card">'+icon('trash')+'<h3>Recoverable Trash</h3><p>กู้คืนรายการที่ลบจากทะเบียน</p><button class="btn" id="jump-trash">ดูถังขยะ</button></div>';
 wrap.children[0].append(out);wrap.children[1].append(imp);panel.before(wrap);panel.querySelector('.quick')?.remove();root.querySelector('#jump-trash').onclick=()=>{const h=[...root.querySelectorAll('h2')].find(x=>x.textContent.startsWith('ถังขยะ'));h?.scrollIntoView({block:'start'});};
 return result;
};
const oldHelp=renderHelp;renderHelp=function(){
 oldHelp();const finder=document.createElement('input');finder.className='search help-search no-print';finder.type='search';finder.placeholder='ค้นหาหัวข้อคู่มือ…';finder.setAttribute('aria-label','ค้นหาคู่มือ');root.querySelector('.section-head').after(finder);
 root.querySelectorAll('.guide').forEach(p=>{const d=document.createElement('details');d.className='panel guide';d.innerHTML='<summary>'+icon('book')+' '+esc(p.querySelector('h3').textContent)+'</summary>';d.append(p.querySelector('ol'));p.replaceWith(d);});
 const newer=root.querySelector('.new-help')?.nextElementSibling;if(newer)newer.querySelectorAll('.pending-row').forEach(p=>{const d=document.createElement('details');d.className='panel guide';const b=p.querySelector('b');d.innerHTML='<summary>'+icon('help')+' '+esc(b.textContent)+'</summary>';const desc=p.querySelector('span');b.remove();d.append(desc);desc.style.display='block';desc.style.padding='0 18px 14px';p.replaceWith(d);});
 finder.oninput=()=>{const q=finder.value.toLowerCase();root.querySelectorAll('.guide').forEach(d=>d.hidden=!d.textContent.toLowerCase().includes(q));};
 root.querySelector('#print').addEventListener('click',()=>root.querySelectorAll('details.guide').forEach(d=>d.open=true),true);
};
const oldForm=addForm;addForm=function(...args){
 oldForm(...args);const form=root.querySelector('#doc-form');if(!form)return;
 for(const [name,title,sym] of [['code','Document Information','file'],['departments','Classification','layers'],['revision','Revision Information','history'],['attachment','Attachment','upload']]){
  const field=form.elements[name]?.closest('.field');if(!field)continue;const heading=document.createElement('div');heading.className='form-section';heading.innerHTML=icon(sym)+' '+title;field.before(heading);
 }
 // Move revision-related fields into one group; values, names and handlers remain unchanged.
 const classification=form.elements.departments.closest('.field'),lang=form.elements.language.closest('.field');
 classification.after(lang);
 const attach=form.elements.attachment;const box=attach.closest('.field');
 enableDrop(box,attach);const filename=document.createElement('p');filename.className='muted';box.append(filename);attach.addEventListener('change',()=>filename.textContent=attach.files[0]?attach.files[0].name+' · '+Math.ceil(attach.files[0].size/1024)+' KB':'');
};
// Existing two-method workflow, with actual progress based on draft rows.
function enableDrop(box,input){
 box.addEventListener('dragover',e=>{e.preventDefault();box.classList.add('drop-active');});
 box.addEventListener('dragleave',()=>box.classList.remove('drop-active'));
 box.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();box.classList.remove('drop-active');const files=e.dataTransfer.files;if(!files.length)return;const dt=new DataTransfer();[...files].slice(0,input.multiple?files.length:1).forEach(f=>dt.items.add(f));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));});
}
const oldBulk=renderBulk;renderBulk=function(){
 oldBulk();const steps=document.createElement('div');steps.className='bulk-steps';steps.innerHTML=['เลือกไฟล์','ทะเบียน Excel/CSV (ถ้ามี)','จับคู่ข้อมูล','ตรวจสอบรายการ','ยืนยันนำเข้า'].map((s,i)=>'<span><b>'+(i+1)+'</b>'+s+'</span>').join('');root.querySelector('.grid').before(steps);
 root.querySelectorAll('.grid>.panel').forEach(p=>{p.classList.add('bulk-file');const x=p.querySelector('.stat-icon');if(x)x.innerHTML=icon('upload',true);p.querySelectorAll('input[type=file]').forEach(input=>enableDrop(input.closest('.field')||p,input));});
 const update=()=>{const count=bulkRows.length;const selected=[...root.querySelectorAll('input[type=file]')].some(i=>i.files.length);[...steps.children].forEach((s,i)=>{s.classList.toggle('done',count?i<3:selected&&i===0);s.classList.toggle('active',count?i===3:selected?i===2:i===0);});};
 root.querySelectorAll('input[type=file]').forEach(i=>i.addEventListener('change',update));new MutationObserver(update).observe(root.querySelector('#bulk-preview'),{childList:true,subtree:true});update();
};
// Keep old option values intact (important: docKey includes exact normalized type).
function polish(){
 root.querySelectorAll('select[name=type],select[data-f=type],select[data-key=type]').forEach(s=>[...s.options].forEach(o=>{if(typeCode(o.value)==='SP'&&o.textContent!==displayType(o.value)){const v=o.value;o.value=v;o.textContent=displayType(v);}}));
 root.querySelectorAll('.doc-table tbody tr[data-view]').forEach(r=>{
  const heads=[...r.closest('table').tHead.rows[0].cells].map(h=>h.textContent.trim());
  ['Language','Type','Rev.'].forEach(h=>{const cell=r.cells[heads.indexOf(h)];if(!cell||cell.querySelector('.cell-pill'))return;const txt=cell.textContent.trim();const pill=document.createElement('span');pill.className='cell-pill '+(h==='Language'?'lang':h==='Rev.'?'rev':'');pill.textContent=h==='Type'?displayType(cell.title||txt):txt;if(h==='Type'&&typeCode(txt)==='SP'){pill.title='Support Doc (SP)';cell.title='Support Doc (SP)';}cell.replaceChildren(pill);});
 });
 root.querySelectorAll('.toolbar button').forEach(b=>{if(b.textContent.includes('เลือกทั้งหมด')&&!b.title){b.title='เลือกเอกสารที่ตรงตัวกรองทั้งหมด รวมทุกหน้า';}});
 if(root.dataset.screen==='report')root.querySelectorAll('table').forEach(t=>{
 const headers=[...t.tHead?.rows[0]?.cells||[]].map(h=>h.textContent.trim()),idx=headers.indexOf('สถานะ');if(idx<0)return;
 t.querySelectorAll('tbody tr').forEach(r=>{const c=r.cells[idx];if(!c||c.querySelector('.badge'))return;const v=c.textContent.trim();if(['Active','Draft','Review','Obsolete'].includes(v))c.innerHTML=statusBadge(v);});
 });
 if(root.dataset.screen==='backup'){
 const h=[...root.querySelectorAll('h2')].find(x=>x.textContent.startsWith('ถังขยะ')),jump=root.querySelector('#jump-trash');
 if(h&&jump&&jump.textContent!==('ดู'+h.textContent))jump.textContent='ดู'+h.textContent;
 }
 if(root.querySelector('#doc-rows')){const bar=root.querySelector('.page-summary');if(bar){const text=bar.textContent.replace(/เลือกแล้ว \d+/,'เลือกแล้ว '+picked().length);if(text!==bar.textContent)bar.textContent=text;}}
}
let scheduled=false;
new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;polish();});}}).observe(root,{childList:true,subtree:true});
})();
