const DB_NAME="toms_iso_browser", DB_VERSION=1;
const DOCUMENT_TYPES=[
{code:"HSEQM",th:"คู่มืออาชีวอนามัย ความปลอดภัย สิ่งแวดล้อมและคุณภาพ",en:"Occupational Health, Safety, Environmental and Quality Manual"},
{code:"SP",th:"ระเบียบปฏิบัติ",en:"Standard Procedure"},
{code:"WI",th:"ขั้นตอนการทำงาน",en:"Work Instructions"},
{code:"SD",th:"เอกสารสนับสนุน",en:"Support Document"},
{code:"EX",th:"เอกสารภายนอก",en:"External Document"},
{code:"F",th:"แบบบันทึก",en:"Form"}
];
// รับชื่อประเภทที่เขียนต่างกันเล็กน้อย เช่น WI, Work Instruction, ขั้นตอนการทำงาน (WI)
function normalizeDocumentType(value){
 const v=String(value??"").trim();
 const key=t=>String(t).normalize("NFKC").toLowerCase().replace(/[\s_\-./()]+/g,"").replace(/s$/,"");
 const k=key(v),inParen=v.match(/\(\s*([A-Za-z]+)\s*\)\s*$/)?.[1].toUpperCase();
 const found=DOCUMENT_TYPES.find(x=>x.code===inParen)||DOCUMENT_TYPES.find(x=>[x.code,x.en,x.th,x.th+x.en,x.en+x.th,x.th+x.en+x.code].some(a=>key(a)===k));
 return found?`${found.th} / ${found.en} (${found.code})`:v;
}
// ถ้าประเภทว่าง ไม่รู้จัก หรือเป็นค่าเริ่มต้น (SD) ให้ดูจากรหัสเอกสาร เช่น TOMS-WI-SF-001
function typeFor(type,code){
 const t=normalizeDocumentType(type),fallback=normalizeDocumentType("SD");
 if(t&&t!==fallback&&DOCUMENT_TYPES.some(x=>t.endsWith(`(${x.code})`)))return t;
 const seg=String(code??"").trim().toUpperCase().replace(/^TOMS[-_ ]+/,"").split(/[-_ ]/)[0];
 return DOCUMENT_TYPES.some(x=>x.code===seg)?normalizeDocumentType(seg):t||fallback;
}
const TYPE_OPTIONS=DOCUMENT_TYPES.map(x=>`${x.th} / ${x.en} (${x.code})`);
let db, docs=[], currentPage="dashboard";
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains("documents")){const st=d.createObjectStore("documents",{keyPath:"id"});st.createIndex("code","code",{unique:false});}if(!d.objectStoreNames.contains("settings"))d.createObjectStore("settings",{keyPath:"key"});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function allDocs(){return new Promise((res,rej)=>{const r=db.transaction("documents").objectStore("documents").getAll();r.onsuccess=()=>res(r.result.map(d=>({...d,type:typeFor(d.type,d.code)})));r.onerror=()=>rej(r.error);});}
// ไฟล์แนบเก็บเป็น Blob เพื่อให้ Browser อ่านเนื้อไฟล์เฉพาะตอนใช้ (เปิดเว็บเร็วขึ้น)
function mapFiles(doc,fn){return {...doc,attachment:fn(doc.attachment),...(doc.revisionHistory?{revisionHistory:doc.revisionHistory.map(h=>({...h,attachment:fn(h.attachment)}))}:{})};}
const toBlobs=doc=>mapFiles(doc,v=>v instanceof ArrayBuffer?new Blob([v]):v);
async function toBuffers(doc){
  const read=async v=>v instanceof Blob?await v.arrayBuffer():v;
  return {...doc,attachment:await read(doc.attachment),revisionHistory:await Promise.all((doc.revisionHistory||[]).map(async h=>({...h,attachment:await read(h.attachment)})))};
}
// แปลงข้อมูลเดิมครั้งเดียว ทีละรายการ ถ้ารายการใดไม่สำเร็จจะคงข้อมูลเดิมไว้
async function migrateFiles(){
  const old=d=>d&&[d,...(d.revisionHistory||[])].some(x=>x.attachment instanceof ArrayBuffer);
  for(const [name,get,set] of [["documents",v=>v,(v,d)=>d],["settings",v=>v.doc,(v,d)=>({...v,doc:d})]]){
    const keys=await new Promise((res,rej)=>{const r=db.transaction(name).objectStore(name).getAllKeys();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
    for(const key of keys){
      await new Promise(res=>{
        const tx=db.transaction(name,"readwrite"),st=tx.objectStore(name),r=st.get(key);
        r.onsuccess=()=>{const d=get(r.result);if(old(d))st.put(set(r.result,toBlobs(d)));};
        tx.oncomplete=tx.onabort=res;
      });
    }
  }
}
function saveDoc(doc){return new Promise((res,rej)=>{const tx=db.transaction("documents","readwrite");tx.oncomplete=()=>{window.dispatchEvent(new Event("iso-data-changed"));res();};tx.onerror=tx.onabort=()=>rej(tx.error||Error("การบันทึก IndexedDB ถูกยกเลิก"));tx.objectStore("documents").put(toBlobs(doc));});}
function deleteDoc(id){return new Promise((res,rej)=>{const tx=db.transaction("documents","readwrite");tx.objectStore("documents").delete(id);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});}
function fmtDate(v){if(!v)return "—";const d=new Date(String(v).slice(0,10)+"T00:00:00");return Number.isNaN(d.getTime())?esc(v):d.toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});}
function normalizeStatus(v){const t=String(v??"").trim().toLowerCase();return ["Draft","Review","Active","Obsolete"].find(x=>x.toLowerCase()===t)||(t?"Draft":"Active");}
function statusBadge(s){let cl=s==="Obsolete"?"obsolete":s==="Active"?"active":s==="Review"?"review":"draft";return `<span class="badge ${cl}">${esc(s||"Draft")}</span>`;}
function shell(title,html){$("#page-title").textContent=title;$("#content").innerHTML=html;}
function stats(){return {all:docs.length,active:docs.filter(x=>x.status==="Active").length,review:docs.filter(x=>x.status==="Review").length,draft:docs.filter(x=>x.status!=="Active"&&x.status!=="Review").length};}
function docKey(code,type,language,title){const norm=v=>String(v??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");return `${norm(code)}|${norm(type||TYPE_OPTIONS[3])}|${norm(language||"ไม่ระบุ")}|${norm(title)}`;}
function getDepartments(d){const raw=Array.isArray(d.departments)?d.departments:(d.department||"SF").split(/[;,]/);return [...new Set(raw.map(x=>String(x||"").trim()).filter(Boolean))];}
function tableRows(list){return list.map(d=>`<tr class="click-row" data-view="${esc(d.id)}" tabindex="0" title="คลิกเพื่อดูรายละเอียดเอกสาร"><td><b>${esc(d.code)}</b></td><td>${esc(d.language||"ไม่ระบุ")}</td><td>${esc(d.title)}</td><td>${esc(d.type||"—")}</td><td>${esc(getDepartments(d).join(", ")||"SF")}</td><td>${esc(d.revision||"00")}</td><td>${statusBadge(d.status)}</td><td>${fmtDate(d.effectiveDate)}</td><td><button class="btn" data-view="${esc(d.id)}">ดู</button> <button class="btn" data-edit="${esc(d.id)}">แก้ไข</button></td></tr>`).join("");}
function renderDashboard(){const s=stats();shell("Dashboard",`
<div class="welcome"><div><h2>สวัสดีค่ะ 🌸 วันนี้มาจัดเอกสารกัน</h2><p>ศูนย์กลางควบคุมเอกสารและข้อมูลระบบบริหารคุณภาพและความปลอดภัย</p></div><div class="welcome-tag">ISO 9001:2015&nbsp; / &nbsp;ISO 45001:2018</div></div>
<div class="grid">
<div class="stat clickable-card" data-open-docs="all" role="button" tabindex="0"><div class="stat-top">เอกสารทั้งหมด <span class="stat-icon">📚</span></div><strong>${s.all}</strong><small>รายการในทะเบียนเอกสาร</small></div>
<div class="stat clickable-card" data-open-docs="Active" role="button" tabindex="0"><div class="stat-top">เอกสารใช้งาน <span class="stat-icon">🌷</span></div><strong>${s.active}</strong><small>สถานะ Active</small></div>
<div class="stat clickable-card" data-open-docs="Review" role="button" tabindex="0"><div class="stat-top">รอทบทวน <span class="stat-icon">⏰</span></div><strong>${s.review}</strong><small>สถานะ Review</small></div>
<div class="stat clickable-card" data-open-docs="Draft" role="button" tabindex="0"><div class="stat-top">ฉบับร่าง / อื่น ๆ <span class="stat-icon">✏️</span></div><strong>${s.draft}</strong><small>ยังไม่เป็นเอกสารใช้งาน</small></div></div>
<div class="section-head"><h2>รายการเอกสารล่าสุด</h2><button class="btn" data-go="documents">ดูเอกสารทั้งหมด →</button></div>
<div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Language</th><th>Document Title</th><th>Type</th><th>Department(s)</th><th>Rev.</th><th>Status</th><th>Effective Date</th><th></th></tr></thead><tbody>${docs.length?tableRows([...docs].sort((a,b)=>(b.updatedAt||"").localeCompare(a.updatedAt||"")).slice(0,6)):`<tr><td colspan="20"><div class="empty"><b>ยังไม่มีข้อมูลเอกสาร</b>เริ่มต้นโดยเพิ่มเอกสารเข้าสู่ทะเบียน</div></td></tr>`}</tbody></table></div></div>
<div class="section-head"><h2>Quick Actions</h2></div><div class="quick"><button class="btn primary" data-action="add">＋ เพิ่มเอกสาร</button><button class="btn" data-go="backup">⇅ สำรองข้อมูล</button></div>`);}
function renderDocuments(filter=""){shell("Document Center",`<div class="section-head"><h2>ทะเบียนควบคุมเอกสาร</h2><div class="toolbar"><input class="search" id="q" placeholder="ค้นหารหัส / ภาษา / ชื่อเอกสาร / แผนก"><button class="btn" data-go="bulk">⇧ Bulk Upload</button><button class="btn primary" data-action="add">＋ เพิ่มเอกสาร</button></div></div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Language</th><th>Document Title</th><th>Type</th><th>Department(s)</th><th>Rev.</th><th>Status</th><th>Effective Date</th><th>จัดการ</th></tr></thead><tbody id="doc-rows">${(filter?docs.filter(d=>filter==="all"||(filter==="Draft"?(d.status!=="Active"&&d.status!=="Review"):d.status===filter)):docs).length?tableRows(filter?docs.filter(d=>filter==="all"||(filter==="Draft"?(d.status!=="Active"&&d.status!=="Review"):d.status===filter)):docs):`<tr><td colspan="20"><div class="empty"><b>ไม่พบรายการเอกสาร</b>กด “เพิ่มเอกสาร” เพื่อเริ่มสร้างทะเบียน</div></td></tr>`}</tbody></table></div></div>`);$("#q").addEventListener("input",e=>{const q=e.target.value.toLowerCase();const list=docs.filter(d=>[d.code,d.language,d.title,getDepartments(d).join(" "),d.type].join(" ").toLowerCase().includes(q));$("#doc-rows").innerHTML=list.length?tableRows(list):`<tr><td colspan="20"><div class="empty">ไม่พบข้อมูลที่ตรงกัน</div></td></tr>`;});}
function renderCategories(){const types=TYPE_OPTIONS;shell("Document Categories",`<div class="notice">หมวดหมู่ด้านล่างเป็นโครงสร้างเริ่มต้น สามารถใช้กำหนดประเภทเอกสารในทะเบียนได้</div><div class="grid">${types.map((t,i)=>`<div class="stat clickable-card" data-type-filter="${esc(t)}" role="button" tabindex="0"><div class="stat-top">DOCUMENT TYPE <span class="stat-icon">${["📘","📋","🛠️","🗂️","🌏","📝"][i]}</span></div><strong style="font-size:15px">${t}</strong><small>${docs.filter(d=>d.type===t).length} รายการ</small></div>`).join("")}</div><div class="section-head"><h2>มาตรฐานที่เกี่ยวข้อง</h2></div><div class="grid"><div class="stat"><strong style="font-size:17px">ISO 9001:2015</strong><small>Quality Management System</small></div><div class="stat"><strong style="font-size:17px">ISO 45001:2018</strong><small>Occupational Health & Safety</small></div></div>`);}

let bulkRows=[];
let bulkFiles=[];
function normHeader(v){return String(v||"").trim().toLowerCase().replace(/[\s_\-./()]+/g,"");}
function baseName(name){return name.replace(/\.[^.]+$/,"").trim();}
function parseDocumentFilename(filename){
 const raw=baseName(filename).trim();
 const m=raw.match(/^((?:TOMS-)?[A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]+)\s+(.+?)(?:\s+Rev\.?\s*([0-9]+))?$/i);
 if(!m)return {code:raw,title:raw,type:TYPE_OPTIONS[3],department:"SF",revision:"00"};
 const code=m[1].trim(),parts=code.split("-");
 const hasToms=parts[0].toUpperCase()==="TOMS";
 return {code,title:m[2].trim(),type:normalizeDocumentType((hasToms?parts[1]:parts[0]).toUpperCase()),department:(hasToms?parts[2]:parts[1]).toUpperCase(),revision:(m[3]||"0").padStart(2,"0")};
}
function findColumn(headers, aliases){return headers.findIndex(h=>aliases.includes(normHeader(h)));}
function parseCSV(text){
  const rows=[];let row=[],cell="",quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&quoted&&n==='"'){cell+='"';i++;}else if(c==='"'){quoted=!quoted;}else if(c===","&&!quoted){row.push(cell);cell="";}else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&n==="\n")i++;row.push(cell);if(row.some(x=>String(x).trim()))rows.push(row);row=[];cell="";}else cell+=c;}
  row.push(cell);if(row.some(x=>String(x).trim()))rows.push(row);return rows;
}
async function unzipXlsx(file){
  const buf=await file.arrayBuffer(),v=new DataView(buf),u8=new Uint8Array(buf);
  let eocd=-1;for(let p=u8.length-22;p>=Math.max(0,u8.length-65558);p--){if(v.getUint32(p,true)===0x06054b50){eocd=p;break;}}
  if(eocd<0)throw Error("ไม่พบโครงสร้าง ZIP ของไฟล์ XLSX");
  const count=v.getUint16(eocd+10,true),cdOffset=v.getUint32(eocd+16,true),files={};let p=cdOffset;
  for(let i=0;i<count;i++){if(v.getUint32(p,true)!==0x02014b50)break;const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true),name=new TextDecoder().decode(u8.slice(p+46,p+46+nl));const lnl=v.getUint16(off+26,true),lel=v.getUint16(off+28,true),start=off+30+lnl+lel,comp=u8.slice(start,start+size);let data;if(method===0)data=comp;else if(method===8){const stream=new Blob([comp]).stream().pipeThrough(new DecompressionStream("deflate-raw"));data=new Uint8Array(await new Response(stream).arrayBuffer());}else throw Error("ไม่รองรับวิธีบีบอัด XLSX นี้");files[name]=new TextDecoder().decode(data);p+=46+nl+el+cl;}
  const parser=new DOMParser(), wb=parser.parseFromString(files["xl/workbook.xml"],"application/xml"), rel=parser.parseFromString(files["xl/_rels/workbook.xml.rels"],"application/xml");
  const first=wb.getElementsByTagName("sheet")[0];if(!first)throw Error("ไม่พบชีตใน Excel");
  const rid=first.getAttribute("r:id"), relNode=[...rel.getElementsByTagName("Relationship")].find(x=>x.getAttribute("Id")===rid);let target=relNode?.getAttribute("Target")||"worksheets/sheet1.xml";target=target.replace(/^\//,"");if(!target.startsWith("xl/"))target="xl/"+target;
  const shared=files["xl/sharedStrings.xml"]?parser.parseFromString(files["xl/sharedStrings.xml"],"application/xml"):null;
  const strings=shared?[...shared.getElementsByTagName("si")].map(si=>[...si.getElementsByTagName("t")].map(t=>t.textContent).join("")):[];
  const sheet=parser.parseFromString(files[target],"application/xml"), matrix=[];
  for(const r of [...sheet.getElementsByTagName("row")]){const arr=[];for(const c of [...r.getElementsByTagName("c")]){const ref=c.getAttribute("r"),col=(ref.match(/[A-Z]+/)||["A"])[0];let ix=0;for(const ch of col)ix=ix*26+ch.charCodeAt(0)-64;ix--;const type=c.getAttribute("t"),val=c.getElementsByTagName("v")[0]?.textContent||"";let value=type==="s"?strings[Number(val)]:type==="inlineStr"?[...c.getElementsByTagName("t")].map(t=>t.textContent).join(""):val;arr[ix]=value??"";}matrix.push(arr);}
  return matrix;
}
function renderBulk(){
 shell("Bulk Upload",`<div class="notice">นำเข้าเอกสารจำนวนมากได้ 2 วิธี: เลือกไฟล์เพื่อสร้างรายการจากชื่อไฟล์ หรือเลือกทะเบียน Excel (.xlsx / .csv) แล้วจับคู่ไฟล์แนบด้วยรหัสเอกสาร แนะนำให้สำรองข้อมูลก่อนนำเข้า</div>
 <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
 <div class="panel" style="padding:18px"><div class="stat-top">METHOD 01 <span class="stat-icon">⇧</span></div><h3 style="font-size:15px">อัปโหลดไฟล์จำนวนมาก</h3><p class="muted">ระบบใช้ชื่อไฟล์เป็นรหัสและชื่อเอกสารเบื้องต้น</p><input type="file" id="bulk-files-only" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"><div style="margin-top:12px"><button class="btn primary" id="build-from-files">สร้างรายการจากไฟล์ที่เลือก</button></div></div>
 <div class="panel" style="padding:18px"><div class="stat-top">METHOD 02 <span class="stat-icon">▦</span></div><h3 style="font-size:15px">นำเข้าทะเบียน Excel</h3><p class="muted">รองรับ .xlsx และ .csv โดยอ่านชีตแรกและแถวแรกเป็นหัวตาราง</p><div class="field"><label>ไฟล์ทะเบียน (.xlsx / .csv)</label><input type="file" id="bulk-excel" accept=".xlsx,.csv,text/csv"></div><div class="field" style="margin-top:10px"><label>ไฟล์แนบสำหรับจับคู่ (เลือกหลายไฟล์)</label><input type="file" id="bulk-attachments" multiple></div><div style="margin-top:12px"><button class="btn primary" id="build-from-excel">อ่านทะเบียนและจับคู่ไฟล์</button></div></div></div>
 <div class="section-head"><h2>ตรวจสอบก่อนนำเข้า</h2><div class="toolbar"><span class="muted" id="bulk-count">ยังไม่มีรายการ</span><button class="btn" id="bulk-clear">ล้างรายการ</button><button class="btn primary" id="bulk-save" ${bulkRows.length?"":"disabled"}>บันทึกทั้งหมด</button></div></div>
 <div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Language</th><th>Document Title</th><th>Document Type</th><th>Department(s)</th><th>Revision</th><th>สถานะ</th><th>Effective Date</th><th>ไฟล์แนบ</th><th>ผลตรวจสอบ</th></tr></thead><tbody id="bulk-preview"><tr><td colspan="10"><div class="empty">เลือกไฟล์หรือทะเบียน Excel เพื่อเริ่มต้น</div></td></tr></tbody></table></div></div>`);
 const update=()=>{const count=$("#bulk-count");if(count)count.textContent=`${bulkRows.length} รายการ`;const body=$("#bulk-preview");if(body)body.innerHTML=bulkRows.length?bulkRows.map((r,i)=>{const duplicate=docs.some(d=>docKey(d.code,d.type,d.language,d.title)===docKey(r.code,r.type,r.language,r.title));return `<tr><td><input data-row="${i}" data-key="code" value="${esc(r.code)}" style="width:190px"></td><td><select data-row="${i}" data-key="language"><option ${(!r.language||r.language==="ไม่ระบุ")?"selected":""}>ไม่ระบุ</option><option ${r.language==="ไทย"?"selected":""}>ไทย</option><option ${r.language==="English"?"selected":""}>English</option></select></td><td><input data-row="${i}" data-key="title" value="${esc(r.title)}" style="width:180px"></td><td><select data-row="${i}" data-key="type">${[...new Set([...TYPE_OPTIONS,normalizeDocumentType(r.type)].filter(Boolean))].map(t=>`<option value="${esc(t)}" ${normalizeDocumentType(r.type).trim().toLowerCase()===t.toLowerCase()?"selected":""}>${esc(t)}</option>`).join("")}</select></td><td><input data-row="${i}" data-key="department" value="${esc(r.department)}" placeholder="SF; HR; QA" style="width:125px"></td><td><input data-row="${i}" data-key="revision" value="${esc(r.revision)}" style="width:50px"></td><td><select data-row="${i}" data-key="status"><option ${r.status==="Draft"?"selected":""}>Draft</option><option ${r.status==="Review"?"selected":""}>Review</option><option ${r.status==="Active"?"selected":""}>Active</option><option ${r.status==="Obsolete"?"selected":""}>Obsolete</option></select></td><td>${fmtDate(r.effectiveDate)}</td><td>${r.file?esc(r.file.name):'<span class="muted">ไม่พบไฟล์</span>'}</td><td>${duplicate?'<span class="badge review">รหัส+ประเภท+ภาษา ซ้ำในระบบ</span>':r.error?`<span class="badge review">${esc(r.error)}</span>`:'<span class="badge active">พร้อม</span>'}</td></tr>`}).join(""):`<tr><td colspan="10"><div class="empty">ยังไม่มีรายการ</div></td></tr>`;const save=$("#bulk-save");if(save)save.disabled=!bulkRows.length;};
 const fromFiles=$("#build-from-files");fromFiles.onclick=()=>{const files=[...$("#bulk-files-only").files];bulkRows=files.map(file=>({...parseDocumentFilename(file.name),language:"ไม่ระบุ",status:"Active",file,error:""}));update();};
 $("#build-from-excel").onclick=async()=>{try{const excel=$("#bulk-excel").files[0];if(!excel){alert("กรุณาเลือกไฟล์ทะเบียน Excel หรือ CSV");return;}let matrix;if(excel.name.toLowerCase().endsWith(".csv"))matrix=parseCSV((await excel.text()).replace(/^\uFEFF/,""));else matrix=await unzipXlsx(excel);if(matrix.length<2)throw Error("ไม่พบข้อมูลในทะเบียน");const headers=matrix[0].map(x=>String(x||""));const codeIx=findColumn(headers,["documentno","documentnumber","documentcode","รหัสเอกสาร","เลขที่เอกสาร","รหัส"]);const titleIx=findColumn(headers,["documenttitle","title","ชื่อเอกสาร","ชื่อ"]);if(codeIx<0||titleIx<0)throw Error("หา column รหัสเอกสาร หรือชื่อเอกสารไม่พบ กรุณาตั้งหัวคอลัมน์ เช่น Document No. และ Document Title");const langIx=findColumn(headers,["language","lang","ภาษา","documentlanguage"]),typeIx=findColumn(headers,["documenttype","type","ประเภทเอกสาร","ประเภท"]),depIx=findColumn(headers,["department","departments","department(s)","แผนก","หน่วยงาน"]),revIx=findColumn(headers,["revision","rev","ครั้งที่แก้ไข"]),statusIx=findColumn(headers,["status","สถานะ"]),effIx=findColumn(headers,["effectivedate","วันที่บังคับใช้"]),reviewIx=findColumn(headers,["reviewdate","nextreviewdate","วันที่ทบทวน"]);const attach=[...$("#bulk-attachments").files];bulkRows=matrix.slice(1).filter(row=>String(row[codeIx]||"").trim()&&String(row[titleIx]||"").trim()).map(row=>{const code=String(row[codeIx]).trim(),pick=pickFile(attach,code,String(row[titleIx]).trim(),revIx>=0?String(row[revIx]||""):"");return {code,language:langIx>=0?String(row[langIx]||"ไม่ระบุ").trim():"ไม่ระบุ",title:String(row[titleIx]).trim(),type:typeIx>=0?normalizeDocumentType(String(row[typeIx]||TYPE_OPTIONS[3]).trim()):TYPE_OPTIONS[3],department:depIx>=0?String(row[depIx]||"SF"):"SF",revision:revIx>=0&&String(row[revIx]||"")?String(row[revIx]).trim().replace(/^\d$/,"0$&"):pick.rev||"00",status:statusIx>=0?normalizeStatus(row[statusIx]):"Active",effectiveDate:effIx>=0?excelDate(row[effIx]):"",reviewDate:reviewIx>=0?excelDate(row[reviewIx]):"",file:pick.file,error:pick.error};});update();if(!bulkRows.length)alert("ไม่พบแถวข้อมูลที่มีทั้งรหัสและชื่อเอกสาร");}catch(err){alert("อ่านทะเบียนไม่สำเร็จ: "+err.message);}};
 $("#bulk-preview").oninput=e=>{const t=e.target;if(t.dataset.row!==undefined)bulkRows[Number(t.dataset.row)][t.dataset.key]=t.value;};
 $("#bulk-preview").onchange=e=>{const t=e.target;if(t.dataset.row!==undefined)bulkRows[Number(t.dataset.row)][t.dataset.key]=t.value;};
 $("#bulk-clear").onclick=()=>{bulkRows=[];update();};
 $("#bulk-save").onclick=async()=>{const valid=bulkRows.filter(r=>String(r.code||"").trim()&&String(r.title||"").trim());const existingKeys=new Set(docs.map(d=>docKey(d.code,d.type,d.language,d.title)));const batchSeen=new Set();const duplicates=valid.filter(r=>{const k=docKey(r.code,r.type,r.language,r.title);if(existingKeys.has(k)||batchSeen.has(k))return true;batchSeen.add(k);return false;});if(duplicates.length&&!confirm(`พบรายการซ้ำ ${duplicates.length} รายการ (รหัส + ประเภท + ภาษา + ชื่อเอกสาร ตรงกัน) ระบบจะข้ามเฉพาะรายการซ้ำ และบันทึกรายการอื่นต่อ ต้องการดำเนินการหรือไม่?`))return;let saved=0,skipped=0;const processed=new Set();for(const r of valid){const key=docKey(r.code,r.type,r.language,r.title);if(existingKeys.has(key)||processed.has(key)){skipped++;continue;}processed.add(key);if(!r.code.trim()||!r.title.trim()){skipped++;continue;}let attachment=null,fileName="";if(r.file){attachment=await r.file.arrayBuffer();fileName=r.file.name;}const doc={id:crypto.randomUUID(),code:r.code.trim(),language:r.language||"ไม่ระบุ",title:r.title.trim(),type:r.type||TYPE_OPTIONS[3],departments:[...new Set(String(r.department||"SF").split(/[;,]/).map(x=>x.trim()).filter(Boolean))],department:[...new Set(String(r.department||"SF").split(/[;,]/).map(x=>x.trim()).filter(Boolean))].join("; "),revision:r.revision||"00",status:r.status||"Active",effectiveDate:r.effectiveDate||"",reviewDate:r.reviewDate||"",note:"นำเข้าด้วย Bulk Upload",attachment,fileName,updatedAt:new Date().toISOString()};await saveDoc(doc);saved++;}docs=await allDocs();bulkRows=[];alert(`บันทึกสำเร็จ ${saved} รายการ${skipped?` และข้าม ${skipped} รายการ`:""}`);go("documents");};
 update();
}
function excelDate(v){if(!v)return "";if(/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return String(v);if(!isNaN(Number(v))){const d=new Date(Date.UTC(1899,11,30)+Number(v)*86400000);return d.toISOString().slice(0,10);}const d=new Date(v);return isNaN(d)? "":d.toISOString().slice(0,10);}

function renderRevision(){shell("Revision Control",`<div class="notice">ระบบเก็บประวัติ Revision ทุกครั้งที่เปลี่ยนเลข Rev. โดยสำเนาข้อมูลและไฟล์แนบฉบับเดิมไว้ใน Browser (IndexedDB) และกำหนดฉบับล่าสุดเป็น Current</div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Language</th><th>Document Title</th><th>Current Revision</th><th>Archived Revisions</th><th>Last Updated</th><th>Status</th><th></th></tr></thead><tbody>${docs.length?docs.map(d=>`<tr><td>${esc(d.code)}</td><td>${esc(d.language||"ไม่ระบุ")}</td><td>${esc(d.title)}</td><td><b>${esc(d.revision||"00")}</b></td><td>${(d.revisionHistory||[]).length}</td><td>${fmtDate(d.updatedAt?.slice(0,10))}</td><td>${statusBadge(d.status)}</td><td><button class="btn" data-history="${esc(d.id)}">ดูประวัติ</button></td></tr>`).join(""):`<tr><td colspan="20"><div class="empty">ยังไม่มีข้อมูล Revision</div></td></tr>`}</tbody></table></div></div>`);}
function renderDepartments(){const deps=[...new Set(["SF",...docs.flatMap(d=>getDepartments(d))])];shell("Departments",`<div class="notice">ข้อมูลแผนกเริ่มต้นตามข้อมูลที่ได้รับคือ SF เอกสารหนึ่งรายการสามารถระบุได้หลายแผนก โดยคั่นรหัสแผนกด้วยเครื่องหมาย ;</div><div class="grid">${deps.map(d=>`<div class="stat clickable-card" data-department-filter="${esc(d)}" role="button" tabindex="0"><div class="stat-top">DEPARTMENT <span class="stat-icon">⌂</span></div><strong>${esc(d)}</strong><small>${docs.filter(x=>getDepartments(x).includes(d)).length} เอกสาร</small></div>`).join("")}</div>`);}
function renderReview(){const today=new Date().toISOString().slice(0,10),list=docs.filter(d=>d.reviewDate&&d.reviewDate<=new Date(Date.now()+30*86400000).toISOString().slice(0,10));shell("Review & Expiry",`<div class="notice">รายการที่มีวันทบทวนภายใน 30 วัน หรือเลยกำหนดแล้ว จะแสดงที่นี่ โปรดตรวจสอบวันที่และสถานะกับเอกสารต้นฉบับ</div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Language</th><th>Document Title</th><th>Review Date</th><th>สถานะ</th></tr></thead><tbody>${list.length?list.map(d=>`<tr class="click-row" data-view="${esc(d.id)}" tabindex="0"><td>${esc(d.code)}</td><td>${esc(d.language||"ไม่ระบุ")}</td><td>${esc(d.title)}</td><td>${fmtDate(d.reviewDate)}</td><td>${d.reviewDate<today?'<span class="badge review">เกินกำหนด</span>':'<span class="badge active">ภายใน 30 วัน</span>'}</td></tr>`).join(""):`<tr><td colspan="5"><div class="empty">ไม่มีรายการทบทวนใน 30 วันข้างหน้า</div></td></tr>`}</tbody></table></div></div>`);}
function renderBackup(){shell("Backup & Restore",`<div class="notice">ข้อมูลทะเบียนและไฟล์แนบที่เก็บในฐานข้อมูล Browser จะถูกส่งออกเป็นไฟล์ JSON การสำรองข้อมูลควรทำเป็นประจำ และเก็บไฟล์ไว้ในพื้นที่บริษัทที่ได้รับอนุญาต</div><div class="grid"><div class="stat"><div class="stat-top">จำนวนเอกสาร <span class="stat-icon">📚</span></div><strong>${docs.length}</strong><small>รายการในฐานข้อมูลนี้</small></div><div class="stat"><div class="stat-top">พื้นที่จัดเก็บ <span class="stat-icon">◫</span></div><strong>Browser</strong><small>IndexedDB ในเครื่องนี้</small></div></div><div class="section-head"><h2>จัดการข้อมูล</h2></div><div class="panel" style="padding:20px"><div class="quick"><button class="btn primary" data-action="export">⇩ Export Backup (.json)</button><button class="btn" data-action="import">⇧ Import Backup (.json)</button></div><p class="muted" style="line-height:1.8;margin-top:18px">คำเตือน: การล้างข้อมูลเว็บไซต์ / Browser profile หรือเปลี่ยนเครื่องอาจทำให้ข้อมูลหาย ควร Export Backup ก่อนทุกครั้ง การ Import จะใช้รหัสเอกสาร + ประเภทเอกสาร + ภาษา + ชื่อเอกสาร เป็นตัวตรวจสอบรายการซ้ำ และรองรับหลายแผนกในเอกสารเดียว</p></div>`);}
function viewDocument(id){const d=docs.find(x=>x.id===id);if(!d)return;const bytes=d.attachment;let preview="",url="";if(bytes){const blob=new Blob([bytes],{type:guessMime(d.fileName||"")});url=URL.createObjectURL(blob);const mime=blob.type;if(mime.startsWith("image/"))preview=`<img class="file-preview-image" src="${url}" alt="${esc(d.fileName)}">`;else if(mime==="application/pdf")preview=`<iframe class="file-preview-frame" src="${url}#toolbar=1" title="${esc(d.fileName)}"></iframe>`;else if(mime.startsWith("text/"))preview=`<iframe class="file-preview-frame" src="${url}" title="${esc(d.fileName)}"></iframe>`;else preview=`<div class="file-unpreviewable"><div class="file-symbol">▤</div><b>ไฟล์นี้ไม่รองรับการแสดงตัวอย่างโดยตรงใน Browser</b><p>${esc(d.fileName||"ไฟล์แนบ")}</p><a class="btn primary" href="${url}" download="${esc(d.fileName||"document")}">ดาวน์โหลด / เปิดด้วยโปรแกรมที่รองรับ</a></div>`;}else preview=`<div class="file-unpreviewable"><div class="file-symbol">—</div><b>ยังไม่มีไฟล์แนบ</b><p>สามารถเพิ่มไฟล์ได้จากเมนูแก้ไขเอกสาร</p></div>`;
const modal=document.createElement("div");modal.className="viewer-backdrop";modal.id="document-viewer";modal.innerHTML=`<section class="viewer-modal" role="dialog" aria-modal="true" aria-label="รายละเอียดเอกสาร"><header class="viewer-head"><div><div class="eyebrow">DOCUMENT PREVIEW</div><h2>${esc(d.code)} — ${esc(d.title)}</h2></div><button class="btn" data-close-viewer>✕ ปิด</button></header><div class="viewer-body"><div class="viewer-meta"><div><small>Document No.</small><b>${esc(d.code)}</b></div><div><small>Document Title</small><b>${esc(d.title)}</b></div><div><small>Document Type</small><b>${esc(d.type||"—")}</b></div><div><small>Language</small><b>${esc(d.language||"ไม่ระบุ")}</b></div><div><small>Department(s)</small><b>${esc(getDepartments(d).join(", ")||"—")}</b></div><div><small>Revision / Status</small><b>${esc(d.revision||"00")} · ${esc(d.status||"Draft")}</b></div><div><small>Effective Date</small><b>${fmtDate(d.effectiveDate)}</b></div><div class="viewer-note"><small>หมายเหตุ</small><b>${esc(d.note||"—")}</b></div></div><div class="preview-heading"><b>ไฟล์เอกสารแนบ</b><span>${esc(d.fileName||"ไม่มีไฟล์")}</span></div><div class="file-preview">${preview}</div></div><footer class="viewer-foot"><button class="btn" data-close-viewer>ปิด</button><button class="btn" data-history="${esc(d.id)}">ประวัติ Revision (${(d.revisionHistory||[]).length})</button><button class="btn primary" data-edit="${esc(d.id)}">แก้ไขข้อมูล</button></footer></section>`;document.body.appendChild(modal);modal.querySelectorAll("[data-close-viewer]").forEach(b=>b.onclick=()=>{modal.remove();if(url)URL.revokeObjectURL(url);});modal.addEventListener("click",e=>{if(e.target===modal){modal.remove();if(url)URL.revokeObjectURL(url);}});modal.querySelector("[data-edit]").onclick=()=>{modal.remove();if(url)URL.revokeObjectURL(url);addForm(d);};}
function viewRevisionHistory(id){const d=docs.find(x=>x.id===id);if(!d)return;const history=[...(d.revisionHistory||[])].reverse();const modal=document.createElement("div");modal.className="viewer-backdrop";modal.id="revision-history-viewer";modal.innerHTML=`<section class="viewer-modal" role="dialog" aria-modal="true" aria-label="Revision History"><header class="viewer-head"><div><div class="eyebrow">REVISION HISTORY</div><h2>${esc(d.code)} — ${esc(d.title)}</h2></div><button class="btn" data-close-history>✕ ปิด</button></header><div class="viewer-body"><div class="notice">ฉบับปัจจุบัน: Rev. ${esc(d.revision||"00")} · ประวัติฉบับเก่าที่เก็บไว้ ${history.length} Revision</div>${history.length?history.map((h,i)=>`<div class="panel" style="padding:16px;margin:12px 0"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><b>Rev. ${esc(h.revision||"00")}</b><span class="badge">Superseded</span></div><p class="muted">วันที่มีผล: ${fmtDate(h.effectiveDate)} · วันที่เก็บประวัติ: ${fmtDate(h.archivedAt?.slice(0,10))}</p><p><b>รายละเอียดการเปลี่ยนแปลงก่อนเข้าสู่ Rev. ปัจจุบัน</b><br>${esc(h.changeNote||"ไม่ได้ระบุ")}</p><p class="muted">ไฟล์เดิม: ${esc(h.fileName||"ไม่มีไฟล์แนบ")}</p>${h.attachment?`<button class="btn" data-download-rev="${i}">ดาวน์โหลดไฟล์ Rev. ${esc(h.revision||"00")}</button>`:""}</div>`).join(""):`<div class="empty"><b>ยังไม่มีประวัติ Revision</b>เมื่อแก้ไขเลข Rev. และบันทึก ระบบจะเก็บฉบับเดิมไว้ที่นี่</div>`}</div><footer class="viewer-foot"><button class="btn" data-close-history>ปิด</button></footer></section>`;document.body.appendChild(modal);modal.querySelectorAll("[data-close-history]").forEach(b=>b.onclick=()=>modal.remove());modal.addEventListener("click",e=>{if(e.target===modal)modal.remove();});modal.querySelectorAll("[data-download-rev]").forEach(b=>b.onclick=()=>{const h=history[Number(b.dataset.downloadRev)];if(h?.attachment)download(new Blob([h.attachment],{type:guessMime(h.fileName||"")}),h.fileName||`${d.code}-Rev-${h.revision||"00"}`);});}
function guessMime(name){const ext=String(name).split(".").pop().toLowerCase();return ({pdf:"application/pdf",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",txt:"text/plain",csv:"text/csv",html:"text/html"})[ext]||"application/octet-stream";}
function render(){docs.sort((a,b)=>a.code.localeCompare(b.code));({dashboard:renderDashboard,documents:renderDocuments,categories:renderCategories,revision:renderRevision,departments:renderDepartments,review:renderReview,backup:renderBackup,bulk:renderBulk}[currentPage]||renderDashboard)();}
function go(p){currentPage=p;document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.page===p));render();}
function addForm(existing){const d=existing||{};const html=`<div class="section-head"><h2>${existing?"แก้ไขข้อมูลเอกสาร":"เพิ่มเอกสารใหม่"}</h2><button class="btn" data-go="documents">← กลับ</button></div><div class="panel"><form id="doc-form"><div class="form-grid">
<div class="field"><label>Document No. *</label><input name="code" required value="${esc(d.code)}" placeholder="เช่น SP-QI-03 หรือ TOMS-SP-MS-01" autocomplete="off"><small class="muted">รองรับรหัสหลายรูปแบบ เช่น SP-QI-03, TOMS-SP-MS-01 และรหัสที่มีเครื่องหมาย -</small></div>
<div class="field"><label>Language / ภาษา</label><select name="language"><option ${(!d.language||d.language==="ไม่ระบุ")?"selected":""}>ไม่ระบุ</option><option ${d.language==="ไทย"?"selected":""}>ไทย</option><option ${d.language==="English"?"selected":""}>English</option></select></div>
<div class="field"><label>Document Title *</label><input name="title" required value="${esc(d.title)}" placeholder="ชื่อเอกสาร"></div>
<div class="field"><label>Document Type</label><select name="type">${TYPE_OPTIONS.map(t=>`<option ${d.type===t?"selected":""}>${t}</option>`).join("")}</select></div>
<div class="field"><label>Department(s) / แผนกที่เกี่ยวข้อง</label><input name="departments" value="${esc(getDepartments(d).join("; "))}" placeholder="เช่น SF; HR; QA"><small class="muted">ใส่หลายแผนกคั่นด้วยเครื่องหมาย ; (semicolon)</small></div>
<div class="field"><label>Revision</label><input name="revision" value="${esc(d.revision||"00")}"></div>
<div class="field"><label>Status</label><select name="status">${["Draft","Review","Active","Obsolete"].map(t=>`<option ${d.status===t?"selected":""}>${t}</option>`).join("")}</select></div>
<div class="field"><label>Effective Date</label><input type="date" name="effectiveDate" value="${esc(d.effectiveDate)}"></div>
<input type="hidden" name="reviewDate" value="${esc(d.reviewDate)}">
<div class="field full"><label>หมายเหตุ</label><textarea name="note" rows="3">${esc(d.note)}</textarea></div>
<div class="field full"><label>รายละเอียดการเปลี่ยนแปลง Revision (กรอกเมื่อเปลี่ยน Rev.)</label><textarea name="revisionChangeNote" rows="2" placeholder="เช่น ปรับปรุงขั้นตอนการปฏิบัติงาน / แก้ไขแบบฟอร์ม">${esc(d.revisionChangeNote||"")}</textarea></div>
<div class="field full"><label>ไฟล์เอกสารแนบ (เลือกจากเครื่อง / จำกัดตามความจุ Browser)</label><input type="file" name="attachment" id="attachment"></div>
<div class="field full muted">${d.fileName?`ไฟล์ปัจจุบัน: ${esc(d.fileName)} (หากไม่เลือกไฟล์ใหม่จะคงข้อมูลเดิมไว้)`:"ยังไม่มีไฟล์แนบ"}</div>
</div><div style="padding:0 18px 18px;display:flex;gap:8px"><button class="btn primary" type="submit">บันทึกข้อมูล</button><button class="btn" type="button" data-go="documents">ยกเลิก</button>${existing?`<button class="btn danger" type="button" id="delete-doc">ลบรายการ</button>`:""}</div></form></div>`;
shell(existing?"Edit Document":"Add Document",html);
$("#doc-form").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),file=$("#attachment").files[0];let attachment=d.attachment||null,fileName=d.fileName||"";if(file){attachment=await file.arrayBuffer();fileName=file.name;}const departments=[...new Set(String(f.get("departments")||"SF").split(/[;,]/).map(x=>x.trim()).filter(Boolean))];const nextRevision=f.get("revision").trim()||"00";const revisionChanged=!!existing&&String(d.revision||"00").trim()!==nextRevision;const revisionHistory=[...(d.revisionHistory||[])];if(revisionChanged){revisionHistory.push({revision:d.revision||"00",code:d.code,language:d.language||"ไม่ระบุ",title:d.title,type:d.type,departments:getDepartments(d),status:d.status||"Draft",effectiveDate:d.effectiveDate||"",reviewDate:d.reviewDate||"",note:d.note||"",attachment:d.attachment||null,fileName:d.fileName||"",archivedAt:new Date().toISOString(),changeNote:String(f.get("revisionChangeNote")||"").trim()});}const doc={id:d.id||crypto.randomUUID(),code:f.get("code").trim(),language:f.get("language")||"ไม่ระบุ",title:f.get("title").trim(),type:f.get("type"),departments,department:departments.join("; "),revision:nextRevision,status:f.get("status")||"Draft",effectiveDate:f.get("effectiveDate"),reviewDate:f.get("reviewDate"),note:f.get("note"),revisionChangeNote:String(f.get("revisionChangeNote")||"").trim(),revisionHistory,attachment,fileName,updatedAt:new Date().toISOString()};if(docs.some(x=>docKey(x.code,x.type,x.language,x.title)===docKey(doc.code,doc.type,doc.language,doc.title)&&x.id!==doc.id)){alert("รหัสเอกสาร ประเภท ภาษา และชื่อเอกสารนี้มีอยู่แล้ว กรุณาตรวจสอบรายการเดิม");return;}await saveDoc(doc);docs=await allDocs();go("documents");};
if(existing)$("#delete-doc").onclick=async()=>{if(confirm("ยืนยันลบรายการนี้?")){await deleteDoc(d.id);docs=await allDocs();go("documents");}};
}
function encodeAttachment(value){return value?Array.from(new Uint8Array(value)):null;}
function serializeDoc(d){return {...d,attachment:encodeAttachment(d.attachment),revisionHistory:(d.revisionHistory||[]).map(h=>({...h,attachment:encodeAttachment(h.attachment)}))};}
function deserializeDoc(raw){return {...raw,attachment:Array.isArray(raw.attachment)?new Uint8Array(raw.attachment).buffer:raw.attachment||null,revisionHistory:(raw.revisionHistory||[]).map(h=>({...h,attachment:Array.isArray(h.attachment)?new Uint8Array(h.attachment).buffer:h.attachment||null}))};}
async function exportBackup(){const payload={app:"TOMS ISO Digital Center",formatVersion:2,exportedAt:new Date().toISOString(),documents:docs.map(serializeDoc)};const blob=new Blob([JSON.stringify(payload)],{type:"application/json"});download(blob,`TOMS-ISO-Backup-${new Date().toISOString().slice(0,10)}.json`);}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
// Read the selected file while its input reference is still live. No upload is involved.
function fileReaderText(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result??""));
    reader.onerror=()=>reject(reader.error||new Error("File read failed"));
    reader.onabort=()=>reject(new DOMException("File read cancelled","AbortError"));
    reader.readAsText(file,"UTF-8");
  });
}
async function readBackupText(file){
  if(!file)throw new Error("กรุณาเลือกไฟล์ Backup JSON");
  if(!file.size)throw new Error("ไฟล์สำรองว่างเปล่า (0 bytes) กรุณาตรวจสอบไฟล์ต้นฉบับ");
  let text;
  try{
    text=typeof file.text==="function"?await file.text():await fileReaderText(file);
  }catch(err){
    // The native FileReader is a compatibility fallback, not a permission bypass.
    const readError=["NotReadableError","NotFoundError","SecurityError"].includes(err?.name)||/could not be read|permission/i.test(err?.message||"");
    if(!readError)throw err;
    try{text=await fileReaderText(file);}
    catch(fallback){
      const problem=new Error("เบราว์เซอร์อ่านไฟล์ \u201c"+file.name+"\u201d ไม่ได้\nกรุณาคัดลอกไฟล์ไปที่ Downloads หรือ Desktop บนเครื่องจริง (หากอยู่บน Server/OneDrive/iCloud ให้ดาวน์โหลดจนเสร็จก่อน) แล้วเลือกไฟล์ใหม่\nหากยังไม่ได้ ให้ Export Backup ใหม่จากระบบต้นฉบับ\nรายละเอียด: "+(fallback?.message||err?.message||"NotReadableError"));
      problem.name="NotReadableError";
      throw problem;
    }
  }
  return String(text).replace(/^\uFEFF/,"");
}
async function parseBackupFile(file){
  const text=await readBackupText(file);
  let payload;
  try{payload=JSON.parse(text);}catch(e){throw new Error("ไฟล์ไม่ใช่ JSON สำรองข้อมูลที่สมบูรณ์ กรุณาเลือกไฟล์ TOMS-ISO-Backup-*.json ไม่ใช่ ZIP หรือ Excel");}
  if(!payload||!Array.isArray(payload.documents)||payload.trash!=null&&!Array.isArray(payload.trash))throw new Error("รูปแบบไฟล์ไม่ถูกต้อง: ไม่พบรายการ documents หรือรูปแบบ trash ไม่ถูกต้อง");
  return payload;
}
async function importBackup(file){try{const p=await parseBackupFile(file);if(!p||!Array.isArray(p.documents))throw Error("รูปแบบไฟล์ไม่ถูกต้อง");for(const raw of p.documents){const d=deserializeDoc({...raw,id:raw.id||crypto.randomUUID(),updatedAt:raw.updatedAt||new Date().toISOString()});await saveDoc(d);}docs=await allDocs();render();alert("นำเข้าข้อมูลสำเร็จ");}catch(e){alert("นำเข้าไม่สำเร็จ: "+e.message);}}
document.addEventListener("click",e=>{const nav=e.target.closest("[data-page]");if(nav){go(nav.dataset.page);return;}const goBtn=e.target.closest("[data-go]");if(goBtn){go(goBtn.dataset.go);return;}const action=e.target.closest("[data-action]")?.dataset.action;if(action==="add")addForm();if(action==="export")exportBackup();if(action==="import"&&!backupImportBusy)$("#import-file").click();const edit=e.target.closest("[data-edit]");if(edit){const d=docs.find(x=>x.id===edit.dataset.edit);if(d)addForm(d);return;}const view=e.target.closest("[data-view]");if(view){viewDocument(view.dataset.view);return;}const history=e.target.closest("[data-history]");if(history){viewRevisionHistory(history.dataset.history);return;}const card=e.target.closest("[data-open-docs]");if(card){renderDocuments(card.dataset.openDocs);return;}const typeCard=e.target.closest("[data-type-filter]");if(typeCard){renderDocumentsBy(d=>d.type===typeCard.dataset.typeFilter);return;}const depCard=e.target.closest("[data-department-filter]");if(depCard){renderDocumentsBy(d=>getDepartments(d).includes(depCard.dataset.departmentFilter));return;}});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches(".clickable-card")){e.preventDefault();e.target.click();}if(e.key==="Enter"&&e.target.matches("tr[data-view]"))viewDocument(e.target.dataset.view);});
function renderDocumentsBy(predicate){const list=docs.filter(predicate);shell("Document Center",`<div class="section-head"><h2>ทะเบียนควบคุมเอกสาร <span class="muted">(${list.length} รายการ)</span></h2><div class="toolbar"><button class="btn" data-go="documents">แสดงทั้งหมด</button><button class="btn" data-go="bulk">⇧ Bulk Upload</button><button class="btn primary" data-action="add">＋ เพิ่มเอกสาร</button></div></div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Document No.</th><th>Language</th><th>Document Title</th><th>Type</th><th>Department(s)</th><th>Rev.</th><th>Status</th><th>Effective Date</th><th>จัดการ</th></tr></thead><tbody>${list.length?tableRows(list):`<tr><td colspan="20"><div class="empty">ไม่พบรายการ</div></td></tr>`}</tbody></table></div></div>`);}

let backupImportBusy=false;
async function handleBackupFileChange(e){
  const input=e.currentTarget;
  if(backupImportBusy)return;
  const file=input.files?.[0];
  if(!file)return;
  backupImportBusy=true;
  const buttons=[...document.querySelectorAll('[data-action="import"]')];
  const original=buttons.map(b=>({b,disabled:b.disabled,html:b.innerHTML}));
  for(const b of buttons){b.disabled=true;b.setAttribute("aria-busy","true");b.textContent="กำลังอ่าน / นำเข้าไฟล์…";}
  try{
    // IMPORTANT: do not clear the file input until importBackup has settled.
    await importBackup(file);
  }catch(err){
    alert("นำเข้าไม่สำเร็จ: "+(err?.message||String(err)));
  }finally{
    input.value="";
    backupImportBusy=false;
    window.dispatchEvent(new Event("iso-data-changed"));
    for(const {b,disabled,html} of original){b.disabled=disabled;b.removeAttribute("aria-busy");b.innerHTML=html;}
  }
}
$("#import-file").addEventListener("change",handleBackupFileChange);
(async()=>{try{if(!("indexedDB" in window))throw Error("Browser นี้ไม่รองรับ IndexedDB");db=await openDB();await migrateFiles();docs=await allDocs();for(const d of docs){let changed=false;const nt=normalizeDocumentType(d.type);if(nt!==d.type){d.type=nt;changed=true;}for(const h of (d.revisionHistory||[])){const ht=normalizeDocumentType(h.type);if(ht!==h.type){h.type=ht;changed=true;}}if(changed){d.updatedAt=new Date().toISOString();await saveDoc(d);}}docs=await allDocs();render();}catch(e){$("#content").innerHTML=`<div class="notice">ไม่สามารถเปิดฐานข้อมูลใน Browser ได้: ${esc(e.message)} กรุณาใช้ Microsoft Edge หรือ Chrome รุ่นปัจจุบัน และเปิดไฟล์จากโฟลเดอร์ที่เชื่อถือได้</div>`;}})();
