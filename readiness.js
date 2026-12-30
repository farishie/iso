// Controller only. Opening this screen reads the local registry and image keys.
// Reading attachment contents and checking Cloud both require a separate click.
(()=>{
'use strict';
const H=IsoCatalog,P=IsoPreviews,S=TomsShareFiles,C=IsoCloud;
const element=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const nav=element('button','nav');nav.id='check-docs';
nav.innerHTML='<span><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 3h16v18H4zM8 8l1.5 1.5L12 7m2 2h3M8 15l1.5 1.5L12 14m2 2h3"/></svg></span><div class="nav-copy">ตรวจเอกสาร<small>ไฟล์ วันที่ และการเผยแพร่</small></div>';
nav.setAttribute('aria-label','ตรวจเอกสาร');nav.onclick=open;
document.querySelector('#preview-center').before(nav);
const dashboard=renderDashboard;
renderDashboard=function(){
  dashboard();
  const btn=element('button','btn','ตรวจเอกสาร');btn.onclick=open;
  document.querySelector('.ir-banner [data-prepare]')?.before(btn);
};
const localLabels={missing:'ขาดไฟล์',unchecked:'ยังไม่ได้ตรวจ',error:'ตรวจไฟล์ไม่ได้',pending:'รอเตรียมภาพ',companion:'ต้องแนบ PDF ประกอบ',ready:'มีภาพในเครื่อง'};
const onlineLabels={unknown:'ยังไม่ตรวจ Cloud',inactive:'ไม่ใช่ Active',unpublished:'ยังไม่เผยแพร่',stale:'ข้อมูลไม่ตรงกัน',unverified:'เผยแพร่แล้ว · รอเทียบไฟล์',published:'เผยแพร่แล้ว',manual:'เผยแพร่แล้ว · ตรวจ PDF เอง'};
const filters={all:'ทุกฉบับ',missing:'ขาดไฟล์',date:'ขาดวันที่',unchecked:'รอตรวจไฟล์',waiting:'รอภาพ / PDF',ready:'มีภาพแล้ว'};
const matches=(r,k)=>k==='all'||(k==='date'?!r.date:k==='waiting'?['pending','companion'].includes(r.state):k==='missing'?['missing','error'].includes(r.state):r.state===k);
const limit=25;
function open(){
  if(!db||document.querySelector('#readiness'))return;
  document.body.classList.remove('nav-open');
  const dlg=element('dialog');dlg.id='readiness';dlg.setAttribute('aria-labelledby','rd-title');
  dlg.innerHTML=`<header><div><small>QMR · DOCUMENT CHECK</small><h2 id="rd-title">ตรวจเอกสาร</h2></div><button data-dismiss>✕ ปิด</button></header>
  <main>
    <div class="rd-summary"></div>
    <div class="rd-tools"><button data-scan>ตรวจไฟล์ในเครื่อง</button><button data-cloud-check>ตรวจ Cloud</button><button data-sync>Cloud Sync ↗</button></div>
    <p data-report role="status">ตรวจเฉพาะข้อมูลในทะเบียนและภาพที่เก็บไว้ ยังไม่ได้เปิดไฟล์บน N:</p>
    <div class="rd-filters">
      <input type="search" placeholder="รหัส ชื่อ ภาษา หรือ Rev." aria-label="ค้นเอกสาร">
      <select data-stage aria-label="สถานะทะเบียน"></select>
      <select data-unit aria-label="แผนก"></select>
      <select data-pub aria-label="สถานะการเผยแพร่"><option value="">การเผยแพร่ทั้งหมด</option></select>
      <button data-reset>ล้างตัวกรอง</button>
    </div>
    <div class="rd-tools rd-count"><span aria-live="polite"></span><button data-select-found>เลือกผลค้นหาทั้งหมด</button><button data-clear-group>เลิกเลือก</button></div>
    <section class="rd-items" aria-label="ผลการตรวจ"></section>
  </main>
  <footer><div class="rd-pages"><button data-prev aria-label="หน้าก่อน">‹</button><span></span><button data-next aria-label="หน้าถัดไป">›</button></div>
    <button data-prepare-group disabled>เตรียมที่เลือก (0)</button></footer>`;
  const q=s=>dlg.querySelector(s),stage=q('[data-stage]'),unit=q('[data-unit]'),pub=q('[data-pub]'),find=q('input'),scan=q('[data-scan]'),cloud=q('[data-cloud-check]');
  const list=q('.rd-items'),prepare=q('[data-prepare-group]'),report=t=>q('[data-report]').textContent=t;
  const selected=new Set(),local=new WeakMap(),failed=new WeakSet();
  let group='all',page=0,rows=[],filtered=[],keys,live,owner,scanRunning=false,stop=false,readId=0;
  let cloudTime='',refreshTimer;
  const cards=Object.entries(filters).map(([k,label])=>{
    const b=element('button','',label);b.dataset.group=k;b.prepend(element('b'));
    b.onclick=()=>{group=k;resetPage();};q('.rd-summary').append(b);return b;
  });
  for(const [k,v] of Object.entries(onlineLabels))pub.add(new Option(v,k));
  function describe(d){
    const departments=getDepartments(d),key=P.refKey(d)||local.get(d),supported=P.supported(d);
    const state=H.localState({invalid:d.serverAttachment&&!S.valid(d.serverAttachment),attached:S.has(d),key,keys,supported,failed:failed.has(d)});
    let online=H.publication(d,key,live?.get(JSON.stringify(d.id)),!!live);
    if(online==='published'&&!supported)online='manual';
    return {d,departments,key,state,online,date:H.dateText(d.effectiveDate),search:H.index({...d,departments})};
  }
  function rebuild(){
    if(!dlg.open)return;
    if(owner!==C.id()){live=null;owner=null;cloudTime='';pub.value='';}
    pub.disabled=!live;
    cloud.textContent=live?'ตรวจ Cloud อีกครั้ง · '+cloudTime:'ตรวจ Cloud';
    rows=docs.map(describe).sort((a,b)=>H.compare(a.d.code,b.d.code));
    const ids=new Set(rows.map(r=>r.d.id));
    for(const id of selected)if(!ids.has(id))selected.delete(id);
    H.choices(stage,'ทุกสถานะ',rows.map(r=>r.d.status));
    H.choices(unit,'ทุกแผนก',rows.flatMap(r=>r.departments));
    draw();
  }
  async function refresh(){
    const ticket=++readId;
    try{
      const result=await P.keys();
      if(ticket!==readId)return;
      keys=new Set(result);
    }catch{keys=null;report('อ่านพื้นที่เก็บภาพไม่ได้ กรุณาตรวจการตั้งค่าเบราว์เซอร์');}
    rebuild();
  }
  const updated=()=>{if(!dlg.open)return;clearTimeout(refreshTimer);refreshTimer=setTimeout(refresh,180);};
  function summary(){
    const inView=filtered.reduce((n,r)=>n+Number(selected.has(r.d.id)),0);
    q('.rd-count span').textContent='พบ '+filtered.length+' รายการ'+(selected.size>inView?' · เลือกนอกตัวกรอง '+(selected.size-inView):'');
    prepare.textContent='เตรียมที่เลือก ('+selected.size+')';prepare.disabled=!selected.size;
    q('[data-clear-group]').disabled=!selected.size;q('[data-select-found]').disabled=!filtered.length||inView===filtered.length;
  }
  function action(label,data,fn){
    const b=element('button','',label);b.dataset[data]='';b.onclick=fn;return b;
  }
  function after(child,callback){
    child?.addEventListener('close',()=>{if(dlg.open)callback();},{once:true});
  }
  function inspect(d){
    const child=IsoReader.open(d,()=>P.source(d),{onMissing:()=>P.pick(d,()=>{
      if(child.open){child.close();inspect(d);}
    })});
    after(child,refresh);
    if(!P.refKey(d)&&S.has(d))P.identity(d).then(key=>{local.set(d,key);failed.delete(d);},()=>failed.add(d)).finally(updated);
  }
  function item(r){
    const {d,state,date,online,departments}=r;
    const box=element('article','rd-row'),label=element('label'),check=element('input');
    check.type='checkbox';check.checked=selected.has(d.id);
    check.onchange=()=>{if(check.checked)selected.add(d.id);else selected.delete(d.id);summary();};
    const content=element('span');
    content.append(element('b','',d.code+' · Rev. '+(d.revision||'00')),element('strong','',d.title),
      element('small','',[d.status,d.language,...departments].filter(Boolean).join(' · ')));
    label.append(check,content);
    const badges=element('div','rd-badges');
    badges.append(element('span',state,localLabels[state]),element('span',online,onlineLabels[online]));
    const buttons=element('div','rd-tools');
    if(S.has(d))buttons.append(action('ดูตัวอย่าง','inspect',()=>inspect(d)));
    const dt=action(date||'+ ใส่วันที่','date',()=>after(IsoDates.open(d.id),()=>{
      live=null;pub.value='';report('ตรวจ Cloud อีกครั้งเพื่อดูสถานะหลังแก้ไข');refresh();
    }));
    if(!date)dt.className='rd-missing';
    buttons.append(dt,action('แก้ไข','modify',()=>{dlg.close();addForm(d);}));
    box.append(label,badges,buttons);
    return box;
  }
  function draw(){
    const terms=H.words(find.value);
    const subset=rows.filter(r=>(!stage.value||stage.value===r.d.status)&&(!unit.value||r.departments.includes(unit.value))&&
      (!pub.value||pub.value===r.online)&&H.match(r.search,terms));
    for(const b of cards){
      const k=b.dataset.group;b.setAttribute('aria-pressed',String(group===k));
      b.querySelector('b').textContent=subset.filter(r=>matches(r,k)).length;
    }
    filtered=subset.filter(r=>matches(r,group));
    const pages=Math.max(1,Math.ceil(filtered.length/limit));page=Math.max(0,Math.min(page,pages-1));
    list.replaceChildren(...filtered.slice(page*limit,(page+1)*limit).map(item));
    if(!filtered.length)list.append(element('p','rd-none','ไม่พบเอกสารในกลุ่มนี้'));
    q('[data-prev]').disabled=!page;q('[data-next]').disabled=page+1===pages;
    q('.rd-pages span').textContent=(page+1)+' / '+pages;
    summary();
  }
  function resetPage(){page=0;draw();}
  function turn(by){page+=by;draw();list.scrollIntoView({block:'start'});}
  q('[data-prev]').onclick=()=>turn(-1);q('[data-next]').onclick=()=>turn(1);
  for(const field of [stage,unit,find,pub])field.oninput=resetPage;
  q('[data-reset]').onclick=()=>{stage.value=unit.value=find.value=pub.value='';group='all';resetPage();};
  q('[data-select-found]').onclick=()=>{for(const r of filtered)selected.add(r.d.id);draw();};
  q('[data-clear-group]').onclick=()=>{selected.clear();draw();};
  prepare.onclick=()=>{
    if(!selected.size)return;
    stop=true;
    after(IsoPreviewCenter.openSelection([...selected]),()=>{
      live=null;pub.value='';report('ตรวจ Cloud อีกครั้งเพื่อดูรายการเผยแพร่ล่าสุด');refresh();
    });
  };
  scan.onclick=async()=>{
    if(scanRunning){stop=true;return;}
    const pending=docs.filter(d=>!d.serverAttachment&&S.has(d)&&!local.has(d));
    if(!pending.length){report('ไม่มีไฟล์ในเบราว์เซอร์ที่รอตรวจ จะแสดงภาพที่มีในเครื่องนี้ โดยไม่เชื่อม N:');await refresh();return;}
    stop=false;scanRunning=true;scan.textContent='หยุดตรวจ';cloud.disabled=true;
    let n=0,errors=0;
    for(const d of pending){
      if(stop||!dlg.open)break;
      report('กำลังเทียบไฟล์ในเบราว์เซอร์กับภาพที่เก็บไว้ '+(++n)+' / '+pending.length);
      try{local.set(d,await P.identity(d));failed.delete(d);}catch{failed.add(d);errors++;}
      if(n%20===0){rebuild();await new Promise(r=>setTimeout(r,0));}
    }
    scanRunning=false;scan.textContent='ตรวจไฟล์ในเครื่อง';cloud.disabled=false;
    report((stop?'หยุดตรวจแล้ว · ':'')+'ตรวจไฟล์ในเบราว์เซอร์ '+n+' รายการ · ตรวจไม่ได้ '+errors+' · ไม่ได้เปิดต้นฉบับบน N:');refresh();
  };
  function sync(){
    stop=true;C.open();after(document.querySelector('.iso-cloud-dialog'),()=>{
      live=null;pub.value='';report('กดตรวจ Cloud เพื่อเปรียบเทียบกับรายการที่เผยแพร่ล่าสุด');refresh();
    });
  }
  q('[data-sync]').onclick=sync;
  cloud.onclick=async()=>{
    const id=C.id();if(!id){sync();return;}
    cloud.disabled=scan.disabled=true;live=null;owner=id;pub.value='';rebuild();report('กำลังตรวจการเผยแพร่…');
    try{
      const results=await IsoPages.list(()=>{if(C.id()!==id)throw Error('บัญชีเปลี่ยนแล้ว');return C.token();},id);
      if(!dlg.open||C.id()!==id)return;
      live=new Map(results.map(row=>[row.doc_key,row]));
      cloudTime=new Date().toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'});
      const ids=new Set(docs.map(d=>JSON.stringify(d.id))),extra=results.filter(r=>!ids.has(r.doc_key)).length;
      report('เผยแพร่อยู่ '+live.size+' รายการ'+(extra?' · ไม่มีในทะเบียนเครื่องนี้ '+extra:'')+' · เทียบเฉพาะข้อมูลและรหัสต้นฉบับ ต้องตรวจ PDF ประกอบเอง');
    }catch(e){report('ยังตรวจ Cloud ไม่สำเร็จ · '+e.message);}
    finally{cloud.disabled=scan.disabled=false;rebuild();}
  };
  q('[data-dismiss]').onclick=()=>dlg.close();
  dlg.onclose=()=>{stop=true;clearTimeout(refreshTimer);window.removeEventListener('iso-preview-ready',updated);dlg.remove();};
  document.body.append(dlg);dlg.showModal();window.addEventListener('iso-preview-ready',updated);rebuild();refresh();
}
})();
