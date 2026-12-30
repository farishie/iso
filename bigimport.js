// Import Backup แบบอ่านทีละรายการ รองรับไฟล์ใหญ่ (แทนการอ่านทั้งไฟล์ด้วย file.text())
(()=>{
  async function scan(file,onItem){
    const reader=file.stream().pipeThrough(new TextDecoderStream()).getReader();
    const meta={arrays:[]};
    let depth=0,inStr=false,esc=false,key='',list='',item=null,str=null;
    for(;;){
      const {value:s,done:end}=await reader.read();
      if(end)break;
      let i=0,itemFrom=0,strFrom=0;
      while(i<s.length){
        if(inStr){
          if(esc){esc=false;i++;continue;}
          const re=/["\\]/g;re.lastIndex=i;const m=re.exec(s);
          if(!m)break;
          i=m.index+1;
          if(m[0]==='\\'){esc=true;continue;}
          inStr=false;
          if(str!==null){
            const v=JSON.parse('"'+str+s.slice(strFrom,i-1)+'"');str=null;
            if(key==='exportedAt'&&v!=='exportedAt')meta.exportedAt=v;
            key=v;
          }
          continue;
        }
        const re=/["{}\[\]]/g;re.lastIndex=i;const m=re.exec(s);
        if(!m)break;
        const c=m[0];i=m.index+1;
        if(c==='"'){inStr=true;if(depth===1){str='';strFrom=i;}}
        else if(c==='{'||c==='['){
          if(depth===1&&c==='['){list=key;meta.arrays.push(list);}
          if(depth===2&&c==='{'){item=[];itemFrom=m.index;}
          depth++;
        }else{
          depth--;
          if(depth===2&&item){
            item.push(s.slice(itemFrom,i));
            const obj=JSON.parse(item.join(''));item=null;
            await onItem(list,obj);
          }
        }
      }
      if(item){item.push(s.slice(itemFrom));itemFrom=0;}
      if(str!==null){str+=s.slice(strFrom);}
    }
    if(depth!==0||inStr)throw Error('ไฟล์สำรองไม่ครบ อาจคัดลอกหรือดาวน์โหลดไม่เสร็จ');
    return meta;
  }
  let busy=false;
  importBackup=async function(file){
    if(busy)return;busy=true;
    const box=document.createElement('div');
    box.setAttribute('role','status');
    box.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;padding:12px 20px;border-radius:12px;background:#333;color:#fff';
    document.body.append(box);
    let saved=0;
    try{
      const key=d=>docKey(d.code,normalizeDocumentType(d.type),d.language,d.title);
      const ids=new Set(docs.map(d=>d.id)),owner=new Map(docs.map(d=>[key(d),d.id]));
      const previousTrash=new Set((await readTrash()).map(t=>t.key));
      let added=0,replaced=0,skipped=0,n=0;
      // รอบที่ 1: ตรวจทั้งไฟล์และนับ โดยยังไม่บันทึก
      const meta=await scan(file,(list,raw)=>{
        if(list!=='documents')return;
        box.textContent=`กำลังตรวจไฟล์… ${++n} รายการ`;
        const id=raw.id||Symbol(),k=key(raw);
        if(owner.has(k)&&owner.get(k)!==id){skipped++;return;}
        ids.has(id)?replaced++:added++;ids.add(id);owner.set(k,id);
      });
      if(!meta.arrays.includes('documents'))throw Error('รูปแบบไฟล์ไม่ถูกต้อง');
      if(!confirm(`ไฟล์สำรองวันที่ ${fmtDate(meta.exportedAt)}\nเพิ่มใหม่ ${added} รายการ\nเขียนทับของเดิม ${replaced} รายการ\nข้ามเพราะซ้ำ ${skipped} รายการ\n\nต้องการนำเข้าหรือไม่?`))return;
      const now=new Map(docs.map(d=>[key(d),d.id])),used=new Set(docs.map(d=>d.id)),imported=new Set();
      window.restoring=true;
      await scan(file,async(list,raw)=>{
        if(list==='documents'){
          const d=deserializeDoc({...raw,id:raw.id||crypto.randomUUID(),updatedAt:raw.updatedAt||new Date().toISOString()});
          // Registry-only exports cannot replace or detach this browser's existing originals.
          const local=docs.find(x=>x.id===d.id);
          if(local){
            const parts=[local,...(local.revisionHistory||[])];
            const incoming=[d,...(d.revisionHistory||[])];
            for(const prev of parts){
              if(!prev.attachment&&!prev.serverAttachment)continue;
              const match=incoming.filter(p=>p.fileName===prev.fileName&&String(p.revision||"00")===String(prev.revision||"00")&&p.archivedAt===prev.archivedAt);
              if(match.length!==1)throw Error("ข้อมูลเดิมมีไฟล์แนบคนละรุ่น กรุณาตรวจสอบ "+d.code);
              const next=match[0];
              if(prev.serverAttachment&&next.serverAttachment&&prev.serverAttachment.hash!==next.serverAttachment.hash)
                throw Error("พาธไฟล์แนบต่างจากเดิม "+d.code);
              if(prev.attachment&&!next.attachment)next.attachment=prev.attachment;
              if(prev.serverAttachment&&!next.serverAttachment&&!next.attachment)next.serverAttachment=prev.serverAttachment;
            }
          }
          d.type=normalizeDocumentType(d.type);
          if(now.has(key(d))&&now.get(key(d))!==d.id)return;
          await saveDoc(d);
          now.set(key(d),d.id);imported.add(d.id);
          box.textContent=`กำลังนำเข้า ${++saved}/${added+replaced}`;
        }else if(list==='trash'){
          if(previousTrash.has(raw.key)||!String(raw.key).startsWith('trash:')||imported.has(raw.doc.id)||used.has(raw.doc.id))return;
          await done('readwrite',tx=>{tx.objectStore('settings').put({...raw,doc:toBlobs(deserializeDoc(raw.doc))});});
        }
      });
      docs=await allDocs();render();alert('นำเข้าข้อมูลสำเร็จ');
    }catch(e){
      const hint=e.name==='NotReadableError'?'\nคัดลอกไฟล์มาไว้ในเครื่อง (ไม่ใช่ N: หรือ OneDrive) แล้วเลือกใหม่':e.name==='QuotaExceededError'?'\nพื้นที่ของ Browser ไม่พอ':'';
      alert(`นำเข้าไม่สำเร็จ: ${e.message}${hint}\nไฟล์ ${file.name} (${(file.size/1048576).toFixed(1)} MB) บันทึกแล้ว ${saved} รายการ`);
      try{docs=await allDocs();render();}catch{}
    }finally{window.restoring=false;box.remove();busy=false;}
  };
})();
