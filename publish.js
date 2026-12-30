/* ข้อมูลกลางจาก data.json + หน้าจอใส่ Effective Date คู่กับ PDF */
(()=>{
const KEY='toms_site_data';
const ready=()=>new Promise(r=>{const t=setInterval(()=>{if(db&&!document.querySelector('#content .loading-card')){clearInterval(t);r();}},100);});
const put=async d=>{window.restoring=true;try{await saveDoc(d);}finally{window.restoring=false;}};

async function syncSite(){
  let p;
  try{const res=await fetch('data.json',{cache:'no-cache'});if(!res.ok)return;p=await res.json();}catch{return;}
  if(!p||!Array.isArray(p.documents))return;
  let old={};try{old=JSON.parse(localStorage.getItem(KEY))||{};}catch{}
  if(old.at===p.exportedAt&&docs.length)return;
  const mine=new Map(docs.map(d=>[d.id,d])),trashed=new Set((p.trash||[]).map(t=>t.doc.id));
  try{for(const t of await readTrash())trashed.add(t.doc.id);}catch{}
  for(const raw of p.documents){
    const cur=mine.get(raw.id);
    if(trashed.has(raw.id)||(cur&&String(cur.updatedAt)>=String(raw.updatedAt)))continue;
    await put(deserializeDoc(raw));
  }
  const now=new Set(p.documents.map(d=>d.id));
  for(const [id,at] of Object.entries(old.ids||{}))
    if(!now.has(id)&&mine.get(id)?.updatedAt===at)await deleteDoc(id);
  try{localStorage.setItem(KEY,JSON.stringify({at:p.exportedAt,ids:Object.fromEntries(p.documents.map(d=>[d.id,d.updatedAt]))}));}catch{}
  docs=await allDocs();render();
}

// รับ 30/12/2569, 30/12/69, 30/12/2026, 30-12-26 หรือ 2026-12-30
function parseDate(s){
  const n=String(s).trim().split(/[\/\-. ]+/).map(Number);
  if(n.length!==3||n.some(x=>!Number.isInteger(x)))return '';
  let [d,m,y]=n;if(d>999)[y,m,d]=n;
  if(y<100)y+=y>=50?2500:2000;
  if(y>=2400)y-=543;
  const x=new Date(Date.UTC(y,m-1,d));
  return y>1900&&x.getUTCMonth()===m-1&&x.getUTCDate()===d?x.toISOString().slice(0,10):'';
}

function openDates(){
  const box=document.createElement('dialog');box.id='date-box';
  box.innerHTML=`<div class="dt-bar"><select aria-label="เลือกเอกสาร"></select>
    <label><input type="checkbox" checked> เฉพาะที่ยังไม่มีวันที่</label><button class="btn" data-x>✕ ปิด</button></div>
    <div class="dt-pdf"></div>
    <form class="dt-bar"><input name="t" inputmode="numeric" autocomplete="off" placeholder="วว/ดด/ปปปป เช่น 30/12/2569" aria-label="Effective Date">
    <button class="btn primary">บันทึก แล้วไปฉบับถัดไป</button><output role="status"></output></form>`;
  document.body.append(box);
  const sel=box.querySelector('select'),only=box.querySelector('[type=checkbox]'),view=box.querySelector('.dt-pdf'),
    form=box.querySelector('form'),input=form.elements.t,out=form.querySelector('output');
  let run=0;
  const list=()=>docs.filter(d=>!only.checked||!d.effectiveDate);
  function fill(id){
    const l=list();
    sel.replaceChildren(...l.map(d=>new Option(`${d.code} — ${d.title}${d.effectiveDate?' ✓':''}`,d.id)));
    if(l.some(d=>d.id===id))sel.value=id;
    show();
  }
  async function show(){
    const me=++run,d=docs.find(x=>x.id===sel.value);
    view.textContent='';out.textContent='';input.value='';input.disabled=!d;
    if(!d){view.textContent='ไม่มีเอกสารที่ต้องใส่วันที่แล้ว';return;}
    if(d.effectiveDate)input.value=d.effectiveDate.split('-').reverse().join('/');
    if(!TomsShareFiles.has(d)){view.textContent='เอกสารนี้ไม่มีไฟล์แนบ';return;}
    if(!/\.pdf$/i.test(d.fileName||'')){view.textContent='ไฟล์แนบไม่ใช่ PDF: '+d.fileName;return;}
    view.textContent='กำลังเปิด PDF…';
    try{
      await loadPdf();
      const pdf=await pdfjsLib.getDocument({data:await new Blob([await TomsShareFiles.resolve(d)]).arrayBuffer(),isEvalSupported:false}).promise;
      if(me!==run)return;
      view.textContent='';
      for(let i=1;i<=pdf.numPages&&me===run;i++){
        const page=await pdf.getPage(i),vp=page.getViewport({scale:2}),c=document.createElement('canvas');
        c.width=vp.width;c.height=vp.height;view.append(c);
        await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
      }
    }catch(e){if(me===run)view.textContent='เปิด PDF ไม่ได้: '+e.message;}
  }
  input.oninput=()=>{const v=parseDate(input.value);out.textContent=v?'= '+fmtDate(v):'';};
  form.onsubmit=async e=>{
    e.preventDefault();
    const d=docs.find(x=>x.id===sel.value),v=parseDate(input.value);
    if(!d)return;
    if(!v){out.textContent='วันที่ไม่ถูกต้อง';return;}
    const l=list(),i=l.findIndex(x=>x.id===d.id),next=l[i+1]?.id;
    try{await saveDoc({...d,effectiveDate:v,updatedAt:new Date().toISOString()});docs=await allDocs();render();fill(next);}
    catch(err){out.textContent='บันทึกไม่สำเร็จ: '+err.message;}
  };
  sel.onchange=show;only.onchange=()=>fill(sel.value);
  box.querySelector('[data-x]').onclick=()=>box.close();
  box.onclose=()=>{run++;box.remove();};
  box.showModal();fill();
}

document.head.insertAdjacentHTML('beforeend',`<style>
#date-box[open]{display:flex;flex-direction:column;width:min(900px,100vw);height:100dvh;max-height:100dvh;max-width:100vw;padding:0;border:0;background:#fff;color:#222}
.dt-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;margin:0}
.dt-bar select,.dt-bar input[name=t]{flex:1;min-width:200px;font-size:16px;padding:9px;border:1px solid #bbb;border-radius:8px}
.dt-pdf{flex:1;overflow:auto;background:#eee;padding:8px;min-height:0}.dt-pdf canvas{display:block;width:100%;margin-bottom:8px}
#date-open{position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:9999;box-shadow:0 2px 10px #0003}
</style>`);
document.body.insertAdjacentHTML('beforeend','<button id="date-open" class="btn primary">📅 ใส่วันที่</button>');
document.querySelector('#date-open').onclick=openDates;
ready().then(syncSite).catch(e=>alert('โหลดข้อมูลกลางไม่สำเร็จ: '+e.message));
})();
