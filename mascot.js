/* Offline decorative companion and contextual guide; never reads or modifies document records. */
(()=>{
'use strict';
const STORAGE='toms-ui-mascot-pref-v1';
function normalizePrefs(value){return {show:value?.show!==false,motion:value?.motion!==false};}
const TIPS={
 dashboard:['กดการ์ดสรุปเอกสารเพื่อเปิดทะเบียนตามเงื่อนไขได้เลย','รายการที่ต้องตรวจสอบช่วยค้นหาเอกสารที่ยังไม่ Active หรือขาดไฟล์และวันที่','กดกราฟหรือชื่อประเภทเอกสารเพื่อเปิดรายการประเภทนั้น'],
 documents:['ค้นหาด้วยรหัสเอกสาร ชื่อ แผนก หรือภาษา แล้วใช้ตัวกรองเพื่อจำกัดรายการ','ตรวจสอบรายการที่เลือกก่อนใช้คำสั่งหลายรายการพร้อมกัน','เอกสารรหัสเดียวกันอาจมีประเภทหรือภาษาต่างกัน ควรตรวจสอบก่อนนำเข้า'],
 categories:['แตะการ์ดประเภทเอกสารเพื่อเปิดทะเบียนเฉพาะประเภทนั้น','SP แสดงชื่อ Support Doc โดยยังคงรหัสเดิม'],
 revision:['เปิดประวัติ Revision เพื่อดูข้อมูลและไฟล์ของฉบับก่อนหน้า','ตรวจสอบ Revision และ Effective Date ก่อนใช้เอกสาร'],
 departments:['แตะการ์ดแผนกเพื่อดูเอกสารที่เกี่ยวข้อง','เอกสารหนึ่งรายการอาจเกี่ยวข้องกับหลายแผนก'],
 report:['ใช้ตัวกรองของรายงานเพื่อตรวจสอบรายการตามเงื่อนไขที่ต้องการ','ตรวจสอบข้อมูลในทะเบียนก่อนส่งออกรายงาน'],
 backup:['ส่งออก Backup เป็นประจำ โดยเฉพาะก่อนอัปเดตเว็บไซต์','จัดเก็บไฟล์สำรองในพื้นที่ที่บริษัทอนุญาต และตรวจสอบให้ถูกไฟล์ก่อนนำเข้า'],
 help:['เปิดหัวข้อในคู่มือเพื่อดูขั้นตอนที่ตรงกับระบบเดิม','สำรองข้อมูลก่อนทดลองนำเข้าหรือแก้ไขทะเบียนครั้งใหญ่'],
 bulk:['ตรวจสอบข้อมูลจาก Excel และไฟล์แนบที่จับคู่กันก่อนยืนยัน','ตรวจสอบรายการซ้ำและข้อผิดพลาดตามกฎของระบบก่อนนำเข้า'],
 form:['กรอกข้อมูลที่จำเป็นและตรวจสอบประเภท ภาษา และแผนกให้ครบถ้วน','ตรวจสอบ Revision, Effective Date และไฟล์แนบก่อนบันทึก']
};
const SEASONS={
 pastel:{mark:'✿',name:'Pastel Workspace'},newyear:{mark:'✧',name:'Happy New Year'},
 lunar:{mark:'◇',name:'ตรุษจีน'},valentine:{mark:'♡',name:'Valentine’s Day'},
 songkran:{mark:'❋',name:'สงกรานต์'},mother:{mark:'❀',name:'วันแม่'},
 halloween:{mark:'☾',name:'Cozy Halloween'},loy:{mark:'✦',name:'ลอยกระทง'},
 quality:{mark:'✓',name:'Quality Day'},father:{mark:'✿',name:'วันพ่อ'},
 christmas:{mark:'❄',name:'Cozy Christmas'}
};
function tipKey(screen,title){return title==='Bulk Upload'?'bulk':/^(Add|Edit) Document$/.test(title||'')?'form':Object.prototype.hasOwnProperty.call(TIPS,screen)?screen:'dashboard';}
function getSeason(id){return Object.prototype.hasOwnProperty.call(SEASONS,id)?SEASONS[id]:SEASONS.pastel;}
const root=document.querySelector('#content'),nav=document.querySelector('#workspace-nav');
if(!root||!nav)return;
let prefs;
try{prefs=normalizePrefs(JSON.parse(localStorage.getItem(STORAGE)||'{}'));}catch{prefs=normalizePrefs({});}
const sidebarBtn=document.createElement('button');
sidebarBtn.type='button';
sidebarBtn.className='mascot-sidebar no-print';
sidebarBtn.title='เปิดผู้ช่วยและตั้งค่าลูกเล่น';
sidebarBtn.setAttribute('aria-label',sidebarBtn.title);
sidebarBtn.innerHTML='<span class="mascot-nav-icon"><img src="qmr-mascot.png" alt="" decoding="async"></span><span class="mascot-nav-copy">QMR Mascot<small>การ์ตูนและลูกเล่น</small></span>';
nav.insertBefore(sidebarBtn,nav.querySelector('.side-foot'));
const dialog=document.createElement('dialog');
dialog.className='mascot-dialog no-print';
dialog.setAttribute('aria-labelledby','mascot-title');
dialog.innerHTML='<div class="mascot-dialog-head"><div><h2 id="mascot-title">QMR Helper</h2><p>เคล็ดลับการใช้งานและทางลัด</p></div><button class="mascot-close" type="button" aria-label="ปิด">×</button></div><div class="mascot-stage"><span class="mascot-decoration" aria-hidden="true"></span><img class="mascot-character" src="qmr-mascot.png" alt="น้องแฟ้ม แมวถือเช็กลิสต์" decoding="async"><div class="mascot-stage-copy"><span class="mascot-season"></span><strong>น้องแฟ้ม</strong><p class="mascot-context"></p></div></div><div class="mascot-tip-box"><div class="mascot-tip" role="status" aria-live="polite"></div><button class="btn mascot-next" type="button">เคล็ดลับถัดไป</button></div><h3>ทางลัด</h3><div class="mascot-actions"><button type="button" class="btn primary" data-mascot-route="add">เพิ่มเอกสาร</button><button type="button" class="btn" data-mascot-route="documents">ทะเบียนเอกสาร</button><button type="button" class="btn" data-mascot-route="revision">ประวัติ Revision</button><button type="button" class="btn" data-mascot-route="backup">สำรองข้อมูล</button><button type="button" class="btn" data-mascot-route="help">คู่มือใช้งาน</button></div><fieldset class="mascot-settings"><legend>ตั้งค่าลูกเล่น</legend><label><input type="checkbox" id="mascot-show"> แสดงการ์ตูนบน Dashboard</label><label><input type="checkbox" id="mascot-motion"> เปิดเอฟเฟกต์เมื่อแตะ</label><p>ระบบเคารพการตั้งค่าลดการเคลื่อนไหวของอุปกรณ์</p><p class="mascot-save-note" role="status"></p></fieldset>';
document.body.append(dialog);
const q=s=>dialog.querySelector(s);
const img=q('.mascot-character'),show=q('#mascot-show'),motion=q('#mascot-motion'),note=q('.mascot-save-note');
let key='dashboard',tipIndex=0,opener=null,restoring=true;
function drawTip(){
 const list=TIPS[key];
 q('.mascot-tip').textContent=list[tipIndex%list.length];
}
function updateSeason(){
 const s=getSeason(document.documentElement.dataset.season);
 q('.mascot-season').textContent=s.name;
 q('.mascot-decoration').textContent=s.mark;
 const card=root.querySelector('.mascot-card');
 if(card){
  const mark=card.querySelector('.mascot-card-mark');
  if(mark.textContent!==s.mark)mark.textContent=s.mark;
 }
}
function animate(){
 if(!prefs.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 img.classList.remove('mascot-pop');
 void img.offsetWidth;
 img.classList.add('mascot-pop');
}
function open(source){
 if(dialog.open||document.querySelector('dialog[open],.viewer-backdrop'))return;
 opener=source;restoring=true;
 key=tipKey(root.dataset.screen,root.dataset.title);tipIndex=0;
 q('.mascot-context').textContent='สำหรับหน้า '+(root.dataset.title||'Dashboard');
 drawTip();updateSeason();show.checked=prefs.show;motion.checked=prefs.motion;note.textContent='';
 if(document.body.classList.contains('nav-open'))document.querySelector('#nav-toggle')?.click();
 dialog.showModal();q('.mascot-close').focus();animate();
}
sidebarBtn.addEventListener('click',()=>open(sidebarBtn));
q('.mascot-close').addEventListener('click',()=>dialog.close());
q('.mascot-next').addEventListener('click',()=>{tipIndex=(tipIndex+1)%TIPS[key].length;drawTip();animate();});
dialog.addEventListener('click',e=>{
 if(e.target===dialog){dialog.close();return;}
 const route=e.target.closest('[data-mascot-route]')?.dataset.mascotRoute;
 if(!route)return;
 // Use existing application functions. No change to save, filters, data or approval logic.
 restoring=false;dialog.close();
 if(route==='add'){if(typeof addForm==='function')addForm();}
 else if(typeof go==='function')go(route);
});
dialog.addEventListener('close',()=>{
 img.classList.remove('mascot-pop');
 if(!restoring)return;
 const target=(opener?.isConnected&&opener!==sidebarBtn)?opener:matchMedia('(max-width:760px)').matches?document.querySelector('#nav-toggle'):sidebarBtn;
 target?.focus();
});
function syncCard(){
 const old=root.querySelector('.mascot-card');
 const welcome=root.querySelector('.welcome');
 if(!prefs.show||root.dataset.screen!=='dashboard'||!welcome){
  if(old)old.remove();
  return;
 }
 if(!old){
  const card=document.createElement('button');
  card.type='button';card.className='mascot-card no-print';
  card.setAttribute('aria-label','เปิดเคล็ดลับและตั้งค่าลูกเล่นของน้องแฟ้ม');
  card.innerHTML='<span class="mascot-card-art"><span class="mascot-card-mark" aria-hidden="true"></span><img src="qmr-mascot.png" decoding="async" alt=""></span><span class="mascot-card-copy"><strong>น้องแฟ้ม · QMR Helper</strong><small>เคล็ดลับและทางลัดสำหรับงานเอกสาร</small></span><span class="mascot-card-arrow" aria-hidden="true">›</span>';
  card.addEventListener('click',()=>open(card));
  welcome.after(card);
 }
 updateSeason();
}
function applyPrefs(){
 document.documentElement.dataset.mascotMotion=prefs.motion?'on':'off';
 if(!prefs.motion)img.classList.remove('mascot-pop');
 syncCard();
}
function save(){
 prefs=normalizePrefs({show:show.checked,motion:motion.checked});applyPrefs();
 try{localStorage.setItem(STORAGE,JSON.stringify(prefs));note.textContent='บันทึกการตั้งค่าแล้ว';}
 catch{note.textContent='ใช้การตั้งค่าแล้ว แต่ Browser ไม่สามารถจำค่าหลังเปิดใหม่ได้';}
}
show.addEventListener('change',save);motion.addEventListener('change',save);
new MutationObserver(syncCard).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-screen','data-title']});
new MutationObserver(updateSeason).observe(document.documentElement,{attributes:true,attributeFilter:['data-season']});
applyPrefs();updateSeason();
})();
