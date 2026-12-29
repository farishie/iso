// Backup เฉพาะทะเบียน (ไม่มีไฟล์แนบ) และแสดงขนาดไฟล์แนบรวม
(()=>{
  const size=v=>v?.size??v?.byteLength??0;
  const bare=d=>({...d,attachment:null,revisionHistory:(d.revisionHistory||[]).map(h=>({...h,attachment:null}))});
  function exportRegister(){
    // ใช้ชื่อ register แทน documents เพื่อให้โปรแกรมรุ่นเก่าปฏิเสธไฟล์นี้ ไม่นำไปทับไฟล์แนบ
    const data={app:'TOMS ISO Digital Center',registerOnly:true,exportedAt:new Date().toISOString(),register:docs.map(bare)};
    download(new Blob([JSON.stringify(data)],{type:'application/json'}),`TOMS-ISO-Register-only-${new Date().toISOString().slice(0,10)}.json`);
  }
  const baseImport=importBackup;
  importBackup=async function(file){
    let p;
    try{p=JSON.parse(await file.slice(0,200).text().then(h=>h.includes('"registerOnly":true')?file.text():'null'));}
    catch(e){alert('นำเข้าไม่สำเร็จ: '+e.message);return;}
    if(!p)return baseImport(file);
    // เพิ่มเฉพาะรายการที่ยังไม่มี รายการเดิมและไฟล์แนบไม่ถูกแตะ
    const key=d=>docKey(d.code,normalizeDocumentType(d.type),d.language,d.title);
    const ids=new Set(docs.map(d=>d.id)),keys=new Set(docs.map(key));
    const documents=p.register.filter(d=>!ids.has(d.id)&&!keys.has(key(d)));
    if(!documents.length){alert('ไม่มีรายการใหม่ให้นำเข้า รายการเดิมไม่ถูกแก้ไข');return;}
    return baseImport({text:async()=>JSON.stringify({exportedAt:p.exportedAt,documents})});
  };
  const basePage=renderBackup;
  renderBackup=function(){
    basePage();
    const total=docs.reduce((n,d)=>n+size(d.attachment)+(d.revisionHistory||[]).reduce((m,h)=>m+size(h.attachment),0),0);
    const box=document.createElement('div');box.className='panel';box.style.cssText='padding:20px;margin-top:16px';
    box.innerHTML=`<p>ไฟล์แนบรวมประมาณ <b>${(total/1048576).toFixed(1)} MB</b></p><button class="btn" type="button">⇩ Backup เฉพาะทะเบียน (ไม่มีไฟล์แนบ)</button><p class="muted">ใช้แทน Export Backup เต็มไม่ได้ เมื่อ Import จะเพิ่มเฉพาะรายการที่ยังไม่มี ไม่ย้อนการแก้ไขของรายการเดิม</p>`;
    box.querySelector('button').onclick=exportRegister;
    $('#content').append(box);
  };
})();
