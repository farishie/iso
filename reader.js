// Shared reader. A page provider returns rasterized, stamped JPEGs only.
// The viewer never receives a PDF URL, a public asset URL or a link to N:.
(()=>{
'use strict';
const sessions=new WeakMap();
const el=(tag,cls,txt)=>{
  const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;
};
function release(host){sessions.get(host)?.();sessions.delete(host);}
function mount(host,provider,options={}){
  release(host);
  const wrap=el('section','iso-reader'),q=s=>wrap.querySelector(s);
  wrap.innerHTML=`<div class="ir-bar">
    <div class="ir-tools"><button type="button" data-back aria-label="หน้าก่อนหน้า">‹</button>
    <label>หน้า <input type="number" inputmode="numeric" min="1" aria-label="ไปหน้าที่" value="1"></label><span data-total></span>
    <button type="button" data-forward aria-label="หน้าถัดไป">›</button></div>
    <div class="ir-tools"><button type="button" data-minus aria-label="ย่อ">−</button><button type="button" data-fit title="พอดีความกว้าง">พอดี</button><button type="button" data-plus aria-label="ขยาย">+</button>
    <button type="button" data-rotate title="หมุนตามเข็ม 90°" aria-label="หมุนตามเข็ม 90 องศา">↻</button><button type="button" data-expand title="เต็มจอ" aria-label="เต็มจอ">⛶</button></div></div>
    <div class="ir-stage" tabindex="0" aria-label="อ่านเอกสาร"><div class="ir-status" role="status">กำลังเปิดตัวอย่าง…</div></div>
    <div class="ir-bottom"><b>UNCONTROLLED COPY</b><span role="status"></span></div>`;
  host.replaceChildren(wrap);
  const stage=q('.ir-stage'),bar=q('.ir-bar'),hint=q('.ir-bottom span'),input=q('input'),prev=q('[data-back]'),next=q('[data-forward]'),fit=q('[data-fit]'),minus=q('[data-minus]'),plus=q('[data-plus]'),expand=q('[data-expand]');
  let src,page=1,zoom=100,seq=0,dead=false,turns=0;
  const rotate=q('[data-rotate]');
  function paint(image,w,h,current,angle=turns){
    const c=el('canvas'),cw=angle%2?h:w,ch=angle%2?w:h;
    c.width=cw;c.height=ch;c.setAttribute('role','img');
    c.setAttribute('aria-label','หน้า '+current+' จาก '+src.count+' · UNCONTROLLED COPY');
    const ctx=c.getContext('2d');
    ctx.translate(cw/2,ch/2);ctx.rotate(angle*Math.PI/2);ctx.drawImage(image,-w/2,-h/2);
    stage.replaceChildren(c);resize();stage.scrollTo(0,0);
  }
  rotate.onclick=()=>{
    const c=stage.querySelector('canvas');if(!c)return;
    paint(c,c.width,c.height,page,1);turns=(turns+1)%4;c.width=0;
    rotate.title='หมุนตามเข็ม 90° · ปัจจุบัน '+turns*90+'°';
  };
  const active=()=>!dead&&wrap.isConnected&&(!wrap.closest('dialog')||wrap.closest('dialog').open);
  const hide=()=>{stage.querySelectorAll('canvas').forEach(c=>c.width=0);stage.replaceChildren();};
  const close=()=>{dead=true;seq++;hide();src?.close?.();wrap.remove();};
  sessions.set(host,close);
  bar.hidden=true;
  const resize=()=>{
    const pageCanvas=stage.querySelector('canvas');
    if(pageCanvas)pageCanvas.style.width=zoom+'%';
    fit.textContent=zoom===100?'พอดี':zoom+'%';
    minus.disabled=zoom<=50;plus.disabled=zoom>=300;
  };
  function failure(err,retry){
    hide();
    const info=el('div','ir-status'),b=el('button','','ลองอีกครั้ง');
    info.append(el('strong','', 'ยังเปิดตัวอย่างไม่ได้'),el('p','',err.message||String(err)));
    if(err.pick&&options.onMissing){
      const pick=el('button','',err.permanent?'เลือก PDF ประกอบ':'เลือกไฟล์ต้นฉบับเพื่อตรวจสอบ');pick.onclick=options.onMissing;info.append(pick);
    }
    if(!err.permanent){b.onclick=retry;info.append(b);}
    stage.append(info);
  }
  async function show(n){
    if(!active()||!src)return;
    page=Math.min(src.count,Math.max(1,Math.floor(Number(n)||1)));
    const current=page,run=++seq;
    prev.disabled=page===1;next.disabled=page===src.count;input.value=page;
    hide();stage.scrollTo(0,0);
    stage.append(el('div','ir-status','กำลังเปิดหน้า '+page+'…'));
    try{
      const blob=await src.get(page);
      if(!active()||run!==seq)return;
      if(!(blob instanceof Blob)||blob.type!=='image/jpeg')throw Error('ข้อมูลภาพตัวอย่างไม่ถูกต้อง');
      const image=await createImageBitmap(blob);
      try{
        if(!active()||run!==seq)return;
        paint(image,image.width,image.height,current);
        hint.textContent=src.label||'อ่านอย่างเดียว';
        options.onPage?.(current);
      }finally{image.close();}
    }catch(e){if(active()&&run===seq)failure(e,()=>show(current));}
  }
  prev.onclick=()=>show(page-1);next.onclick=()=>show(page+1);
  input.onchange=()=>show(input.value);
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}};
  plus.onclick=()=>{zoom=Math.min(300,zoom+25);resize();};
  minus.onclick=()=>{zoom=Math.max(50,zoom-25);resize();};fit.onclick=()=>{zoom=100;resize();};
  expand.onclick=()=>{
    const on=wrap.classList.toggle('ir-large');expand.textContent=on?'ย่อจอ':'⛶';
    expand.setAttribute('aria-label',expand.title=on?'ออกจากเต็มจอ':'เต็มจอ');
    stage.focus();
  };
  let touch;
  stage.addEventListener('touchstart',e=>{
    touch=e.touches.length===1&&zoom<=100?e.touches[0]:null;
  },{passive:true});
  stage.addEventListener('touchcancel',()=>touch=null,{passive:true});
  stage.addEventListener('touchend',e=>{
    if(!touch||e.touches.length||!e.changedTouches.length)return;
    const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
    touch=null;
    if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*2&&stage.querySelector('canvas'))(dx<0?next:prev).click();
  },{passive:true});
  wrap.addEventListener('keydown',e=>{
    if(e.target.matches('input')||e.metaKey||e.altKey||e.ctrlKey)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();(e.key==='ArrowRight'?next:prev).click();}
    if(e.key==='Escape'&&wrap.classList.contains('ir-large')){e.preventDefault();e.stopPropagation();expand.click();}
  });
  Promise.resolve().then(provider).then(source=>{
    if(!active()){source.close?.();return;}
    src=source;
    if(!Number.isInteger(src.count)||src.count<=0)throw Error('ไม่พบหน้าที่อ่านได้');
    input.max=src.count;q('[data-total]').textContent='/ '+src.count;bar.hidden=false;
    hint.textContent=src.label||'';const update=()=>{if(active())hint.textContent=src.label;};src.completion?.then(update,update);show(options.startPage||1);
  }).catch(err=>{if(active())failure(err,()=>mount(host,provider,options));});
}
function open(d,provider,options={}){
  const dlg=el('dialog','ir-dialog');
  dlg.setAttribute('aria-label','อ่านเอกสาร');dlg.id='document-viewer';
  const head=el('div','ir-head'),title=el('div'),exit=el('button','ir-exit','✕ ปิด');
  title.append(el('small','',[d.code, d.revision!=null?'Rev. '+(d.revision||'00'):'',options.archived?'ฉบับเก่า • ยกเลิกแล้ว':d.status].filter(Boolean).join('   ·   ')),el('h2','',d.title||d.fileName));
  head.append(title,exit);dlg.append(head);
  if(d.code){
    const details=el('details','ir-info');
    const date=d.effectiveDate?new Date(d.effectiveDate+'T00:00:00'):null;
    const dateText=date&&!isNaN(+date)?date.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):'ยังไม่ระบุ';
    details.append(el('summary','', 'วันบังคับใช้ '+dateText+'   ·   รายละเอียดเอกสาร'));
    const grid=el('div','ir-grid');
    for(const [label,value] of [['ประเภท',/\(SP\)$/.test(d.type)?'Support Doc (SP)':d.type],['ภาษา',d.language],['แผนก',d.departments?.join(', ')||d.department],['ชื่อไฟล์',d.fileName],['หมายเหตุ',d.note]]){
      if(value){const cell=el('div');cell.append(el('small','',label),el('div','',value));grid.append(cell);}
    }
    details.append(grid);dlg.append(details);
  }
  const host=el('div','ir-host');dlg.append(host);
  if(options.actions?.length){
    const actions=el('div','ir-actions');
    for(const [text,fn] of options.actions){
      const b=el('button','',text);b.onclick=()=>{dlg.close();fn();};actions.append(b);
    }
    dlg.append(actions);
  }
  document.body.append(dlg);
  dlg.onclose=()=>{release(host);dlg.remove();};
  dlg.onclick=e=>{if(e.target===dlg) {
    const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
  }};
  exit.onclick=()=>dlg.close();
  dlg.showModal();mount(host,provider,options);
  dlg.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,textarea,select'))return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();host.querySelector(e.key==='ArrowRight'?'[data-forward]':'[data-back]')?.click();
    }
  });
  return dlg;
}
const protectedView=()=>document.querySelector('.iso-reader,dialog.pdf-tool .out ins,dialog.pdf-tool .out del')||document.body.classList.contains('read-portal');
document.addEventListener('keydown',e=>{
  if(protectedView()&&(e.ctrlKey||e.metaKey)&&(['KeyS','KeyP'].includes(e.code)||['s','p'].includes(e.key?.toLowerCase()))){e.preventDefault();e.stopImmediatePropagation();}
},true);
for(const name of ['dragstart','contextmenu','copy','cut'])document.addEventListener(name,e=>{
  if(e.target.closest?.('.iso-reader,.pdf-tool .out,.read-portal .catalog')&&!e.target.closest('input,textarea'))e.preventDefault();
},true);
window.IsoReader={mount,release,open};
})();
