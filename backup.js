// Export Backup: เข้ารหัสไฟล์ด้วย Browser โดยตรง เก็บเป็น Blob ทีละรายการ และแสดงความคืบหน้า
(()=>{
  let busy=false;
  const b64=v=>!v?Promise.resolve(null):new Promise((res,rej)=>{
    const r=new FileReader();
    r.onload=()=>res(r.result.slice(r.result.indexOf(',')+1));
    r.onerror=()=>rej(r.error);
    r.readAsDataURL(v instanceof Blob?v:new Blob([v]));
  });
  async function pack(d){
    const history=[];
    for(const h of d.revisionHistory||[])history.push({...h,attachment:await b64(h.attachment)});
    return {...d,attachment:await b64(d.attachment),revisionHistory:history};
  }
  exportBackup=async function(){
    if(busy)return;busy=true;
    const box=document.createElement('div');
    box.setAttribute('role','status');
    box.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;padding:12px 20px;border-radius:12px;background:#333;color:#fff';
    box.textContent='กำลังเตรียมไฟล์สำรอง…';
    document.body.append(box);
    let now='';
    try{
      const trash=await readTrash(),total=docs.length+trash.length;
      let done=0;
      const add=async(parts,item,i,doc,wrap)=>{
        now=`${doc.code} ${doc.fileName||''}`;
        box.textContent=`กำลังสำรอง ${++done}/${total}: ${now}`;
        parts.push(new Blob([(i?',':'')+JSON.stringify(wrap(await pack(doc)))]));
      };
      const parts=[`{"app":"TOMS ISO Digital Center","formatVersion":3,"exportedAt":"${new Date().toISOString()}","documents":[`];
      for(const [i,d] of docs.entries())await add(parts,d,i,d,x=>x);
      parts.push('],"trash":[');
      for(const [i,t] of trash.entries())await add(parts,t,i,t.doc,x=>({...t,doc:x}));
      parts.push(']}');
      download(new Blob(parts,{type:'application/json'}),`TOMS-ISO-Backup-${new Date().toISOString().slice(0,10)}.json`);
      try{localStorage.setItem(BACKUP_KEY,String(Date.now()));}catch{}
      if(currentPage==='dashboard')render();
    }catch(e){alert(`สำรองข้อมูลไม่สำเร็จ ${now}\n${e.name}: ${e.message}`);}
    finally{box.remove();busy=false;}
  };
})();
