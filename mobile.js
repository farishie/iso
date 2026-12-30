/* TOMS Mobile Workspace presentation layer; uses the original DOM/control handlers.
   No data storage, backup, navigation routes, records or approval logic changed. */
(()=>{
'use strict';
const root=document.querySelector('#content');
const sidebar=document.querySelector('#workspace-nav');
const menuToggle=document.querySelector('#nav-toggle');
const breakpoint=matchMedia('(max-width:760px)');
const glyphs={
  home:'<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
  files:'<path d="M6 3h8l4 4v14H6zM14 3v5h5M9 12h6m-6 4h6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  history:'<path d="M3 12a9 9 0 1 1 2.6 6.4M3 4v8h8M12 7v5l3 2"/>',
  more:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  filter:'<path d="M4 6h16l-6 7v6l-4 2v-8z"/>',
  options:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  cards:'<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/>',
  table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M10 9v11"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  arrow:'<path d="m6 9 6 6 6-6"/>'
};
const icon=name=>'<svg class="mobile-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+glyphs[name]+'</svg>';
function button(cls,html){const b=document.createElement('button');b.type='button';b.className=cls;b.innerHTML=html;return b;}
const bottom=document.createElement('nav');
bottom.className='mobile-nav no-print';
bottom.setAttribute('aria-label','เมนูทางลัดบนมือถือ');
bottom.innerHTML=[
 ['home','หน้าแรก','dashboard'],
 ['files','เอกสาร','documents'],
 ['plus','เพิ่ม',null],
 ['history','Revision','revision'],
 ['more','เมนู',null]
].map(([sym,label,page])=>'<button type="button" class="mobile-nav-item '+(sym==='plus'?'mobile-nav-add':'')+'" '+(page?'data-page="'+page+'"':sym==='plus'?'data-action="add"':'data-mobile-menu aria-controls="workspace-nav" aria-expanded="false"')+' aria-label="'+(sym==='plus'?'เพิ่มเอกสาร':label)+'"><span class="mobile-nav-glyph">'+icon(sym)+'</span><span>'+label+'</span></button>').join('');
document.body.append(bottom);
const more=bottom.querySelector('[data-mobile-menu]');
more.onclick=()=>menuToggle.click();
const close=button('mobile-drawer-close',icon('close'));close.setAttribute('aria-label','ปิดเมนู');
sidebar.prepend(close);
close.onclick=()=>{if(document.body.classList.contains('nav-open'))menuToggle.click();more.focus();};

const search=document.querySelector('.top-search');
const searchToggle=button('mobile-search-toggle',icon('search'));
searchToggle.setAttribute('aria-label','ค้นหาเอกสาร');
searchToggle.setAttribute('aria-expanded','false');
if(search){
 search.id=search.id||'mobile-global-search';
 searchToggle.setAttribute('aria-controls',search.id);
 document.querySelector('.top-actions').prepend(searchToggle);
 searchToggle.onclick=()=>{
  const open=document.body.classList.toggle('mobile-search-open');
  searchToggle.setAttribute('aria-expanded',String(open));
  if(open)search.focus();else search.blur();
 };
 search.addEventListener('keydown',e=>{if(e.key==='Escape'){closeSearch();searchToggle.focus();}else if(e.key==='Enter'&&!e.isComposing)closeSearch();});
}
function closeSearch(){document.body.classList.remove('mobile-search-open');searchToggle.setAttribute('aria-expanded','false');}
function syncDrawer(){
 const open=breakpoint.matches&&document.body.classList.contains('nav-open');
 more.setAttribute('aria-expanded',String(open));
 // Off-canvas navigation must not be reachable by keyboard while closed.
 sidebar.inert=breakpoint.matches&&!open;
 if(breakpoint.matches&&!open)sidebar.setAttribute('aria-hidden','true');else sidebar.removeAttribute('aria-hidden');
}
new MutationObserver(syncDrawer).observe(document.body,{attributes:true,attributeFilter:['class']});
const mediaChange=()=>{closeSearch();syncDrawer();};
if(breakpoint.addEventListener)breakpoint.addEventListener('change',mediaChange);else breakpoint.addListener(mediaChange);
syncDrawer();

let currentScreen='',currentTitle='',cardMode='cards',filtersOpen=false,toolsOpen=false;
const allText=x=>String(x||'').trim();
const normalized=x=>allText(x).toLowerCase().replace(/\s+/g,' ');
const keys={
 'เลือก':'pick','document no.':'code','document no':'code','รหัสเอกสาร':'code','language':'lang',
 'document title':'title','ชื่อเอกสาร':'title','type':'type','document type':'type',
 'department(s)':'dep','department':'dep','rev.':'rev','revision':'rev',
 'current revision':'rev','archived revisions':'archived','status':'status','สถานะ':'status',
 'effective date':'effective','last updated':'updated','จัดการ':'actions','ไฟล์แนบ':'file','ผลตรวจสอบ':'result'
};
function fieldKey(label,cell){
 if(cell.querySelector('.pick'))return 'pick';
 if(cell.querySelector('button[data-view],button[data-edit],button[data-history],button[data-restore]'))return 'actions';
 return keys[normalized(label)]||'other';
}
function enhanceTable(t,kind){
 if(!t.tHead||!t.tHead.rows.length)return;
 t.classList.add('mobile-adapt-table','mobile-'+kind+'-table');
 const headers=[...t.tHead.rows[0].cells].map(h=>allText(h.textContent));
 t.querySelectorAll('tbody tr').forEach(row=>{
  const cells=[...row.cells];
  cells.forEach((cell,i)=>{
   // Empty rows keep the original message, not artificial column labels.
   // This version's Bulk preview has an Effective Date header but no editable
   // date cell in its legacy nine-cell rows. Match the actual file/result
   // cells without inventing a new field or changing the import process.
   const shifted=kind==='bulk'&&headers.length===10&&cells.length===9&&normalized(headers[7])==='effective date'&&i>=7;
   const label=cell.colSpan>1?'':headers[shifted?i+1:i]||'';
   const key=cell.colSpan>1?'empty':fieldKey(label,cell);
   cell.dataset.mobileField=key;
   cell.dataset.mobileLabel=label;
   if(key==='pick'&&!cell.dataset.mobilePickTarget){
    cell.dataset.mobilePickTarget='1';
    cell.addEventListener('click',e=>{
     // Padding of the checkbox cell is an additional touch target on cards.
     if(breakpoint.matches&&!t.closest('.mobile-table-mode')&&e.target===cell){e.preventDefault();cell.querySelector('.pick')?.click();}
    });
   }
  });
 });
}
function configureCards(){
 root.querySelectorAll('.table-wrap table').forEach(t=>{
  const isBulk=!!t.querySelector('#bulk-preview');
  const isDocs=!!t.querySelector('tbody#doc-rows');
  const headers=[...t.tHead?.rows[0]?.cells||[]].map(h=>normalized(h.textContent));
  const isRevision=currentScreen==='revision'&&headers.includes('current revision');
  const isDashboard=currentScreen==='dashboard'&&headers.includes('document no.');
  const isBackup=currentScreen==='backup'&&headers.includes('document no.');
  if(isBulk)enhanceTable(t,'bulk');
  else if(isDocs||isDashboard)enhanceTable(t,'doc');
  else if(isRevision)enhanceTable(t,'revision');
  else if(isBackup)enhanceTable(t,'record');
 });
}
function activeFilterCount(filters){
 return [...filters.querySelectorAll('select,input[type=date]')].filter(x=>x.value&&x.getAttribute('aria-label')!=='เรียงตาม').length+
  Number(!!filters.querySelector('button.btn:last-child')?.textContent.includes(' ×'));
}
function setText(el,text){if(el.textContent!==text)el.textContent=text;}
function configureDocTools(){
 const rows=root.querySelector('#doc-rows');if(!rows)return;
 const wrap=rows.closest('.table-wrap');if(!wrap)return;
 const panel=wrap.closest('.panel');
 if(!panel.querySelector('.mobile-display-switch')){
  const switcher=document.createElement('div');
  switcher.className='mobile-display-switch no-print';switcher.setAttribute('role','group');switcher.setAttribute('aria-label','รูปแบบรายการเอกสาร');
  switcher.innerHTML='<span>รูปแบบรายการ</span><div class="mobile-switch-buttons"><button type="button" data-mobile-mode="cards">'+icon('cards')+' การ์ด</button><button type="button" data-mobile-mode="table">'+icon('table')+' ตาราง</button></div>';
  switcher.onclick=e=>{const b=e.target.closest('[data-mobile-mode]');if(!b)return;cardMode=b.dataset.mobileMode;updateSwitch();};
  panel.insertBefore(switcher,wrap);
 }
 function updateSwitch(){
  // CSS applies this state only under the mobile breakpoint.
  wrap.classList.toggle('mobile-table-mode',cardMode==='table');
  panel.querySelectorAll('[data-mobile-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mobileMode===cardMode)));
 }
 updateSwitch();
 const filters=root.querySelector('.filters');
 if(filters){
  filters.classList.add('mobile-filter-group');
  let f=filters.querySelector('.mobile-filter-toggle');
  if(!f){
   f=button('mobile-filter-toggle',icon('filter')+'<span>ตัวกรอง</span>'+icon('arrow'));
   filters.id=filters.id||'mobile-doc-filters';
   f.setAttribute('aria-controls',filters.id);
   const q=filters.querySelector('#q');
   if(q)q.after(f);else filters.prepend(f);
   f.onclick=()=>{filtersOpen=!filtersOpen;updateFilters();};
  }
  function updateFilters(){
   filters.classList.toggle('mobile-expanded',filtersOpen);
   f.setAttribute('aria-expanded',String(filtersOpen));
   const count=activeFilterCount(filters);
   setText(f.querySelector('span'),count?'ตัวกรอง ('+count+')':'ตัวกรอง');
  }
  updateFilters();
 }
 const toolbar=root.querySelector('.section-head .toolbar');
 if(toolbar){
  toolbar.classList.add('mobile-document-actions');
  let t=toolbar.querySelector('.mobile-tools-toggle');
  if(!t){
   t=button('mobile-tools-toggle',icon('options')+'<span>คำสั่งเพิ่มเติม</span>'+icon('arrow'));
   toolbar.id=toolbar.id||'mobile-document-actions';
   t.setAttribute('aria-controls',toolbar.id);
   toolbar.append(t);
   t.onclick=()=>{toolsOpen=!toolsOpen;updateTools();};
  }
  const selected=rows.querySelectorAll('.pick:checked').length;
  // Retain original buttons and selection scope. Selected bulk actions must stay accessible.
  function updateTools(){
   toolbar.classList.toggle('mobile-expanded',toolsOpen||selected>0);
   t.setAttribute('aria-expanded',String(toolsOpen||selected>0));
   setText(t.querySelector('span'),selected?'เลือกแล้ว '+selected+' รายการ':'คำสั่งเพิ่มเติม');
   t.disabled=selected>0;
   toolbar.querySelectorAll(':scope > button,:scope > details').forEach(el=>{
    const essential=el===t||el.matches('[data-action="add"],[data-go="bulk"]')||el.textContent.includes('เลือกทั้งหมด');
    el.classList.toggle('mobile-extra-command',!essential);
    if(el.tagName==='BUTTON'&&el.textContent.includes('เลือกทั้งหมด')&&!el.querySelector('.mobile-all-scope')){
     const scope=document.createElement('span');scope.className='mobile-all-scope';scope.textContent='ทุกหน้า';el.append(scope);
    }
   });
  }
  updateTools();
  // Keep the selection bar accessible even if the click only changes checkbox properties.
  if(!rows.dataset.mobileSelectionWatched){rows.dataset.mobileSelectionWatched='1';rows.addEventListener('change',()=>schedule());}
 }
}
function syncNav(){
 const section=root.dataset.screen||'dashboard',title=root.dataset.title||document.querySelector('#page-title')?.textContent||'Dashboard';
 const changed=section!==currentScreen||title!==currentTitle;
 if(changed){
  currentScreen=section;currentTitle=title;filtersOpen=false;toolsOpen=false;
  if(breakpoint.matches){closeSearch();window.scrollTo(0,0);}
 }
 bottom.querySelectorAll('.mobile-nav-item').forEach(b=>{
  let active=b.dataset.page===section;
  if(b.matches('[data-mobile-menu]'))active=!['dashboard','documents','revision'].includes(section);
  if(b.matches('[data-action=add]'))active=title==='Add Document';
  if(title==='Add Document'&&b.dataset.page==='documents')active=false;
  b.classList.toggle('active',active);
  if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 });
}
function sync(){
 syncNav();configureCards();configureDocTools();
}
let pending=false;
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;sync();});}
new MutationObserver(schedule).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-screen','data-title']});
root.addEventListener('change',schedule);
root.addEventListener('input',e=>{if(e.target.matches('select,input[type=date]'))schedule();});
root.addEventListener('click',e=>{
 if(e.target.closest('.toolbar'))schedule();
 if(breakpoint.matches&&e.target.closest('[data-prev],[data-next]')){
  requestAnimationFrame(()=>root.querySelector('.mobile-display-switch')?.scrollIntoView({block:'start'}));
 }
});
sync();
})();
