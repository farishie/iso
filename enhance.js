// ค้นหาเอกสารและโหมดมือถือ
const EMPTY={q:"",type:"",dep:"",status:"",lang:"",file:"",sort:"code"};
let F={...EMPTY};
const squash=v=>String(v??"").normalize("NFKC").toLowerCase().replace(/[\s\-_./]+/g,"");
function findDocs(){
  const words=F.q.split(/\s+/).map(squash).filter(Boolean);
  const list=docs.filter(d=>{
    const text=squash([d.code,d.title,d.type,d.language,getDepartments(d).join(" "),d.note,d.fileName].join(" "));
    return words.every(w=>text.includes(w))
      &&(!F.type||d.type===F.type)
      &&(!F.dep||getDepartments(d).includes(F.dep))
      &&(!F.file||TomsShareFiles.has(d)===(F.file==="yes"))
      &&(!F.lang||(d.language||"ไม่ระบุ")===F.lang)
      &&(!F.status||(F.status==="other"?!["Active","Review"].includes(d.status):d.status===F.status));
  });
  const by={code:(a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}),title:(a,b)=>a.title.localeCompare(b.title,"th"),updated:(a,b)=>(b.updatedAt||"").localeCompare(a.updatedAt||"")};
  return list.sort(by[F.sort]);
}
function showResults(){
  const list=findDocs();
  $("#result-count").textContent=`พบ ${list.length} จาก ${docs.length} รายการ`;
  $("#doc-rows").innerHTML=list.length?tableRows(list):`<tr><td colspan="20"><div class="empty">ไม่พบเอกสาร ลองใช้คำค้นสั้นลง หรือกด “ล้างตัวกรอง”</div></td></tr>`;
}
renderDocuments=function(status){
  if(status)F={...EMPTY,status:status==="all"?"":status==="Draft"?"other":status};
  const select=(key,first,items)=>`<select data-f="${key}" aria-label="${first}"><option value="">${first}</option>${items.map(([v,t])=>`<option value="${esc(v)}" ${F[key]===v?"selected":""}>${esc(t)}</option>`).join("")}</select>`;
  const same=a=>a.map(x=>[x,x]);
  const deps=[...new Set(docs.flatMap(getDepartments))].sort();
  shell("Document Center",`<div class="section-head"><h2>ทะเบียนควบคุมเอกสาร</h2><div class="toolbar"><button class="btn" data-go="bulk">⇧ Bulk Upload</button><button class="btn primary" data-action="add">＋ เพิ่มเอกสาร</button></div></div>
  <div class="filters"><input class="search" id="q" data-f="q" type="search" value="${esc(F.q)}" placeholder="🔍 พิมพ์รหัส ชื่อ หรือแผนก (หลายคำได้)">
  ${select("type","ทุกประเภท",same(TYPE_OPTIONS))}${select("dep","ทุกแผนก",same(deps))}
  ${select("status","ทุกสถานะ",[["Active","Active"],["Review","Review"],["other","Draft / อื่น ๆ"],["Draft","Draft"],["Obsolete","Obsolete"]])}
  ${select("lang","ทุกภาษา",same(["ไทย","English","ไม่ระบุ"]))}
  ${select("file","ไฟล์แนบ: ทั้งหมด",[["no","ยังไม่มีไฟล์"],["yes","มีไฟล์แล้ว"]])}
  <select data-f="sort" aria-label="เรียงตาม">${[["code","เรียงตามรหัส"],["title","เรียงตามชื่อ"],["updated","แก้ไขล่าสุดก่อน"]].map(([v,t])=>`<option value="${v}" ${F.sort===v?"selected":""}>${t}</option>`).join("")}</select>
  <button class="btn" id="clear-f">ล้างตัวกรอง</button></div>
  <p class="muted" id="result-count" aria-live="polite"></p>
  <div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Language</th><th>Document Title</th><th>Type</th><th>Department(s)</th><th>Rev.</th><th>Status</th><th>Effective Date</th><th>จัดการ</th></tr></thead><tbody id="doc-rows"></tbody></table></div></div>`);
  document.querySelectorAll("[data-f]").forEach(el=>el.oninput=()=>{F[el.dataset.f]=el.value;showResults();});
  $("#clear-f").onclick=()=>{F={...EMPTY};renderDocuments();};
  showResults();
};
// ช่องค้นหาด้านบน ใช้ได้ทุกหน้า
const quick=document.createElement("input");
quick.type="search";quick.className="search top-search";quick.placeholder="🔍 ค้นหา แล้วกด Enter";
quick.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing&&db){F={...EMPTY,q:quick.value};quick.value="";quick.blur();go("documents");}};
$(".top-actions").before(quick);
// ใส่ชื่อคอลัมน์ให้ทุกช่อง เพื่อแสดงเป็นการ์ดบนมือถือ
new MutationObserver(()=>document.querySelectorAll("table").forEach(t=>{
  const heads=[...t.querySelectorAll("th")].map(h=>h.textContent);
  t.querySelectorAll("tbody tr").forEach(r=>[...r.cells].forEach((c,i)=>c.dataset.label=c.colSpan>1?"":heads[i]||""));
})).observe($("#content"),{childList:true,subtree:true});

// เตือนสำรองข้อมูลและกำหนดทบทวนบนหน้า Dashboard
const BACKUP_KEY="toms_last_backup";
const readBackup=()=>{try{return Number(localStorage.getItem(BACKUP_KEY))||0;}catch{return 0;}};
const baseDashboard=renderDashboard;
renderDashboard=function(){
  baseDashboard();
  const last=readBackup(),days=Math.floor((Date.now()-last)/86400000);
  let html="";
  if(docs.length&&(!last||days>=7))html+=`<div class="notice">💾 ${last?`สำรองข้อมูลครั้งล่าสุดเมื่อ ${days} วันก่อน`:"ยังไม่มีบันทึกการสำรองข้อมูล"} <button class="btn" data-action="export">สำรองตอนนี้</button></div>`;
  $("#content").insertAdjacentHTML("afterbegin",html);
};
const baseExport=exportBackup;
exportBackup=async function(){
  await baseExport();
  try{localStorage.setItem(BACKUP_KEY,String(Date.now()));}catch{}
  if(currentPage==="dashboard")render();
};
// ส่งออกรายการที่กรองอยู่เป็น CSV
function exportList(){
  const cell=v=>{let s=String(v??"");if(/^[=+\-@]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`;};
  const rows=[["Document No.","Language","Document Title","Document Type","Departments","Revision","Status","Effective Date"],
    ...findDocs().map(d=>[d.code,d.language||"ไม่ระบุ",d.title,d.type,getDepartments(d).join("; "),d.revision||"00",d.status||"Draft",d.effectiveDate])];
  download(new Blob(["\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),`TOMS-Document-List-${new Date().toISOString().slice(0,10)}.csv`);
}
const baseDocuments=renderDocuments;
renderDocuments=function(status){
  baseDocuments(status);
  const b=document.createElement("button");
  b.className="btn";b.textContent="⇩ ส่งออกรายการ (CSV)";b.onclick=exportList;
  $("#content .toolbar").prepend(b);
};

// Large-backup restore: validate/preview in one bounded-memory pass, then
// apply the approved plan one record at a time in a second pass.
function backupRecord(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||
     typeof raw.code!=="string"||!raw.code.trim()||
     typeof raw.title!=="string"||!raw.title.trim())throw Error("พบรายการที่ไม่มีรหัสหรือชื่อเอกสาร");
  if(raw.id!=null&&typeof raw.id!=="string"&&typeof raw.id!=="number")throw Error("ID เอกสารไม่ถูกต้อง");
  if(raw.revisionHistory!=null&&!Array.isArray(raw.revisionHistory))throw Error("Revision History ไม่ถูกต้อง");
  let bytes=0;
  for(const x of [raw,...(raw.revisionHistory||[])]){
    if(!x||typeof x!=="object"||Array.isArray(x))throw Error("ข้อมูล Revision ไม่ถูกต้อง");
    const v=x.attachment;
    if(v==null)continue;
    const streamedSize=TomsBackupStream.attachmentSize(v);
    if(streamedSize!==null){bytes+=streamedSize;continue;}
    if(typeof v==="string"){
      if(v.length%4!==0||/[^A-Za-z0-9+/=]/.test(v)||/=[^=]/.test(v)||/={3,}$/.test(v))throw Error("ไฟล์แนบ Base64 ไม่สมบูรณ์ใน "+raw.code);
      bytes+=v.length/4*3-(v.endsWith("==")?2:v.endsWith("=")?1:0);
    }else if(Array.isArray(v)){
      if(v.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error("ไฟล์แนบแบบเดิมไม่สมบูรณ์ใน "+raw.code);
      bytes+=v.length;
    }else throw Error("ชนิดไฟล์แนบไม่รองรับใน "+raw.code);
  }
  return bytes;
}
function backupProgress(phase){
  let last=-1;
  return (read,total)=>{
    const pct=Math.min(100,Math.floor(read/total*100));
    if(pct===last)return;last=pct;
    document.querySelectorAll('[data-action="import"][aria-busy="true"]').forEach(b=>{b.textContent=phase+" "+pct+"%";});
  };
}
function backupPlanKey(d){return docKey(d.code,normalizeDocumentType(d.type),d.language,d.title);}
function backupSnapshot(list){
  return JSON.stringify(list.map(d=>[typeof d.id,d.id,d.updatedAt||"",backupPlanKey(d),d.revision||""]).sort((a,b)=>String(a[1]).localeCompare(String(b[1]))));
}
function backupSize(bytes){
  return bytes>=1024**3?(bytes/1024**3).toFixed(2)+" GiB":(bytes/1024**2).toFixed(1)+" MiB";
}
importBackup=async function(file){
  let written=0,trashWritten=0,writing=false;
  try{
    if(!db)throw Error("ฐานข้อมูลยังไม่พร้อม กรุณารอสักครู่");
    if(!window.TomsBackupStream?.attachmentStreaming)throw Error("โมดูลอ่านไฟล์เวอร์ชันใหม่ยังไม่พร้อม กรุณา Ctrl+F5 แล้วลองใหม่");
    const baseline=await allDocs(),snapshot=backupSnapshot(baseline);
    const byId=new Map(baseline.map(d=>[d.id,d])),ids=new Set(byId.keys()),owner=new Map(baseline.map(d=>[backupPlanKey(d),d.id]));
    const seenIds=new Set(),plan=[],trashPlan=[],trashKeys=new Set();
    let added=0,replaced=0,skipped=0,attachmentBytes=0;
    const now=new Date().toISOString();
    const scanned=await TomsBackupStream.walk(file,{
      documents(raw,index){
        const recordBytes=backupRecord(raw);
        attachmentBytes+=recordBytes;
        const id=raw.id||crypto.randomUUID(),type=normalizeDocumentType(raw.type);
        const key=backupPlanKey({...raw,type});
        if(seenIds.has(id))throw Error("พบ ID เอกสารซ้ำในไฟล์สำรอง: "+raw.code);
        seenIds.add(id);
        const previous=byId.get(id);
        if(owner.has(key)&&owner.get(key)!==id){plan[index]=null;skipped++;return;}
        if(previous){
          const oldKey=backupPlanKey(previous);
          if(oldKey!==key&&owner.get(oldKey)===id)owner.delete(oldKey);
        }
        ids.has(id)?replaced++:added++;
        ids.add(id);owner.set(key,id);
        plan[index]={id,key,type,updatedAt:raw.updatedAt||now,rawId:raw.id,recordBytes};
      },
      trash(t,index){
        if(!t.doc||typeof t.key!=="string"||!t.key.startsWith("trash:"))throw Error("รูปแบบถังขยะไม่ถูกต้อง");
        const recordBytes=backupRecord(t.doc);
        attachmentBytes+=recordBytes;
        if(t.doc.id==null||t.key!=="trash:"+t.doc.id)throw Error("ID ถังขยะไม่ถูกต้อง");
        if(trashKeys.has(t.key))throw Error("พบรายการถังขยะซ้ำ");
        trashKeys.add(t.key);trashPlan[index]={key:t.key,id:t.doc.id,recordBytes};
      }
    },{attachmentMode:"summary",onProgress:backupProgress("กำลังตรวจไฟล์")});
    if(attachmentBytes>0)TomsShareFiles.requireRoot();
    if(replaced&&baseline.some(d=>[d,...(d.revisionHistory||[])].some(x=>x.serverAttachment)))throw Error("ทะเบียนมีพาธ Shared Folder แล้ว กรุณาใช้ กู้ไฟล์แนบไป Shared Folder เพื่อไม่ให้พาธเดิมถูกทับ");
    const eligibleTrash=trashPlan.filter(t=>t&&!ids.has(t.id)).length;
    const summary=[
      "ตรวจสอบไฟล์สำรองสำเร็จ ("+backupSize(file.size)+")",
      "วันที่สำรอง "+fmtDate(scanned.header.exportedAt),
      "เอกสารทั้งหมด "+scanned.counts.documents+" รายการ",
      "ไฟล์แนบรวมฉบับเก่า/ถังขยะโดยประมาณ "+backupSize(attachmentBytes),
      "เพิ่มใหม่ "+added+" รายการ",
      "เขียนทับ ID เดิม "+replaced+" รายการ",
      "ข้ามเพราะซ้ำ "+skipped+" รายการ",
      "นำเข้าถังขยะ "+eligibleTrash+" รายการ",
      "",
      "ระบบจะอ่านไฟล์ทีละส่วน ไม่ลบรายการอื่นในทะเบียน",
      "กรุณาสำรองข้อมูลปัจจุบันไว้ก่อน หากพื้นที่ไม่พอหรือหยุดระหว่างบันทึก อาจนำเข้าได้บางส่วน",
      "ต้องการนำเข้าตามรายการนี้หรือไม่?"
    ].join("\n");
    if(!confirm(summary))return;
    if(backupSnapshot(await allDocs())!==snapshot)throw Error("ทะเบียนมีการเปลี่ยนแปลงระหว่างตรวจสอบ กรุณาเริ่มนำเข้าใหม่");
    writing=true;
    window.restoring=true;
    const applied=await TomsBackupStream.walk(file,{
      async documents(raw,index){
        const p=plan[index];
        if(!p)return;
        if(raw.id!==p.rawId||backupPlanKey(raw)!==p.key||(raw.updatedAt||now)!==p.updatedAt||backupRecord(raw)!==p.recordBytes)throw Error("ไฟล์สำรองเปลี่ยนแปลงระหว่างนำเข้า กรุณาเลือกไฟล์ใหม่");
        // Decoded files go to the selected Shared Folder; only metadata enters IndexedDB.
        const d=deserializeDoc({...raw,id:p.id,updatedAt:p.updatedAt,type:p.type});
        await saveDoc(await TomsShareFiles.externalize(d));written++;
      },
      async trash(t,index){
        const p=trashPlan[index];
        if(!p||p.key!==t.key||p.id!==t.doc?.id)throw Error("รายการถังขยะเปลี่ยนแปลงระหว่างนำเข้า");
        if(ids.has(p.id))return;
        if(backupRecord(t.doc)!==p.recordBytes)throw Error("ขนาดไฟล์แนบถังขยะเปลี่ยนแปลง");
        const restored=await TomsShareFiles.externalize(deserializeDoc(t.doc));
        await done("readwrite",tx=>{tx.objectStore("settings").put({...t,doc:toBlobs(restored)});});
        trashWritten++;
      }
    },{
      attachmentMode:(section,index)=>section==="documents"?(plan[index]?"blob":"summary"):(trashPlan[index]&&!ids.has(trashPlan[index].id)?"blob":"summary"),
      onProgress:backupProgress("กำลังนำเข้า")
    });
    if(applied.counts.documents!==scanned.counts.documents||applied.counts.trash!==scanned.counts.trash)throw Error("จำนวนรายการในไฟล์เปลี่ยนแปลง");
    docs=await allDocs();render();
    alert("นำเข้าสำเร็จ "+written+" รายการ"+(trashWritten?" และถังขยะ "+trashWritten+" รายการ":"")+(skipped?" (ข้ามซ้ำ "+skipped+" รายการ)":""));
  }catch(e){
    if(writing){try{docs=await allDocs();render();}catch{}}
    alert("นำเข้าไม่สำเร็จ: "+(e?.message||e)+(writing?"\nบันทึกสำเร็จก่อนหยุด "+written+" รายการ และถังขยะ "+trashWritten+" รายการ ข้อมูลอื่นไม่ได้ถูกลบ สามารถตรวจสอบและนำเข้าใหม่ได้":"\nยังไม่มีการเปลี่ยนแปลงเอกสารในทะเบียน"));
  }finally{
    if(writing)window.restoring=false;
  }
};

// เพิ่มเอกสารเร็วขึ้น: จำค่าล่าสุด บันทึกแล้วเพิ่มต่อ และทำสำเนา
const KEEP=["type","departments","language"];
let lastUsed={};
const baseForm=addForm;
addForm=function(existing,preset){
  baseForm(existing);
  const form=$("#doc-form"),save=form.querySelector("[type=submit]");
  if(!existing)Object.entries(preset||lastUsed).forEach(([k,v])=>{if(v)form.elements[k].value=v;});
  const extra=document.createElement("button");
  extra.className="btn";extra.textContent=existing?"📑 ทำสำเนาเป็นรายการใหม่":"➕ บันทึกแล้วเพิ่มต่อ";
  extra.type=existing?"button":"submit";
  if(existing)extra.onclick=()=>addForm(undefined,Object.fromEntries([...KEEP,"code","title"].map(k=>[k,form.elements[k].value])));
  save.after(extra);
  const base=form.onsubmit;
  form.onsubmit=async e=>{
    const again=!existing&&e.submitter===extra,values=Object.fromEntries(KEEP.map(k=>[k,form.elements[k].value]));
    save.disabled=true;if(!existing)extra.disabled=true;
    await base(e);
    if(form.isConnected){save.disabled=extra.disabled=false;return;}
    lastUsed=values;if(again){addForm();$("#doc-form").elements.code.focus();}
  };
};
// แนบไฟล์หลายรายการให้เอกสารที่ยังไม่มีไฟล์ โดยจับคู่จากชื่อไฟล์
const picker=document.createElement("input");picker.type="file";picker.multiple=true;picker.hidden=true;picker.id="match-files";document.body.append(picker);
picker.onchange=async()=>{
  const pairs=[],left=[],used=new Set();
  for(const file of picker.files){
    const name=baseName(file.name).toLowerCase();
    const hit=docs.filter(d=>{const c=d.code.toLowerCase();return !TomsShareFiles.has(d)&&(name===c||name.startsWith(c+" ")||name.startsWith(c+"_"));});
    if(hit.length===1&&!used.has(hit[0].id)){used.add(hit[0].id);pairs.push([hit[0],file]);}else left.push(file.name);
  }
  picker.value="";
  const note=left.length?`\n\nจับคู่ไม่ได้ ${left.length} ไฟล์ (ให้แนบเองในหน้าแก้ไข):\n${left.slice(0,8).join("\n")}`:"";
  if(!pairs.length){alert("ไม่พบคู่ที่แนบได้"+note);return;}
  if(!confirm(`จะแนบ ${pairs.length} ไฟล์:\n${pairs.slice(0,8).map(([d,f])=>`${d.code} ← ${f.name}`).join("\n")}${note}`))return;
  try{for(const [d,f] of pairs)await saveDoc({...d,...await TomsShareFiles.fields(f),updatedAt:new Date().toISOString()});}catch(err){alert("แนบไม่สำเร็จ: "+err.message);}
  docs=await allDocs();render();
};
const listPage=renderDocuments;
renderDocuments=function(status){
  listPage(status);
  const b=document.createElement("button");b.className="btn";b.textContent="📎 แนบไฟล์หลายรายการ";b.onclick=()=>picker.click();
  $("#content .toolbar").prepend(b);
};
const home=renderDashboard;
renderDashboard=function(){
  home();
  const none=docs.filter(d=>!TomsShareFiles.has(d)&&d.status!=="Obsolete").length;
  if(!none)return;
  $("#content").insertAdjacentHTML("afterbegin",`<div class="notice">📎 มี ${none} เอกสารที่ยังไม่มีไฟล์แนบ <button class="btn" id="show-missing">ดูรายการ</button></div>`);
  $("#show-missing").onclick=()=>{F={...EMPTY,file:"no"};go("documents");};
};
// รายงานสำหรับ Audit
let reportDep="";
function renderReport(){
  const deps=[...new Set(docs.flatMap(getDepartments))].sort();
  const list=docs.filter(d=>!reportDep||getDepartments(d).includes(reportDep));
  const table=(heads,rows)=>`<div class="panel"><div class="table-wrap"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join(""):`<tr><td colspan="${heads.length}">ไม่มีรายการ</td></tr>`}</tbody></table></div></div>`;
  const states=["Active","Review","Draft","Obsolete"];
  const summary=[...new Set(list.map(d=>d.type||"—"))].map(t=>{const g=list.filter(d=>(d.type||"—")===t);return [t,...states.map(x=>g.filter(d=>(d.status||"Draft")===x).length),g.length];});
  const day=v=>v?new Date(v+"T00:00:00").toLocaleDateString("en-GB"):"—";
  const rows=a=>a.map(d=>[d.code,d.title,d.language||"ไม่ระบุ",getDepartments(d).join(", "),d.revision||"00",d.status||"Draft",day(d.effectiveDate)]);
  const heads=["รหัส","ชื่อเอกสาร","ภาษา","แผนก","Rev.","สถานะ","วันบังคับใช้"];
  const byDep=(reportDep?[reportDep]:deps).map(x=>{const g=list.filter(d=>getDepartments(d).includes(x));return [x,...states.map(st=>g.filter(d=>(d.status||"Draft")===st).length),g.length];});
  const issues=list.filter(d=>d.status!=="Obsolete").map(d=>[d.code,d.title,getDepartments(d).join(", "),[!TomsShareFiles.has(d)&&"ไม่มีไฟล์",!d.effectiveDate&&"ไม่มีวันบังคับใช้"].filter(Boolean).join(", ")]).filter(r=>r[3]);
  shell("Audit Report",`<div class="section-head no-print"><select id="report-dep" class="search"><option value="">ทุกแผนก</option>${deps.map(d=>`<option ${d===reportDep?"selected":""}>${esc(d)}</option>`).join("")}</select><button class="btn primary" id="print">🖨️ พิมพ์ / บันทึกเป็น PDF</button></div>
  <h2>ทะเบียนควบคุมเอกสาร ${reportDep?`แผนก ${esc(reportDep)}`:"ทุกแผนก"}</h2><p>ข้อมูล ณ วันที่ ${new Date().toLocaleDateString("en-GB")} รวม ${list.length} รายการ</p>
  <div class="no-print"><h3>ต้องดำเนินการก่อน Audit (${issues.length})</h3><p class="muted">ใช้ตรวจภายใน ไม่รวมในฉบับพิมพ์</p>${table(["รหัส","ชื่อเอกสาร","แผนก","สิ่งที่ขาด / ต้องแก้"],issues)}</div>
  <h3>สรุปตามแผนก</h3>${table(["แผนก",...states,"รวม"],byDep)}<p class="muted">เอกสารที่ใช้หลายแผนกจะนับในทุกแผนกนั้น</p>
  <h3>สรุปตามประเภท</h3>${table(["ประเภท",...states,"รวม"],summary)}
  <h3>เอกสารในระบบ</h3>${table(heads,rows(list.filter(d=>d.status!=="Obsolete")))}
  <h3>เอกสารยกเลิก (Obsolete)</h3>${table(heads,rows(list.filter(d=>d.status==="Obsolete")))}`);
  $("#report-dep").onchange=e=>{reportDep=e.target.value;renderReport();};
  $("#print").onclick=()=>window.print();
}
const baseRender=render;
render=function(){if(currentPage==="report"){docs.sort((a,b)=>a.code.localeCompare(b.code));renderReport();}else baseRender();};
const nav=document.createElement("button");nav.className="nav";nav.dataset.page="report";nav.innerHTML="<span>🖨️</span> Audit Report";
$('[data-page="backup"]').before(nav);

// ถังขยะ: เก็บเอกสารที่ลบไว้ใน store "settings"
const done=(mode,work)=>new Promise((res,rej)=>{const tx=db.transaction(["documents","settings"],mode),r=work(tx);tx.oncomplete=()=>{if(mode==="readwrite")window.dispatchEvent(new Event("iso-data-changed"));res(r?.result);};tx.onerror=tx.onabort=()=>rej(tx.error||Error("การทำงาน IndexedDB ถูกยกเลิก"));});
deleteDoc=id=>done("readwrite",tx=>{const st=tx.objectStore("documents"),g=st.get(id);g.onsuccess=()=>{if(g.result)tx.objectStore("settings").put({key:"trash:"+id,doc:g.result,deletedAt:new Date().toISOString()});st.delete(id);};});
const readTrash=async()=>(await done("readonly",tx=>tx.objectStore("settings").getAll())).filter(x=>x.key.startsWith("trash:"));
const baseBackup=renderBackup;
renderBackup=async function(){
  baseBackup();
  const items=await readTrash();
  if(currentPage!=="backup")return;
  $("#content").insertAdjacentHTML("beforeend",`<div class="section-head"><h2>ถังขยะ (${items.length})</h2></div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Document Title</th><th>ลบเมื่อ</th><th></th></tr></thead><tbody>${items.length?items.map(x=>`<tr><td>${esc(x.doc.code)}</td><td>${esc(x.doc.title)}</td><td>${fmtDate(x.deletedAt)}</td><td><button class="btn" data-restore="${esc(x.key)}">♻️ กู้คืน</button></td></tr>`).join(""):`<tr><td colspan="4"><div class="empty">ถังขยะว่าง</div></td></tr>`}</tbody></table></div></div>`);
  document.querySelectorAll("[data-restore]").forEach(b=>b.onclick=async()=>{
    const item=items.find(x=>x.key===b.dataset.restore),d=item.doc,key=x=>docKey(x.code,x.type,x.language,x.title);
    if(docs.some(x=>x.id===d.id||key(x)===key(d))){alert("มีเอกสารนี้ในทะเบียนแล้ว จึงไม่กู้คืนซ้ำ");return;}
    b.disabled=true;
    await done("readwrite",tx=>{tx.objectStore("documents").put(d);tx.objectStore("settings").delete(item.key);});
    docs=await allDocs();render();
  });
};
// ปุ่มออก Revision ใหม่ในหน้าแก้ไข
const editForm=addForm;
addForm=function(existing,preset){
  editForm(existing,preset);
  if(!existing)return;
  const form=$("#doc-form"),b=document.createElement("button");
  b.type="button";b.className="btn";b.textContent="🔁 ออก Rev. ใหม่";
  b.onclick=()=>{
    const old=String(existing.revision||"00"),field=form.elements.revision;
    if(!/^\d+$/.test(old)){field.focus();alert("เลข Rev. นี้ไม่ใช่ตัวเลข กรุณาพิมพ์เลขใหม่เอง");return;}
    field.value=String(Number(old)+1).padStart(old.length,"0");
    form.elements.status.value="Draft";form.elements.effectiveDate.value="";form.elements.revisionChangeNote.value="";
    form.elements.revisionChangeNote.focus();
    alert(`เตรียม Rev. ${field.value} แล้ว\nกรอกรายละเอียดการเปลี่ยนแปลง เลือกไฟล์ใหม่ (ถ้าไม่เลือกจะใช้ไฟล์เดิม) แล้วกดบันทึกข้อมูล`);
  };
  form.querySelector("[type=submit]").after(b);
};

// Backup แบบกะทัดรัด: ไฟล์แนบเป็น base64 รวมถังขยะ และยังอ่านไฟล์สำรองแบบเดิมได้
encodeAttachment=value=>{
  if(!value)return null;
  const u=new Uint8Array(value),parts=[];
  for(let i=0;i<u.length;i+=32768)parts.push(String.fromCharCode(...u.subarray(i,i+32768)));
  return btoa(parts.join(""));
};
const oldDeserialize=deserializeDoc;
deserializeDoc=raw=>{
  const decode=v=>typeof v==="string"?(window.TomsBackupStream?TomsBackupStream.decodeAttachment(v):Uint8Array.from(atob(v),c=>c.charCodeAt(0)).buffer):v;
  return oldDeserialize({...raw,attachment:decode(raw.attachment),revisionHistory:(raw.revisionHistory||[]).map(h=>({...h,attachment:decode(h.attachment)}))});
};
exportBackup=async function(){
  try{
    const trash=await readTrash();
    // แปลงทีละรายการ เพื่อไม่ต้องสร้างข้อความก้อนใหญ่ก้อนเดียว
    const parts=[`{"app":"TOMS ISO Digital Center","formatVersion":3,"exportedAt":"${new Date().toISOString()}","documents":[`];
    for(const [i,d] of docs.entries())parts.push((i?",":"")+JSON.stringify(serializeDoc(await toBuffers(d))));
    parts.push('],"trash":[');
    for(const [i,t] of trash.entries())parts.push((i?",":"")+JSON.stringify({...t,doc:serializeDoc(await toBuffers(t.doc))}));
    parts.push("]}");
    download(new Blob(parts,{type:"application/json"}),`TOMS-ISO-Backup-${new Date().toISOString().slice(0,10)}.json`);
    try{localStorage.setItem(BACKUP_KEY,String(Date.now()));}catch{}
    if(currentPage==="dashboard")render();
  }catch(e){alert("สำรองข้อมูลไม่สำเร็จ: "+e.message);}
};

// นำเข้า Excel: รองรับ พ.ศ. และ วัน/เดือน/ปี พร้อมแจ้งวันที่ที่อ่านไม่ได้
let badDates=[];
excelDate=function(v){
  const s=String(v??"").trim();
  if(!s)return "";
  const fail=()=>{badDates.push(s);return "";};
  const ce=y=>y>=2400?y-543:y;
  let y,m,day,x;
  if(/^\d+(\.\d+)?$/.test(s)){
    const n=Number(s);if(n<20000||n>300000)return fail();
    const t=new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000);
    [y,m,day]=[t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate()];
  }else if(x=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/))[y,m,day]=[+x[1],+x[2],+x[3]];
  else if(x=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/))[day,m,y]=[+x[1],+x[2],+x[3]];
  else return fail();
  y=ce(y);
  const t=new Date(Date.UTC(y,m-1,day));
  if(y<1950||y>2100||t.getUTCMonth()!==m-1||t.getUTCDate()!==day)return fail();
  return t.toISOString().slice(0,10);
};
const baseBulk=renderBulk;
renderBulk=function(){
  baseBulk();
  const button=$("#build-from-excel"),read=button.onclick;
  button.onclick=async e=>{
    badDates=[];await read(e);
    if(badDates.length)alert(`อ่านวันที่ไม่ได้ ${badDates.length} ช่อง (จะเว้นว่างไว้):\n${[...new Set(badDates)].slice(0,8).join("\n")}\n\nแก้ใน Excel เป็น วัน/เดือน/ปี 4 หลัก แล้วอ่านใหม่`);
  };
  const form=document.createElement("button");
  form.className="btn";form.textContent="⇩ แบบฟอร์มทะเบียน (CSV)";
  form.onclick=()=>download(new Blob(["\uFEFFDocument No.,Document Title,Document Type,Language,Department,Revision,Status,Effective Date\r\n"],{type:"text/csv;charset=utf-8"}),"TOMS-Import-Template.csv");
  $("#content .toolbar").prepend(form);
};

// คู่มือใช้งาน
const GUIDE=[
["เพิ่มเอกสาร",["กด “＋ เพิ่มเอกสาร” ที่ Dashboard หรือ Document Center","กรอกรหัสและชื่อเอกสาร เลือกประเภท สถานะ และแนบไฟล์","กด “บันทึกข้อมูล” หรือ “บันทึกแล้วเพิ่มต่อ”"]],
["ค้นหาเอกสาร",["พิมพ์ในช่องค้นหาด้านบนแล้วกด Enter ใช้หลายคำได้ ไม่ต้องใส่ขีด","กรองเพิ่มในหน้า Document Center ถ้าไม่เจอให้กด “ล้างตัวกรอง”"]],
["ออก Revision ใหม่",["เปิดหน้าแก้ไขเอกสาร กด “ออก Rev. ใหม่”","กรอกรายละเอียดการเปลี่ยนแปลง เลือกไฟล์ใหม่ แล้วกด “บันทึกข้อมูล”","เมื่อพร้อมใช้งาน เปลี่ยนสถานะเป็น Active และใส่วันบังคับใช้"]],
["อัปโหลดและจับคู่ไฟล์",["ลากไฟล์มาวาง หรือกด “📎 แนบไฟล์หลายรายการ” ใน Document Center","ตั้งชื่อไฟล์แบบ รหัส ชื่อเอกสาร Rev. เช่น SP-QI-03 Communication Rev.04","ตรวจสรุปด้านบน แก้รายการที่ “ต้องตรวจ” หรือ “ไม่พบรหัส” (ไฟล์ที่ไม่เลือกจะถูกข้าม)","ถ้าเป็นเอกสารใหม่ ให้เลือก “➕ สร้างรายการใหม่” แล้วตรวจข้อมูล (สถานะจะเป็น Draft)","กด “แนบไฟล์ที่เลือก” แล้วยืนยัน"]],
["อัป Rev. ใหม่ด้วยไฟล์",["อัปไฟล์ที่เลข Rev. สูงกว่าเข้าเอกสารที่มีไฟล์แล้ว ระบบจะเก็บฉบับเดิมไว้ในประวัติ","กรอกวันบังคับใช้ใหม่ ถ้าเว้นว่างจะใช้วันที่เดิม","ตรวจสถานะเอกสารหลังอัป เพราะระบบไม่เปลี่ยนสถานะให้"]],
["ประวัติการอัปโหลด",["ที่ Document Center กด “🧾 ประวัติอัปโหลด (CSV)”","บันทึกเฉพาะการอัปโหลดตั้งแต่รุ่นที่เพิ่มฟังก์ชันนี้ และไม่ได้ระบุผู้อัปโหลด"]],
["นำเข้าจาก Excel",["เข้า Document Center > Bulk Upload แล้วดาวน์โหลดแบบฟอร์มทะเบียน","กรอกข้อมูล เลือกไฟล์ทะเบียนและไฟล์แนบ แล้วกด “อ่านทะเบียนและจับคู่ไฟล์”","ตรวจตารางตัวอย่างก่อนกด “บันทึกทั้งหมด”"]],
["สำรองและกู้คืน",["เข้า Backup & Restore กด Export Backup ทุกสัปดาห์","เก็บไฟล์ .json ไว้นอกเครื่องนี้ ในพื้นที่ที่บริษัทอนุญาต","กู้คืนด้วย Import Backup และอ่านสรุปก่อนกดยืนยัน","เอกสารที่ลบ กู้ได้จากถังขยะท้ายหน้า Backup & Restore"]],
["เตรียมรับ Audit",["เข้า Audit Report เลือกแผนก","กด “พิมพ์ / บันทึกเป็น PDF” แล้วตรวจข้อมูลกับเอกสารต้นฉบับอีกครั้ง"]]
];
function renderHelp(){
  shell("คู่มือใช้งาน",`<div class="section-head no-print"><h2>วิธีใช้งาน</h2><button class="btn primary" id="print">🖨️ พิมพ์คู่มือ</button></div>${GUIDE.map(([title,steps])=>`<div class="panel guide"><h3>${title}</h3><ol>${steps.map(x=>`<li>${x}</li>`).join("")}</ol></div>`).join("")}`);
  $("#print").onclick=()=>window.print();
}
const pageRender=render;
render=function(){currentPage==="help"?renderHelp():pageRender();};
const helpNav=document.createElement("button");helpNav.className="nav";helpNav.dataset.page="help";helpNav.innerHTML="<span>💡</span> คู่มือ";
$('[data-page="backup"]').after(helpNav);

// ทำให้นำไฟล์ออกยากขึ้น (ไม่ใช่การป้องกันจริง) ลบบล็อกนี้เพื่อยกเลิก
const viewOnly=name=>/\.(pdf|png|jpe?g|gif|webp)$/i.test(name||"");
new MutationObserver(()=>{
  const viewer=$("#document-viewer .file-preview:not(.marked)");
  if(viewer){
    viewer.classList.add("marked");
    const frame=viewer.querySelector("iframe");
    if(frame&&viewOnly($("#document-viewer .preview-heading span").textContent))frame.src=frame.src.replace("#toolbar=1","#toolbar=0&navpanes=0");
    const mark=document.createElement("div");mark.className="watermark";
    mark.appendChild(document.createElement("span")).textContent="UNCONTROLLED COPY";
    viewer.append(mark);
  }
  const history=$("#revision-history-viewer");
  if(history)history.querySelectorAll("[data-download-rev]").forEach(b=>{if(viewOnly(b.closest(".panel").textContent.trim().replace(/ดาวน์โหลดไฟล์.*$/s,"").trim()))b.remove();});
}).observe(document.body,{childList:true});
document.addEventListener("contextmenu",e=>{if(e.target.closest(".file-preview"))e.preventDefault();});

// ดูไฟล์แบบเต็มจอ (ตรายังแสดงอยู่)
new MutationObserver(()=>{
  const box=$("#document-viewer .file-preview:not(.full-ready)");
  if(!box||!box.querySelector("iframe,img"))return;
  box.classList.add("full-ready");
  const frame=box.querySelector("iframe");
  if(frame&&frame.src.includes("#toolbar=0"))frame.src+="&view=FitH";
  const open=document.createElement("button"),close=document.createElement("button");
  open.className="btn primary";open.textContent="⛶ ดูเต็มหน้า";
  close.className="btn primary full-close";close.textContent="✕ ออกจากเต็มหน้า";
  const toggle=on=>box.classList.toggle("full",on);
  open.onclick=()=>toggle(true);close.onclick=()=>toggle(false);
  $("#document-viewer .preview-heading").append(open);box.append(close);
}).observe(document.body,{childList:true});
document.addEventListener("keydown",e=>{if(e.key==="Escape")$(".file-preview.full")?.classList.remove("full");});

// ลบหลายรายการ: ช่องติ๊กในหน้า Document Center (ลบแล้วไปถังขยะ)
const picked=()=>[...document.querySelectorAll("#doc-rows .pick:checked")];
function syncDelete(){
  const b=$("#bulk-delete");if(!b)return;
  const label=`🗑️ ลบที่เลือก (${picked().length})`;if(b.textContent!==label)b.textContent=label;b.disabled=!picked().length;
}
new MutationObserver(()=>{
  const body=$("#doc-rows");if(!body)return;
  const head=body.closest("table").tHead.rows[0];
  if(!head.querySelector(".pick-head")){
    const th=document.createElement("th");th.className="pick-head";th.textContent="เลือก";head.prepend(th);
    const all=document.createElement("button"),del=document.createElement("button");
    all.className="btn";all.textContent="☑️ เลือกทั้งหมด";
    all.onclick=()=>{const boxes=[...document.querySelectorAll("#doc-rows .pick")],on=boxes.some(x=>!x.checked);boxes.forEach(x=>x.checked=on);syncDelete();};
    del.className="btn danger";del.id="bulk-delete";
    del.onclick=async()=>{
      const ids=picked().map(x=>x.value),names=docs.filter(d=>ids.includes(d.id)).map(d=>`${d.code} ${d.title}`);
      if(!ids.length||!confirm(`ย้าย ${ids.length} รายการไปถังขยะ?\n\n${names.slice(0,8).join("\n")}${names.length>8?"\n…":""}`))return;
      del.disabled=true;
      try{for(const id of ids)await deleteDoc(id);}catch(e){alert("ลบไม่สำเร็จ: "+e.message);}
      docs=await allDocs();render();
    };
    $("#content .toolbar").prepend(all,del);
  }
  body.querySelectorAll("tr[data-view]").forEach(row=>{
    if(row.querySelector(".pick"))return;
    const td=row.insertCell(0),box=document.createElement("input");
    box.type="checkbox";box.className="pick";box.value=row.dataset.view;box.setAttribute("aria-label","เลือกเอกสาร");
    box.onchange=syncDelete;td.append(box);
    td.onclick=e=>e.stopPropagation();td.onkeydown=e=>e.stopPropagation();
  });
  syncDelete();
}).observe($("#content"),{childList:true,subtree:true});

// จับคู่ไฟล์กับเอกสารเอง แม้ชื่อไฟล์ไม่ตรงกับทะเบียน
// รหัสเอกสารและ Rev. ดูจากชื่อไฟล์ เช่น "SP-QI-03 Communication ... Rev.04.pdf"
function docsByCode(fileName){
  const name=baseName(fileName).normalize("NFKC").toLowerCase();
  const hits=docs.filter(d=>{
    const parts=d.code.toLowerCase().split(/[\s\-_.]+/).filter(Boolean).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
    return parts.length&&new RegExp("(?<![a-z0-9])"+parts.join("[\\s\\-_.]*")+"(?![\\-_.]?\\d)").test(name);
  });
  const longest=Math.max(0,...hits.map(d=>squash(d.code).length));
  return hits.filter(d=>squash(d.code).length===longest);
}
function fileRev(fileName){
  const m=baseName(fileName).normalize("NFKC").match(/(?<![a-z])rev(?:ision)?[\s._\-]*(\d+)/i);
  return m?m[1].padStart(2,"0"):"";
}
// 1 = ไฟล์ใหม่กว่าทะเบียน, -1 = เก่ากว่า, 0 = เท่ากันหรือเทียบไม่ได้
const revCompare=(fileName,d)=>Math.sign(Number(fileRev(fileName)||NaN)-Number(d.revision||"00"))||0;
function guessDoc(fileName){
  const name=squash(baseName(fileName));
  let hits=docsByCode(fileName);
  if(!hits.length)hits=docs.filter(d=>squash(d.title).length>5&&name.includes(squash(d.title)));
  // รหัสเดียวมีหลายรายการ: คัดด้วยชื่อเอกสาร, Rev. แล้วจึงรายการที่ยังไม่มีไฟล์
  const narrow=test=>{const x=hits.filter(test);if(x.length)hits=x;};
  const longest=Math.max(0,...hits.filter(d=>name.includes(squash(d.title))).map(d=>squash(d.title).length));
  if(longest)narrow(d=>squash(d.title).length===longest&&name.includes(squash(d.title)));
  if(fileRev(fileName))narrow(d=>revCompare(fileName,d)===0);
  narrow(d=>!TomsShareFiles.has(d));
  if(hits.length!==1)return "";
  return TomsShareFiles.has(hits[0])&&revCompare(fileName,hits[0])<0?"":hits[0].id;
}
picker.onchange=(e,list)=>{
  const files=list||[...picker.files];picker.value="";
  if(!files.length)return;
  const sorted=[...docs].sort((a,b)=>Number(TomsShareFiles.has(a))-Number(TomsShareFiles.has(b))||a.code.localeCompare(b.code,undefined,{numeric:true}));
  const options=sorted.map(d=>`<option value="${esc(d.id)}">${esc(`${d.code} | ${d.title} | ${d.language||"ไม่ระบุ"}${TomsShareFiles.has(d)?" (มีไฟล์แล้ว)":""}`)}</option>`).join("");
  const used=new Set();
  const modal=document.createElement("div");modal.className="viewer-backdrop";modal.id="match-viewer";
  modal.innerHTML=`<section class="viewer-modal" role="dialog" aria-modal="true" aria-label="จับคู่ไฟล์"><header class="viewer-head"><h2>จับคู่ไฟล์กับเอกสาร (${files.length} ไฟล์)</h2><button class="btn" data-x>✕ ปิด</button></header>
  <div class="viewer-body"><div class="notice">ตรวจรายการที่ระบบเดาให้ และเลือกเอกสารให้ไฟล์ที่เหลือ ไฟล์ที่ไม่เลือกจะถูกข้าม</div>
  ${files.map((f,i)=>`<div class="match-row"><b>${esc(f.name)}</b> <button class="btn" data-peek="${i}">เปิดดู</button><select data-file="${i}" aria-label="เอกสารของ ${esc(f.name)}"><option value="">— ข้ามไฟล์นี้ —</option><option value="__new">➕ สร้างรายการใหม่</option>${options}</select></div>`).join("")}</div>
  <footer class="viewer-foot"><button class="btn" data-x>ยกเลิก</button><button class="btn primary" id="match-save">แนบไฟล์ที่เลือก</button></footer></section>`;
  document.body.append(modal);
  const selects=[...modal.querySelectorAll("select")];
  selects.forEach((s,i)=>{const id=guessDoc(files[i].name);if(id&&!used.has(id)){used.add(id);s.value=id;}});
  const extras=matchExtras(modal,files,selects);
  modal.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>modal.remove());
  modal.querySelectorAll("[data-peek]").forEach(b=>b.onclick=()=>{const url=URL.createObjectURL(files[b.dataset.peek]);window.open(url,"_blank");setTimeout(()=>URL.revokeObjectURL(url),60000);});
  modal.querySelector("#match-save").onclick=async e=>{
    const chosen=selects.map((s,i)=>[s.value,files[i]]).filter(x=>x[0]);
    if(!chosen.length){alert("ยังไม่ได้เลือกเอกสารให้ไฟล์ใด");return;}
    const ids=chosen.map(x=>x[0]).filter(x=>x!=="__new");
    if(new Set(ids).size!==ids.length){alert("มีเอกสารที่ถูกเลือกซ้ำ กรุณาเลือกเอกสารละ 1 ไฟล์");return;}
    const added=extras.newDocs();
    if(!added)return;
    const old=chosen.filter(x=>x[0]!=="__new");
    const stale=old.filter(([id,f])=>revCompare(f.name,docs.find(d=>d.id===id))<0);
    if(stale.length){alert(`ไฟล์ต่อไปนี้เป็น Rev. เก่ากว่าทะเบียน จึงยังไม่บันทึก:\n${stale.map(x=>x[1].name).join("\n")}\n\nให้เลือก “— ข้ามไฟล์นี้ —” แล้วเพิ่มที่ Revision Control > ดูประวัติ > เพิ่ม Rev. เก่า`);return;}
    const over=old.filter(([id])=>TomsShareFiles.has(docs.find(d=>d.id===id))).length;
    const newer=old.filter(([id,f])=>{const d=docs.find(d=>d.id===id);return TomsShareFiles.has(d)&&revCompare(f.name,d)>0;}).length;
    if(!confirm(`แนบ ${chosen.length} ไฟล์${newer?`\nมี ${newer} รายการเป็น Rev. ใหม่ (เก็บฉบับเดิมไว้ในประวัติ)`:""}${over-newer?`\nมี ${over-newer} รายการที่จะแทนที่ไฟล์เดิม`:""}${added.length?`\nมี ${added.length} รายการที่จะสร้างใหม่ (สถานะ Draft)`:""}\nต้องการดำเนินการหรือไม่?`))return;
    e.target.disabled=true;
    try{
      for(const {file,doc} of added)await saveDoc({...doc,...await TomsShareFiles.fields(file)});
      for(const [id,f] of old){
        const d=docs.find(d=>d.id===id),now=new Date().toISOString(),next={...d,...await TomsShareFiles.fields(f),updatedAt:now};
        if(TomsShareFiles.has(d)&&revCompare(f.name,d)>0){
          next.revision=fileRev(f.name);
          next.revisionHistory=[...(d.revisionHistory||[]),{revision:d.revision||"00",code:d.code,language:d.language||"ไม่ระบุ",title:d.title,type:d.type,departments:getDepartments(d),status:d.status||"Draft",effectiveDate:d.effectiveDate||"",reviewDate:d.reviewDate||"",note:d.note||"",attachment:d.attachment,serverAttachment:d.serverAttachment||null,fileName:d.fileName||"",archivedAt:now,changeNote:`อัปโหลดไฟล์ ${f.name}`}];
          const dates=extras.dates(files.indexOf(f));
          if(dates.effectiveDate)next.effectiveDate=dates.effectiveDate;
          if(dates.reviewDate)next.reviewDate=dates.reviewDate;
        }
        await saveDoc(next);
      }
      modal.remove();alert(`แนบสำเร็จ ${chosen.length} ไฟล์`);
    }catch(err){alert("แนบไม่สำเร็จ: "+err.message);e.target.disabled=false;}
    docs=await allDocs();render();
  };
};

// อ่านรหัสเอกสารจากหน้าแรกของ PDF (PDF ที่เป็นภาพสแกนจะอ่านไม่ได้)
async function codeFromPdf(file){
  await loadPdf();
  const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
  try{
    const content=await(await pdf.getPage(1)).getTextContent();
    const text=content.items.map(x=>x.str).join(" ").normalize("NFKC").toLowerCase();
    let found=[];
    for(const d of docs){
      const parts=d.code.toLowerCase().split(/[\s\-_.]+/).filter(Boolean).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
      if(!parts.length)continue;
      const m=text.match(new RegExp("(?<![a-z0-9])"+parts.join("\\s*[\\-_.]?\\s*")+"(?![a-z0-9]|\\s*-\\s*\\d)"));
      if(m)found.push({d,at:m.index});
    }
    if(!found.length)return null;
    found.sort((a,b)=>a.at-b.at);
    const code=found[0].d.code,same=found.filter(x=>x.d.code===code);
    return {code,id:same.length===1&&!TomsShareFiles.has(same[0].d)?same[0].d.id:"",many:new Set(found.map(x=>x.d.code)).size>1};
  }finally{pdf.destroy();}
}
const openMatch=picker.onchange;
picker.onchange=async(e,list)=>{
  const files=list||[...picker.files];
  openMatch(e,files);
  const modal=$("#match-viewer");if(!modal)return;
  const selects=[...modal.querySelectorAll("select[data-file]")],save=modal.querySelector("#match-save");
  save.disabled=true;save.textContent="กำลังอ่าน PDF…";
  for(let i=0;i<files.length&&modal.isConnected;i++){
    const note=document.createElement("small");note.className="muted";selects[i].after(note);
    if(selects[i].value==="__new")continue;
    if(selects[i].value){
      const d=docs.find(d=>d.id===selects[i].value),c=revCompare(files[i].name,d),rev=fileRev(files[i].name);
      note.textContent=c?`${c>0&&TomsShareFiles.has(d)?"✅ จับคู่จากชื่อไฟล์ เป็น Rev. ใหม่":"⚠️ จับคู่จากชื่อไฟล์ แต่ Rev. ไม่ตรง"} (ไฟล์ ${rev} / ทะเบียน ${d.revision||"00"})`:TomsShareFiles.has(d)?"⚠️ จับคู่จากชื่อไฟล์ จะแทนที่ไฟล์เดิม":"✅ จับคู่จากชื่อไฟล์";
      continue;
    }
    if(!/\.pdf$/i.test(files[i].name)){note.textContent="⚠️ กรุณาเลือกเอง";continue;}
    note.textContent="กำลังอ่าน…";
    try{
      const hit=await codeFromPdf(files[i]);
      if(selects[i].value){note.textContent="";continue;}
      if(!hit)note.textContent="⚠️ ไม่พบรหัสในหน้าแรก (อาจเป็นภาพสแกน) กรุณาเลือกเอง";
      else if(!hit.id||selects.some(s=>s.value===hit.id))note.textContent=`⚠️ พบรหัส ${hit.code} แต่จับคู่อัตโนมัติไม่ได้ (มีหลายรายการ มีไฟล์แล้ว หรือถูกเลือกแล้ว) กรุณาเลือกเอง`;
      else{selects[i].value=hit.id;note.textContent=hit.many?`⚠️ พบหลายรหัส เลือก ${hit.code} ให้ โปรดตรวจ`:`✅ จับคู่จากรหัสในไฟล์ ${hit.code}`;}
    }catch{note.textContent="⚠️ เปิดอ่าน PDF ไม่ได้ กรุณาเลือกเอง";}
  }
  save.disabled=false;save.textContent="แนบไฟล์ที่เลือก";
  modal.refresh();
};

// Bulk Upload วิธีที่ 1: ไฟล์ที่รหัสมีในทะเบียนแล้วให้จับคู่กับรายการเดิม ที่เหลือจึงสร้างรายการใหม่
const bulkPage=renderBulk;
renderBulk=function(){
  bulkPage();
  const button=$("#build-from-files"),build=button.onclick;
  button.onclick=()=>{
    const input=$("#bulk-files-only"),all=[...input.files];
    const known=all.filter(f=>docsByCode(f.name).length);
    if(!known.length){build();return;}
    const rest=new DataTransfer();
    all.filter(f=>!known.includes(f)).forEach(f=>rest.items.add(f));
    const chosen=input.files;
    input.files=rest.files;
    build();
    input.files=chosen;
    picker.onchange(null,known);
  };
};

// หน้าจับคู่: สรุปผล, วันที่ของ Rev. ใหม่ และฟอร์มสร้างรายการใหม่
function matchExtras(modal,files,selects){
  const summary=document.createElement("div");summary.className="notice";summary.id="match-summary";
  summary.setAttribute("aria-live","polite");
  modal.querySelector(".viewer-body .notice").after(summary);
  const field=(label,key,type,value="")=>`<div class="field"><label>${label}<input data-k="${key}" type="${type}" value="${esc(value)}"></label></div>`;
  const boxes=selects.map((s,i)=>{
    const g=parseDocumentFilename(files[i].name),box=document.createElement("div");
    const dates=document.createElement("div"),fresh=document.createElement("div");
    dates.innerHTML=`<small class="muted">Rev. ใหม่ (เว้นว่าง = ใช้วันที่เดิม)</small>`+field("วันบังคับใช้","effectiveDate","date");
    fresh.innerHTML=field("รหัสเอกสาร","code","text",g.code)+field("ชื่อเอกสาร","title","text",g.title)
      +`<div class="field"><label>ประเภท<select data-k="type">${[...new Set([g.type,...TYPE_OPTIONS])].map(t=>`<option ${t===g.type?"selected":""}>${esc(t)}</option>`).join("")}</select></label></div>`
      +field("แผนก","department","text",g.department)+field("Rev.","revision","text",fileRev(files[i].name)||"00")
      +field("วันบังคับใช้","effectiveDate","date");
    box.append(dates,fresh);s.closest(".match-row").append(box);
    return {dates,fresh};
  });
  const read=el=>Object.fromEntries([...el.querySelectorAll("[data-k]")].map(x=>[x.dataset.k,x.value.trim()]));
  const state=(s,i)=>{
    const hits=docsByCode(files[i].name);
    if(s.value==="__new")return "new";
    if(!s.value)return hits.length?"check":"missing";
    const d=docs.find(d=>d.id===s.value),c=revCompare(files[i].name,d);
    const warned=s.parentElement.querySelector("small.muted")?.textContent.startsWith("⚠️");
    return c<0||(TomsShareFiles.has(d)&&c===0)||(hits.length&&!hits.includes(d))||warned?"check":"ok";
  };
  modal.refresh=()=>{
    const n={ok:0,check:0,missing:0,new:0};
    selects.forEach((s,i)=>{
      n[state(s,i)]++;
      const d=docs.find(d=>d.id===s.value);
      boxes[i].dates.hidden=!(d&&TomsShareFiles.has(d)&&revCompare(files[i].name,d)>0);
      boxes[i].fresh.hidden=s.value!=="__new";
    });
    summary.textContent=`✅ สำเร็จ ${n.ok}  •  ⚠️ ต้องตรวจ ${n.check}  •  ❓ ไม่พบรหัส ${n.missing}${n.new?`  •  ➕ สร้างใหม่ ${n.new}`:""}`;
  };
  selects.forEach(s=>s.onchange=()=>{const note=s.parentElement.querySelector("small.muted");if(note&&note.parentElement===s.parentElement)note.textContent="";modal.refresh();});
  modal.refresh();
  return {
    dates:i=>read(boxes[i].dates),
    // คืน null ถ้าข้อมูลรายการใหม่ไม่ครบหรือซ้ำ
    newDocs(){
      const key=d=>docKey(d.code,d.type,d.language,d.title),seen=new Set(docs.map(key)),list=[];
      for(const [i,s] of selects.entries()){
        if(s.value!=="__new")continue;
        const v=read(boxes[i].fresh),file=files[i];
        if(!v.code||!v.title){alert(`กรุณากรอกรหัสและชื่อเอกสารของ ${file.name}`);return null;}
        const departments=[...new Set((v.department||"SF").split(/[;,]/).map(x=>x.trim()).filter(Boolean))];
        const doc={...v,id:crypto.randomUUID(),language:"ไม่ระบุ",departments,department:departments.join("; "),revision:v.revision||"00",status:"Draft",note:"สร้างจากการอัปโหลดไฟล์",fileName:file.name,updatedAt:new Date().toISOString()};
        if(seen.has(key(doc))){alert(`${v.code} ${v.title} มีอยู่แล้ว กรุณาเลือกรายการเดิม`);return null;}
        seen.add(key(doc));list.push({file,doc});
      }
      return list;
    }
  };
}

// ลากไฟล์มาวางเพื่ออัปโหลด (ช่องเลือกไฟล์ยังรับการวางได้ตามปกติ)
const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes("Files")&&!e.target.matches?.('input[type="file"]');
document.addEventListener("dragover",e=>{if(hasFiles(e)){e.preventDefault();e.dataTransfer.dropEffect="copy";}});
document.addEventListener("drop",e=>{
  if(!hasFiles(e))return;
  e.preventDefault();
  if($(".viewer-backdrop")){alert("กรุณาปิดหน้าต่างที่เปิดอยู่ก่อนวางไฟล์");return;}
  if($("#doc-form")){alert("กำลังแก้ไขเอกสาร กรุณาวางไฟล์ที่ช่องไฟล์เอกสารแนบ");return;}
  const all=[...e.dataTransfer.files],files=all.filter(f=>/\.(pdf|docx?|xlsx?|pptx?|jpe?g|png)$/i.test(f.name));
  if(files.length<all.length)alert(`ข้าม ${all.length-files.length} ไฟล์ที่ไม่รองรับ`);
  if(files.length)picker.onchange(null,files);
});

// นำเข้า Excel: เลือกไฟล์แนบตามรหัส, Rev. และชื่อเอกสาร
function pickFile(files,code,title,rev){
  const parts=code.toLowerCase().split(/[\s\-_.]+/).filter(Boolean).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
  const re=new RegExp("^"+parts.join("[\\s\\-_.]*")+"(?![a-z0-9]|[\\-_.]\\d)");
  let hits=files.filter(f=>re.test(baseName(f.name).normalize("NFKC").toLowerCase()));
  const none=error=>({file:null,rev:"",error});
  if(!hits.length)return none("");
  const narrow=test=>{const x=hits.filter(test);if(x.length)hits=x;};
  if(rev){
    hits=hits.filter(f=>!fileRev(f.name)||Number(fileRev(f.name))===Number(rev));
    if(!hits.length)return none("Rev. ของไฟล์ไม่ตรงกับทะเบียน ยังไม่แนบ");
    narrow(f=>fileRev(f.name));
  }
  narrow(f=>squash(title)&&squash(f.name).includes(squash(title)));
  if(!rev){const top=Math.max(...hits.map(f=>Number(fileRev(f.name)||0)));narrow(f=>Number(fileRev(f.name)||0)===top);}
  return hits.length===1?{file:hits[0],rev:fileRev(hits[0].name),error:""}:none("พบหลายไฟล์ที่ตรงกัน ยังไม่แนบ");
}

// ประวัติการอัปโหลด: บันทึกทุกครั้งที่ไฟล์แนบเปลี่ยน (เก็บในรายการเอกสาร จึงรวมใน Backup)
const storeDoc=saveDoc;
saveDoc=function(doc){
  const prev=docs.find(d=>d.id===doc.id);
  // ไม่นับการ Import Backup / กู้จากถังขยะ ซึ่งคงเวลา updatedAt เดิม
  const fresh=Date.now()-Date.parse(doc.updatedAt)<60000;
  const logged=(doc.uploadLog||[]).some(x=>x.at===doc.updatedAt);
  if(fresh&&!logged&&TomsShareFiles.has(doc)&&(doc.attachment!==prev?.attachment||doc.serverAttachment?.path!==prev?.serverAttachment?.path))
    doc={...doc,uploadLog:[...(doc.uploadLog||[]),{at:doc.updatedAt,fileName:doc.fileName||"",revision:doc.revision||"00",replaced:prev?.fileName||""}]};
  return storeDoc(doc);
};
function exportUploadLog(){
  const rows=docs.flatMap(d=>(d.uploadLog||[]).map(x=>[x.at,d.code,d.title,x.revision,x.fileName,x.replaced])).sort((a,b)=>b[0].localeCompare(a[0]));
  if(!rows.length){alert("ยังไม่มีประวัติการอัปโหลด (เริ่มบันทึกตั้งแต่รุ่นนี้)");return;}
  const cell=v=>{const t=String(v??"");return `"${(/^[=+\-@\t\r]/.test(t)?"'"+t:t).replace(/"/g,'""')}"`;};
  const head=["วันเวลา","รหัสเอกสาร","ชื่อเอกสาร","Rev.","ไฟล์ที่อัปโหลด","ไฟล์เดิมที่ถูกแทน"];
  const body=rows.map(([at,...rest])=>[new Date(at).toLocaleString("th-TH"),...rest]);
  download(new Blob(["\uFEFF"+[head,...body].map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),`upload-log-${new Date().toISOString().slice(0,10)}.csv`);
}
const logPage=renderDocuments;
renderDocuments=function(status){
  logPage(status);
  const b=document.createElement("button");b.className="btn";b.textContent="🧾 ประวัติอัปโหลด (CSV)";b.onclick=exportUploadLog;
  $("#content .toolbar").append(b);
};

// แยกรหัส ชื่อ และ Rev. จากชื่อไฟล์ให้ทนกับ _ / เว้นวรรค / ไม่มีขีด / "Copy of" / "(1)"
const REV_MARK=/(?<![a-z])rev(?:ision)?[\s._\-]*(\d+)|แก้ไขครั้งที่[\s._\-]*(\d+)/i;
fileRev=function(fileName){
  const m=baseName(fileName).normalize("NFKC").match(REV_MARK);
  return m?(m[1]||m[2]).padStart(2,"0"):"";
};
const parsePlain=parseDocumentFilename;
parseDocumentFilename=function(filename){
  const raw=baseName(filename).normalize("NFKC").replace(/[‐-―]/g,"-")
    .replace(/^copy of\s+/i,"").replace(/(\s*\(\d+\)|\s*-\s*copy)+$/i,"").trim();
  const m=raw.match(/^(?:(TOMS)[\s\-_]*)?([A-Z]{2,3})[\s\-_]*([A-Z]{2,3})[\s\-_]*(\d{2,4})(?![\-_.]?\d)/i);
  if(!m)return parsePlain(filename);
  const [type,department]=[m[2],m[3]].map(x=>x.toUpperCase());
  const code=[m[1]&&"TOMS",type,department,m[4]].filter(Boolean).join("-").toUpperCase();
  const title=raw.slice(m[0].length).replace(REV_MARK," ").replace(/_+/g," ").replace(/\s+/g," ").replace(/^[\s\-.]+|[\s\-.]+$/g,"");
  return {code,title:title||code,type:normalizeDocumentType(type),department,revision:fileRev(filename)||"00"};
};

// แก้ด่วน: วันบังคับใช้ และสถานะ (ข้อมูลอื่นและไฟล์แนบคงเดิม)
function quickEdit(id){
  const d=docs.find(x=>x.id===id);if(!d)return;
  const modal=document.createElement("div");modal.className="viewer-backdrop";modal.id="quick-edit";
  modal.innerHTML=`<form class="viewer-modal" role="dialog" aria-modal="true" aria-label="แก้ด่วน" style="max-width:460px;height:auto"><header class="viewer-head"><h2>${esc(d.code)} — ${esc(d.title)}</h2></header>
  <div class="viewer-body"><div class="field"><label>วันบังคับใช้<input type="date" name="effectiveDate" value="${esc(d.effectiveDate||"")}"></label></div>
  <div class="field"><label>สถานะ<select name="status">${[...new Set(["Draft","Review","Active","Obsolete",d.status||"Draft"])].map(s=>`<option ${s===(d.status||"Draft")?"selected":""}>${esc(s)}</option>`).join("")}</select></label></div></div>
  <footer class="viewer-foot"><button class="btn" type="button" data-x>ยกเลิก</button><button class="btn primary" type="submit">บันทึก</button></footer></form>`;
  document.body.append(modal);
  modal.querySelector("[data-x]").onclick=()=>modal.remove();
  modal.onkeydown=e=>{if(e.key==="Escape")modal.remove();};
  const form=modal.querySelector("form");form.elements.effectiveDate.focus();
  form.onsubmit=async e=>{
    e.preventDefault();
    const v=Object.fromEntries(new FormData(form));
    // พิมพ์ปี พ.ศ. มาก็แปลงให้
    for(const k of ["effectiveDate"])v[k]=v[k].replace(/^\d{4}/,y=>y>2400?y-543:y);
    try{await saveDoc({...d,...v,updatedAt:new Date().toISOString()});}catch(err){alert("บันทึกไม่สำเร็จ: "+err.message);return;}
    modal.remove();docs=await allDocs();
    // คงคำค้นและตัวกรองของหน้าไว้: แก้เฉพาะหน้าที่แสดงใหม่
    const y=window.scrollY,keep=[...document.querySelectorAll("#content input.search,#content select.search")].map(x=>[x.id,x.value]);
    render();
    for(const [key,value] of keep){const x=key&&document.getElementById(key);if(x&&value){x.value=value;x.dispatchEvent(new Event("input",{bubbles:true}));x.dispatchEvent(new Event("change",{bubbles:true}));}}
    window.scrollTo(0,y);
  };
}
function addQuickButtons(){
  $("#content").querySelectorAll("tr[data-view]").forEach(row=>{
    if(row.querySelector(".quick"))return;
    const b=document.createElement("button");b.type="button";b.className="btn quick";b.textContent="✏️ แก้ด่วน";
    b.onclick=e=>{e.stopPropagation();quickEdit(row.dataset.view);};
    row.cells[row.cells.length-1].append(" ",b);
  });
}
new MutationObserver(addQuickButtons).observe($("#content"),{childList:true,subtree:true});
addQuickButtons();

// ใส่วันบังคับใช้ให้หลายรายการที่ติ๊กไว้พร้อมกัน
function bulkDate(){
  const ids=picked().map(x=>x.value);
  if(!ids.length){alert("กรุณาติ๊กเลือกเอกสารก่อน");return;}
  const chosen=docs.filter(d=>ids.includes(d.id)),had=chosen.filter(d=>d.effectiveDate).length;
  const modal=document.createElement("div");modal.className="viewer-backdrop";modal.id="bulk-date-viewer";
  modal.innerHTML=`<form class="viewer-modal" role="dialog" aria-modal="true" aria-label="ใส่วันบังคับใช้" style="max-width:460px;height:auto"><header class="viewer-head"><h2>ใส่วันบังคับใช้ ${chosen.length} รายการ</h2></header>
  <div class="viewer-body"><div class="field"><label>วันบังคับใช้<input type="date" name="date" required></label></div>${had?`<label><input type="checkbox" name="over"> แทนที่วันที่เดิมด้วย (${had} รายการมีวันที่แล้ว)</label>`:""}</div>
  <footer class="viewer-foot"><button class="btn" type="button" data-x>ยกเลิก</button><button class="btn primary" type="submit">บันทึก</button></footer></form>`;
  document.body.append(modal);
  modal.querySelector("[data-x]").onclick=()=>modal.remove();
  modal.onkeydown=e=>{if(e.key==="Escape")modal.remove();};
  const form=modal.querySelector("form");form.elements.date.focus();
  form.onsubmit=async e=>{
    e.preventDefault();
    const date=form.elements.date.value.replace(/^\d{4}/,y=>y>2400?y-543:y),over=form.elements.over?.checked;
    const list=chosen.filter(d=>over||!d.effectiveDate);
    if(!list.length){alert("ไม่มีรายการที่ต้องแก้ (ทุกรายการมีวันที่แล้ว)");return;}
    form.querySelector("[type=submit]").disabled=true;
    let done=0;
    try{for(const d of list){await saveDoc({...d,effectiveDate:date,updatedAt:new Date().toISOString()});done++;}alert(`บันทึกแล้ว ${done} รายการ`);}
    catch(err){alert(`บันทึกได้ ${done} จาก ${list.length} รายการ: ${err.message}`);}
    modal.remove();docs=await allDocs();render();
  };
}
function addBulkDateButton(){
  const toolbar=$("#content .toolbar");
  if(!$("#doc-rows")||!toolbar||$("#bulk-date"))return;
  const b=document.createElement("button");b.className="btn";b.id="bulk-date";b.textContent="📅 ใส่วันบังคับใช้ที่เลือก";b.onclick=bulkDate;
  toolbar.append(b);
}
new MutationObserver(addBulkDateButton).observe($("#content"),{childList:true,subtree:true});
addBulkDateButton();
