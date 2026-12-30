// QMR date entry. Never fetch a publicly accessible attachment backup.
(()=>{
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

function openDates(target){
  const single=target!==undefined;
  const box=document.createElement('dialog');box.id='date-box';
  box.innerHTML=`<div class="dt-bar"><select aria-label="เลือกเอกสาร"></select>
    <label><input type="checkbox" checked> เฉพาะที่ยังไม่มีวันที่</label><button class="btn" data-x>✕ ปิด</button></div>
    <div class="dt-pdf"></div>
    <form class="dt-bar"><input name="t" inputmode="text" autocomplete="off" placeholder="วว/ดด/ปปปป เช่น 30/12/2569" aria-label="Effective Date">
    <button class="btn primary">บันทึก แล้วไปฉบับถัดไป</button><output role="status"></output></form>`;
  document.body.append(box);
  const sel=box.querySelector('select'),only=box.querySelector('[type=checkbox]'),view=box.querySelector('.dt-pdf'),
    form=box.querySelector('form'),input=form.elements.t,out=form.querySelector('output');

  if(single){
    only.closest('label').hidden=true;sel.disabled=true;
    form.querySelector('button').textContent='บันทึกวันที่';
  }
  const selected=()=>docs.find(x=>single?x.id===target:!sel.options.length?false:String(x.id)===sel.value);
  const list=()=>docs.filter(d=>single?d.id===target:!only.checked||!d.effectiveDate);
  function fill(id){
    const l=list();
    sel.replaceChildren(...l.map(d=>new Option(`${d.code} — ${d.title}${d.effectiveDate?' ✓':''}`,d.id)));
    if(l.some(d=>String(d.id)===String(id)))sel.value=String(id);
    show();
  }
  async function show(){
    const d=selected();
    IsoReader.release(view);view.textContent='';out.textContent='';input.value='';input.disabled=!d;
    if(!d){view.textContent='ไม่มีเอกสารที่ต้องใส่วันที่แล้ว';return;}
    if(d.effectiveDate)input.value=d.effectiveDate.split('-').reverse().join('/');
    IsoReader.mount(view,()=>IsoPreviews.source(d),{onMissing:()=>IsoPreviews.pick(d,show)});
  }
  input.oninput=()=>{const v=parseDate(input.value);out.textContent=v?'= '+fmtDate(v):'';};
  form.onsubmit=async e=>{
    e.preventDefault();
    const d=selected(),v=parseDate(input.value);
    if(!d)return;
    if(!v){out.textContent='วันที่ไม่ถูกต้อง';return;}
    const l=list(),i=l.findIndex(x=>x.id===d.id),next=l[i+1]?.id;
    try{await saveDoc({...d,effectiveDate:v,updatedAt:new Date().toISOString()});docs=await allDocs();render();if(single)box.close();else fill(next);}
    catch(err){out.textContent='บันทึกไม่สำเร็จ: '+err.message;}
  };
  sel.onchange=show;only.onchange=()=>fill(sel.value);
  box.querySelector('[data-x]').onclick=()=>box.close();
  box.onclose=()=>{IsoReader.release(view);box.remove();};
  box.showModal();fill(target);return box;
}

document.head.insertAdjacentHTML('beforeend',`<style>
#date-box[open]{display:flex;flex-direction:column;width:min(900px,100vw);height:100dvh;max-height:100dvh;max-width:100vw;padding:0;border:0;background:#fff;color:#222}
.dt-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;margin:0}
.dt-bar select,.dt-bar input[name=t]{flex:1;min-width:200px;font-size:16px;padding:9px;border:1px solid #bbb;border-radius:8px}
.dt-pdf{flex:1;overflow:hidden;min-height:0;display:flex;flex-direction:column}
#date-open{position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:9999;box-shadow:0 2px 10px #0003}
</style>`);
document.body.insertAdjacentHTML('beforeend','<button id="date-open" class="btn primary">📅 ใส่วันที่</button>');
window.IsoDates={open:openDates};
document.querySelector('#date-open').onclick=()=>openDates();
})();
