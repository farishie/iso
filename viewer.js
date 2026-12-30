// Read-only portal. Auth and page images never go into persistent client storage.
(()=>{
'use strict';
const H=IsoCatalog,$=s=>document.querySelector(s),form=$('#login form'),msg=$('#login-message'),notice=$('#portal-status');
const dep=$('#department'),lang=$('#language'),type=$('#doctype'),search=$('#filter'),catalog=$('.catalog');
const sort=$('#sort-by'),resume=$('#resume'),clear=$('#clear-shelf'),resetFind=$('#reset-find'),empty=$('#no-results');
const tabs=[...document.querySelectorAll('[data-shelf]')],more=$('#more'),tools=$('#toggle-filters');
let session=null,version=0,loading=false,rows=[],limit=40,expires,personal,tab='all',loadError='';
const make=(tag,cls,txt)=>{const n=document.createElement(tag);n.className=cls;n.textContent=txt;return n;};
const icons={
 star:'<path d="m12 2 3 6.4 7 .9-5.2 5 1.3 7-6.1-3.4-6.1 3.4 1.3-7-5.2-5 7-.9Z"/>',
 file:'<path d="M6 2.5h8l5 5v13A1.5 1.5 0 0 1 17.5 22h-11A1.5 1.5 0 0 1 5 20.5V4A1.5 1.5 0 0 1 6.5 2.5M14 3v5h5M9 12h6m-6 4h4"/>',
 read:'<path d="M12 5Q6 1 2 4v15q4-3 10 1 6-4 10-1V4q-4-3-10 1v15"/>',
 arrow:'<path d="m9 5 7 7-7 7"/>'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[k]+'</svg>';
function blank(){
  rows=[];catalog.replaceChildren();resume.hidden=clear.hidden=more.hidden=empty.hidden=true;
  resume.onclick=null;resume.replaceChildren();empty.textContent=notice.textContent=$('#memory-note').textContent='';
  tabs.forEach(t=>t.querySelector('b').textContent='0');
}
function reset(message=''){
  version++;clearTimeout(expires);session=personal=null;loading=false;limit=40;tab='all';sort.value='code';loadError='';
  document.querySelector('.ir-dialog')?.close();blank();
  dep.replaceChildren();lang.replaceChildren();type.replaceChildren();search.value='';
  $('#refine').classList.remove('opened');tools.setAttribute('aria-expanded','false');
  $('#login').hidden=false;$('#library').hidden=$('#signout').hidden=true;
  msg.textContent=message;form.reset();form.querySelector('button').disabled=false;
}
function logout(message){
  const token=session?.access_token;reset(message);
  if(token)IsoPages.request('/auth/v1/logout?scope=local',{method:'POST',token}).catch(()=>{});
}
function token(){
  if(!session)throw Error('กรุณาเข้าสู่ระบบ');
  return session.access_token;
}
function open(row){
  const context=version,book=personal;
  const dlg=IsoReader.open(row.info,()=>IsoPages.provider(row,token),{
    startPage:book.page(row.batch)||1,
    onPage:n=>{if(context===version)book.visit(row.batch,n);}
  });
  dlg.addEventListener('close',()=>{if(context===version&&!loading)draw();},{once:true});
}
function card(row){
  const d=row.info,id=row.batch,starred=personal.has(id),n=personal.page(id),letter=(d.code||'').replace(/^TOMS-/i,'').split('-')[0];
  const box=make('div','doc-card',''),button=make('button','open-doc',''),star=make('button','save-doc','');
  button.type=star.type='button';
  button.innerHTML='<i class="kind">'+icon('file')+'</i><span class="doc-main"></span><span class="doc-rev"></span><span class="doc-date"></span>';
  const [kind,title,rev,date]=button.children;
  kind.dataset.kind=['SP','SD','WI','F','HSEQM'].includes(letter)?letter:'other';
  title.append(make('small','doc-no',d.code),make('strong','',d.title));
  title.append(make('small','doc-about',[d.departments.join(', '),d.language||'ไม่ระบุ',n>1?'อ่านถึงหน้า '+n+'/'+row.page_count:row.page_count+' หน้า'].filter(Boolean).join('  ·  ')));
  rev.append(make('span','','Rev. '+(d.revision||'00')));
  date.append(make('small','','วันบังคับใช้'),document.createTextNode(H.dateText(d.effectiveDate)||'ยังไม่ระบุ'));
  button.onclick=()=>open(row);
  star.innerHTML=icon('star');
  star.setAttribute('aria-pressed',String(starred));
  star.setAttribute('aria-label',(starred?'นำออกจากรายการโปรด ':'เพิ่มรายการโปรด ')+d.code);
  star.title=star.getAttribute('aria-label');star.dataset.batch=id;
  star.onclick=()=>{personal.toggle(id);draw();catalog.querySelector('[data-batch="'+id+'"]')?.focus({preventScroll:true});};
  box.append(button,star);return box;
}
function draw(){
  if(loading||!session)return;
  const map=new Map(rows.map(r=>[r.batch,r])),recent=personal.order().map(id=>map.get(id)).filter(Boolean);
  const shelves={all:rows,star:rows.filter(r=>personal.has(r.batch)),recent};
  tabs.forEach(t=>{
    t.setAttribute('aria-pressed',String(t.dataset.shelf===tab));
    t.querySelector('b').textContent=shelves[t.dataset.shelf].length;
  });
  const terms=H.words(search.value),extra=[dep,lang,type].filter(e=>e.value).length;
  resetFind.hidden=!extra&&!search.value;
  tools.textContent='ตัวกรอง'+(extra?' ('+extra+')':'');
  clear.hidden=tab==='all'||!shelves[tab].length;
  clear.textContent=tab==='recent'?'ล้างประวัติ':'ล้างรายการโปรด';
  sort.hidden=tab==='recent';
  const filtered=shelves[tab].filter(({info:d,keywords})=>{
    if(dep.value&&!d.departments.includes(dep.value)||lang.value&&(d.language||'ไม่ระบุ')!==lang.value||type.value&&type.value!==H.typeLabel(d.type))return false;
    return H.match(keywords,terms);
  });
  if(tab!=='recent'&&sort.value!=='code'){
    filtered.sort((a,b)=>sort.value==='title'?H.compare(a.info.title,b.info.title):sort.value==='issued'?
      (Date.parse(b.issued_at)||0)-(Date.parse(a.issued_at)||0):(b.info.effectiveDate||'').localeCompare(a.info.effectiveDate||''));
  }
  const last=recent.find(r=>personal.page(r.batch)<r.page_count);
  resume.hidden=!last||tab!=='all'||!resetFind.hidden;
  if(!resume.hidden){
    resume.innerHTML=icon('read')+'<span></span>'+icon('arrow');
    resume.querySelector('span').append(make('strong','','อ่านต่อจากหน้า '+personal.page(last.batch)+' / '+last.page_count),make('span','',last.info.code+' · '+last.info.title));
    resume.onclick=()=>open(last);
  }else{resume.replaceChildren();resume.onclick=null;}
  notice.textContent=loadError||('พบ '+filtered.length.toLocaleString('th-TH')+' รายการ');
  catalog.replaceChildren(...filtered.slice(0,limit).map(card));
  more.hidden=limit>=filtered.length;
  empty.hidden=!!filtered.length||!!loadError;
  if(!empty.hidden)empty.textContent=!rows.length?'ยังไม่มีเอกสารที่เปิดดูได้ กรุณาตรวจสิทธิ์และรายการที่ QMR เผยแพร่':!resetFind.hidden?'ไม่พบเอกสาร ลองใช้คำค้นสั้นลงหรือล้างตัวกรอง':tab==='star'?'กดดาวข้างเอกสารเพื่อเพิ่มในรายการโปรด':'เอกสารที่เปิดจะปรากฏที่นี่';
  $('#memory-note').textContent=personal.saved?'รายการโปรดและหน้าที่อ่านล่าสุดจำไว้เฉพาะบัญชีนี้ในเบราว์เซอร์นี้':'เบราว์เซอร์ไม่พร้อมบันทึก จะจำรายการไว้ระหว่างใช้งานครั้งนี้';
}
function resetSearch(){
  search.value=dep.value=lang.value=type.value='';limit=40;draw();
}
async function refresh(){
  if(loading||!session)return;
  loading=true;loadError='';const id=version;
  $('#refresh').disabled=true;blank();notice.textContent='กำลังตรวจสิทธิ์และรายการล่าสุด…';
  try{
    const items=await IsoPages.list(()=>{if(id!==version)throw Error('เซสชันเปลี่ยน');return token();});
    if(id!==version)return;
    rows=items.filter(r=>r.info?.status==='Active'&&Array.isArray(r.info.departments)&&/^[a-f0-9-]{36}$/i.test(r.batch)&&Number.isInteger(r.page_count)&&r.page_count>0)
      .map(r=>({...r,keywords:H.index(r.info)})).sort((a,b)=>H.compare(a.info.code,b.info.code));
    personal.reconcile(new Set(rows.map(r=>r.batch)));
    H.choices(dep,'ทุกแผนก',rows.flatMap(r=>r.info.departments));H.choices(lang,'ทุกภาษา',rows.map(r=>r.info.language||'ไม่ระบุ'));
    H.choices(type,'ทุกประเภท',rows.map(r=>H.typeLabel(r.info.type)));
  }catch(e){if(id===version)loadError=e.message;}
  finally{if(id===version){loading=false;$('#refresh').disabled=false;draw();}}
}
form.onsubmit=async e=>{
  e.preventDefault();
  const id=++version,password=form.elements.password.value,email=form.elements.email.value.trim();
  form.elements.password.value='';form.querySelector('button').disabled=true;msg.textContent='กำลังเข้าสู่ระบบ…';
  try{
    const res=await IsoPages.request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
    if(id!==version)return;
    if(!res?.access_token||!res?.user?.id)throw Error('เข้าสู่ระบบไม่สำเร็จ');
    session={access_token:res.access_token};
    let storage;try{storage=window.localStorage;}catch{}
    personal=H.shelf(res.user.id,storage);
    expires=setTimeout(()=>logout('เซสชันสิ้นสุด กรุณาเข้าสู่ระบบอีกครั้ง'),Math.min(3600,res.expires_in||3600)*1000);
    $('#login').hidden=true;$('#library').hidden=$('#signout').hidden=false;msg.textContent='';
    await refresh();
  }catch(e){if(id===version)reset(e.message);}
};
for(const control of [dep,lang,type,search,sort])control.oninput=()=>{limit=40;draw();};
tools.onclick=()=>tools.setAttribute('aria-expanded',String($('#refine').classList.toggle('opened')));
tabs.forEach(t=>t.onclick=()=>{tab=t.dataset.shelf;limit=40;draw();});
clear.onclick=()=>{
  if(!confirm(clear.textContent+' เฉพาะบัญชีนี้ในเบราว์เซอร์นี้หรือไม่?'))return;
  if(tab==='recent')personal.clearHistory();else personal.clearStars();
  draw();
};
resetFind.onclick=resetSearch;more.onclick=()=>{limit+=40;draw();};
$('#refresh').onclick=refresh;$('#signout').onclick=()=>logout('');
window.addEventListener('pagehide',()=>reset());
window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
})();
