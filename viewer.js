// Standalone reader. In-memory authentication only, no registry or folder access.
(()=>{
'use strict';
const $=s=>document.querySelector(s),form=$('#login form'),msg=$('#login-message'),notice=$('#portal-status');
const dep=$('#department'),lang=$('#language'),filter=$('#filter'),catalog=$('.catalog');
let session=null,version=0,loading=false,rows=[],limit=40,expires;
function reset(message=''){
  version++;clearTimeout(expires);session=null;rows=[];loading=false;limit=40;
  document.querySelector('.ir-dialog')?.close();
  catalog.replaceChildren();dep.replaceChildren();lang.replaceChildren();filter.value='';
  $('#login').hidden=false;$('#library').hidden=$('#signout').hidden=true;
  msg.textContent=message;form.reset();form.querySelector('button').disabled=false;
}
function logout(message){
  const token=session?.access_token;
  reset(message);
  if(token)IsoPages.request('/auth/v1/logout?scope=local',{method:'POST',token}).catch(()=>{});
}
function token(){
  if(!session)throw Error('กรุณาเข้าสู่ระบบ');
  return session.access_token;
}
const norm=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s_./-]+/g,'');
function draw(){
  const words=filter.value.split(/\s+/).map(norm);
  const filtered=rows.filter(({info:d})=>{
    if(dep.value&&!d.departments.includes(dep.value)||lang.value&&(d.language||'ไม่ระบุ')!==lang.value)return false;
    const text=norm([d.code,d.title,d.type,d.revision,d.language,...d.departments].join(' '));
    return words.every(w=>text.includes(w));
  });
  notice.textContent=rows.length?'พบ '+filtered.length+' จาก '+rows.length+' รายการ':'ยังไม่มีเอกสารที่เปิดดูได้ กรุณาตรวจสิทธิ์ผู้ดูและรายการที่ QMR เผยแพร่';
  catalog.replaceChildren();
  for(const row of filtered.slice(0,limit)){
    const d=row.info,b=document.createElement('button');
    b.type='button';b.innerHTML='<b></b><span></span><small></small><em aria-hidden="true">›</em>';
    const [code,title,info]=b.children;
    code.textContent=d.code;title.textContent=d.title;
    const sub=document.createElement('small');
    sub.textContent=[d.departments.join(', '),d.language||'ไม่ระบุ',row.page_count+' หน้า'].filter(Boolean).join('   ·   ');title.append(sub);
    const dt=new Date(d.effectiveDate+'T00:00:00');
    info.textContent='Rev. '+d.revision+'   ·   '+(isNaN(dt)?'ยังไม่ระบุวันที่':dt.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}));
    b.onclick=()=>IsoReader.open(d,()=>IsoPages.provider(row,token));catalog.append(b);
  }
  $('#more').hidden=limit>=filtered.length;
}
function choices(select,first,items){
  const old=select.value,values=[...new Set(items)].sort((a,b)=>a.localeCompare(b,'th'));
  select.replaceChildren(new Option(first,''),...values.map(t=>new Option(t,t)));
  if(values.includes(old))select.value=old;
}
async function refresh(){
  if(loading||!session)return;
  loading=true;const id=version;
  $('#refresh').disabled=true;$('#more').hidden=true;
  rows=[];catalog.replaceChildren();notice.textContent='กำลังตรวจสิทธิ์และรายการล่าสุด…';
  try{
    const items=await IsoPages.list(token);
    if(id!==version)return;
    rows=items.filter(r=>r.info?.status==='Active'&&Array.isArray(r.info.departments)).sort((a,b)=>a.info.code.localeCompare(b.info.code,'th',{numeric:true}));
    choices(dep,'ทุกแผนก',rows.flatMap(r=>r.info.departments));choices(lang,'ทุกภาษา',rows.map(r=>r.info.language||'ไม่ระบุ'));draw();
  }catch(e){if(id===version)notice.textContent=e.message;}
  finally{if(id===version){loading=false;$('#refresh').disabled=false;}}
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
    expires=setTimeout(()=>logout('เซสชันสิ้นสุด กรุณาเข้าสู่ระบบอีกครั้ง'),Math.min(3600,res.expires_in||3600)*1000);
    $('#login').hidden=true;$('#library').hidden=$('#signout').hidden=false;msg.textContent='';
    await refresh();
  }catch(e){if(id===version)reset(e.message);}
};
for(const control of [dep,lang,filter])control.oninput=()=>{limit=40;if(!loading)draw();};
$('#more').onclick=()=>{limit+=40;draw();};
$('#refresh').onclick=refresh;$('#signout').onclick=()=>logout('');
window.addEventListener('pagehide',()=>reset());
window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
})();
