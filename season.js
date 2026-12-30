/* Seasonal visual themes only. Independent browser preference; no document or DB changes. */
(()=>{
'use strict';
const STORAGE='toms-ui-season-pref-v1';
const ZONE='Asia/Bangkok';
const THEMES={
 pastel:{name:'Pastel ปกติ',range:'ใช้ได้ทุกวัน',colors:['#DDD5F5','#F5D9E7','#D2EBDD','#D7E9FA','#FBEAC9']},
 newyear:{name:'Happy New Year',range:'29 ธ.ค. – 7 ม.ค.',colors:['#E3D7F8','#F7E9BC','#D4E7F9','#F6D8E7','#A07BBE']},
 lunar:{name:'ตรุษจีน',range:'3 วันนับจากวันตรุษจีน (มีค่าเริ่มต้นปี 2027)',colors:['#F5CDD4','#FCE5B5','#F4E2D3','#FFF6D9','#9C344B']},
 valentine:{name:'Valentine’s Day',range:'10 – 14 ก.พ.',colors:['#F8D7E6','#FBE9EF','#E7D7F4','#F9E1D7','#A94F76']},
 songkran:{name:'สงกรานต์',range:'12 – 16 เม.ย.',colors:['#CDEDE9','#D4E6F9','#E7F2CF','#DDE3F7','#237A82']},
 mother:{name:'โทนวันแม่',range:'10 – 12 ส.ค.',colors:['#D4E8FA','#DCE6F7','#E7D9F5','#F3F1DC','#3B659E']},
 halloween:{name:'Cozy Halloween',range:'25 – 31 ต.ค.',colors:['#F9DFC0','#E7DCF3','#F7D8D3','#F3E5C9','#7B496F']},
 loy:{name:'ลอยกระทง',range:'ตั้งวันจริงได้ / เลือกเอง',colors:['#D2EBE4','#DCDCF5','#F4E6B7','#D3E7F3','#39756E']},
 quality:{name:'Quality Day',range:'กำหนดวันกิจกรรมบริษัท / เลือกเอง',colors:['#D9E9FA','#D5EFE1','#E8DCF7','#F9E9C6','#396D8E']},
 father:{name:'โทนวันพ่อ',range:'3 – 5 ธ.ค.',colors:['#F8E7B9','#F6E4CC','#E0EBD4','#DCE6F5','#775D26']},
 christmas:{name:'Cozy Christmas',range:'20 – 28 ธ.ค.',colors:['#D2E7D8','#F2CFD4','#F6E6C6','#DCE7D3','#3C6D50']}
};
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function normalPrefs(x){
 const mode=x?.mode==='auto'||Object.prototype.hasOwnProperty.call(THEMES,x?.mode)?x.mode:'auto';
 return {mode,lunar:validDate(x?.lunar)?x.lunar:'',loy:validDate(x?.loy)?x.loy:'',quality:validDate(x?.quality)?x.quality:''};
}
function dateParts(date){
 // Calendar date of the Thai workplace, independent of user/host timezone.
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const v=k=>parts.find(p=>p.type===k)?.value||'';
 return {md:Number(v('month'))*100+Number(v('day')),iso:v('year')+'-'+v('month')+'-'+v('day')};
}
// Confirmed Gregorian dates; avoid calendar implementation discrepancies on older Browsers.
// 2027: Hong Kong Observatory calendar and TAT 2027 observances.
const LUNAR_START={'2026':'2026-02-17','2027':'2027-02-06'};
function isLunarNewYear(iso,prefs){
 const year=iso.slice(0,4);
 const start=prefs.lunar?.startsWith(year+'-')?prefs.lunar:LUNAR_START[year];
 if(!start)return false;
 const delta=(Date.parse(iso+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000;
 return delta>=0&&delta<3;
}
function autoTheme(date,prefs){
 const {md,iso}=dateParts(date);
 // Explicit company or festival date wins when there is a collision.
 if(prefs.quality&&prefs.quality===iso)return 'quality';
 if(prefs.loy&&prefs.loy===iso)return 'loy';
 if(md>=1229||md<=107)return 'newyear';
 if(isLunarNewYear(iso,prefs))return 'lunar';
 if(md>=210&&md<=214)return 'valentine';
 if(md>=412&&md<=416)return 'songkran';
 if(md>=810&&md<=812)return 'mother';
 if(md>=1025&&md<=1031)return 'halloween';
 if(md>=1203&&md<=1205)return 'father';
 if(md>=1220&&md<=1228)return 'christmas';
 return 'pastel';
}
function chooseTheme(date,prefs){return prefs.mode==='auto'?autoTheme(date,prefs):prefs.mode;}
let prefs;
try{prefs=normalPrefs(JSON.parse(localStorage.getItem(STORAGE)||'{}'));}catch{prefs=normalPrefs({});}
const root=document.querySelector('#content'),sidebar=document.querySelector('#workspace-nav');
const icon='<svg class="season-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.6-3.2c-.5-.7.1-1.8 1-1.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10Z"/><path d="M7.5 10h.01M10 6.5h.01M15 6.5h.01M17.5 10h.01" stroke-width="3"/></svg>';
const btn=document.createElement('button');btn.type='button';btn.className='season-settings no-print';btn.setAttribute('aria-label','ตั้งค่าธีมเว็บไซต์');btn.title='ตั้งค่าธีมเว็บไซต์';
btn.innerHTML=icon+'<span class="season-button-text">ธีมเว็บไซต์<small id="season-current"></small></span>';
sidebar.insertBefore(btn,sidebar.querySelector('.side-foot'));
const dialog=document.createElement('dialog');dialog.className='season-dialog no-print';dialog.setAttribute('aria-labelledby','season-dialog-title');
dialog.innerHTML='<form id="season-form"><div class="season-dialog-head"><div><h2 id="season-dialog-title">ธีมวันสำคัญ</h2><p class="muted">เปลี่ยนเฉพาะสีและหน้าตาของระบบ</p></div><button class="season-close" id="season-close" type="button" aria-label="ปิด">×</button></div><label class="season-field">รูปแบบธีม<select id="season-mode"><option value="auto">อัตโนมัติตามวันที่ (เวลาไทย)</option>'+Object.entries(THEMES).map(([id,t])=>'<option value="'+id+'">'+t.name+'</option>').join('')+'</select></label><div class="season-preview"><b id="season-preview-name"></b><div id="season-swatches" class="season-swatches" aria-hidden="true"></div><span class="muted" id="season-preview-range"></span></div><details class="season-dates"><summary>กำหนดวันกิจกรรมเพิ่มเติม</summary><p class="muted">ใช้วันที่จริงของปีนั้นสำหรับเทศกาลที่เปลี่ยนวันได้</p><label class="season-field">ตรุษจีน (วันที่แรก)<input type="date" id="season-lunar"></label><label class="season-field">ลอยกระทง<input type="date" id="season-loy"></label><label class="season-field">Quality Day / วันคุณภาพบริษัท<input type="date" id="season-quality"></label></details><p class="season-note">ตรุษจีนมีค่าเริ่มต้น 6–8 ก.พ. 2027 ตั้งวันใหม่ได้สำหรับปีอื่น · ช่วงธีมเป็นช่วงตกแต่ง ไม่ใช่ปฏิทินวันหยุดทางการ</p><div class="season-dialog-actions"><button type="button" class="btn" id="season-cancel">ยกเลิก</button><button type="submit" class="btn primary">ใช้ธีม</button></div><div class="season-save-message muted" id="season-message" role="status"></div></form>';
document.body.append(dialog);
const q=s=>dialog.querySelector(s);
const mode=q('#season-mode'),lunar=q('#season-lunar'),loy=q('#season-loy'),quality=q('#season-quality'),message=q('#season-message');
let active='pastel';
function updateBanner(){
 const welcome=root.querySelector('.welcome'),tag=welcome?.querySelector('.season-banner-tag');
 if(!welcome)return;
 if(active==='pastel'){tag?.remove();return;}
 const text=THEMES[active].name;
 if(tag){if(tag.textContent!==text)tag.textContent=text;}
 else{const el=document.createElement('span');el.className='season-banner-tag';el.textContent=text;const target=welcome.querySelector('.welcome-tag');if(target)target.after(el);else welcome.append(el);}
}
function apply(){
 const next=chooseTheme(new Date(),prefs);
 if(document.documentElement.dataset.season!==next)document.documentElement.dataset.season=next;
 active=next;
 const label=(prefs.mode==='auto'?'Auto · ':'')+THEMES[active].name;
 const small=btn.querySelector('small');if(small.textContent!==label)small.textContent=label;
 btn.title='ธีมเว็บไซต์: '+label;
 updateBanner();
 const themeColor=document.querySelector('meta[name=theme-color]');
 if(themeColor){const c=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();if(c)themeColor.setAttribute('content',c);}
}
function pendingPrefs(){return normalPrefs({mode:mode.value,lunar:lunar.value,loy:loy.value,quality:quality.value});}
function preview(){
 const p=pendingPrefs(),id=chooseTheme(new Date(),p),theme=THEMES[id];
 q('#season-preview-name').textContent=(p.mode==='auto'?'วันนี้: ':'')+theme.name;
 q('#season-preview-range').textContent=theme.range;
 q('#season-swatches').replaceChildren(...theme.colors.map(c=>{const s=document.createElement('span');s.style.backgroundColor=c;return s;}));
}
function open(){
 mode.value=prefs.mode;lunar.value=prefs.lunar;loy.value=prefs.loy;quality.value=prefs.quality;message.textContent='';preview();
 if(document.body.classList.contains('nav-open'))document.querySelector('#nav-toggle')?.click();
 dialog.showModal();mode.focus();
}
btn.onclick=open;
function close(){dialog.close();}
q('#season-close').onclick=close;q('#season-cancel').onclick=close;
[mode,lunar,loy,quality].forEach(x=>x.addEventListener('change',preview));
q('#season-form').onsubmit=e=>{
 e.preventDefault();prefs=pendingPrefs();apply();
 try{localStorage.setItem(STORAGE,JSON.stringify(prefs));close();}
 catch{message.textContent='ใช้ธีมแล้ว แต่ Browser ไม่อนุญาตให้จำค่าหลังเปิดใหม่';}
};
dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
dialog.addEventListener('close',()=>{if(matchMedia('(max-width:760px)').matches)document.querySelector('#nav-toggle')?.focus();else btn.focus();});
new MutationObserver(updateBanner).observe(root,{childList:true,subtree:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)apply();});
window.addEventListener('focus',apply);setInterval(apply,60*1000);
apply();
})();
