/* Restore attachment bytes without replacing the registry. The original backup
   remains untouched; files that cannot be matched are preserved and reported. */
(()=>{
  const S=TomsShareFiles;
  let report=[],busy=false,cancelled=false;
  const nav=document.createElement("button");
  nav.className="nav";nav.innerHTML='<span>📁</span> Shared Folder <small>ไฟล์แนบ Server N:</small>';
  nav.onclick=open;document.querySelector('[data-page="backup"]').before(nav);
  const refs=d=>[d,...(d.revisionHistory||[])].map(x=>x.serverAttachment).filter(S.valid);
  const sameDoc=(a,b)=>a&&a.id===b.id&&backupPlanKey(a)===backupPlanKey(b);
  function open(){
    if(document.querySelector("#share-dialog"))return;
    const box=document.createElement("dialog");box.id="share-dialog";box.className="approve";
    box.innerHTML='<h3>Shared Folder · Server N:</h3><p>ทะเบียนและพาธไฟล์ซิงก์กับ Supabase ส่วนไฟล์จริงอยู่ในโฟลเดอร์บริษัทเท่านั้น</p><div class="notice" data-status role="status">กำลังตรวจสอบทะเบียน…</div><div class="toolbar"><button class="btn primary" data-connect disabled>เชื่อมโฟลเดอร์ N:</button><button class="btn" data-disconnect>ยกเลิกการเชื่อม</button></div><hr><h4>กู้คืนไฟล์แนบจาก Backup เดิม</h4><p>เลือก Backup JSON ต้นฉบับ ระบบจะเก็บไฟล์ฉบับปัจจุบันและ Revision บน N: แล้วผูกเฉพาะรายการที่ตรงกับทะเบียนเดิม ไม่ลบข้อมูลหรือเขียนทับทะเบียน</p><input type="file" accept=".json,application/json" data-backup style="max-width:100%"><div class="toolbar"><button class="btn primary" data-restore-files disabled>ตรวจสอบ Backup</button><button class="btn primary" data-confirm-restore hidden>ยืนยันกู้ไฟล์ลง N:</button><button class="btn" data-cancel hidden>หยุดหลังไฟล์นี้</button><button class="btn" data-report hidden>ดาวน์โหลดรายงาน</button></div><progress data-progress max="100" value="0" style="width:100%" hidden></progress><p data-detail aria-live="polite" style="overflow-wrap:anywhere"></p><p class="muted">เลือกโฟลเดอร์ย่อย TOMS ISO Attachments บนไดรฟ์ N: (ไม่ใช่รากไดรฟ์) ผ่าน Edge บนเครื่องที่เข้าถึง Server ได้ ต้องเชื่อมใหม่เมื่อเปิดแท็บใหม่ ห้ามย้าย เปลี่ยนชื่อ หรือลบไฟล์ที่ระบบจัดเก็บ และควรสำรองโฟลเดอร์แยกจาก Backup JSON</p><button class="btn" data-close-share>ปิด</button>';
    Object.assign(box.style,{width:"min(660px, 94vw)",maxHeight:"90vh",overflowY:"auto",boxSizing:"border-box"});
    document.body.append(box);box.showModal();
    const q=s=>box.querySelector(s),status=q("[data-status]"),detail=q("[data-detail]"),progress=q("[data-progress]"),input=q("[data-backup]");
    let ids=[],confirmRestore=null;
    function paint(){
      status.textContent=S.connected()?"เชื่อมโฟลเดอร์แล้ว • พร้อมอ่านและบันทึกไฟล์":"ยังไม่เชื่อมโฟลเดอร์ N:";
      q("[data-restore-files]").disabled=busy||!S.connected()||!input.files.length;
      q("[data-disconnect]").disabled=busy||!S.connected();
      q("[data-connect]").disabled=busy;
      q("[data-close-share]").disabled=busy;input.disabled=busy;
      q("[data-cancel]").hidden=!busy;q("[data-confirm-restore]").hidden=!confirmRestore;q("[data-report]").hidden=!report.length||busy;
    }
    readTrash().then(t=>{ids=[...new Set([...docs,...t.map(x=>x.doc)].flatMap(refs).map(r=>r.folderId))];paint();}).catch(e=>status.textContent="เปิดทะเบียนไม่ได้: "+e.message);
    q("[data-connect]").onclick=async()=>{
      try{await S.connect(ids);detail.textContent="";}catch(e){detail.textContent="เชื่อมไม่สำเร็จ: "+e.message;}paint();
    };
    q("[data-disconnect]").onclick=()=>{S.disconnect();paint();};
    q("[data-close-share]").onclick=()=>{if(!busy)box.close();};
    box.oncancel=e=>{if(busy)e.preventDefault();};box.onclose=()=>box.remove();
    input.onchange=paint;
    q("[data-confirm-restore]").onclick=()=>{if(confirmRestore)confirmRestore(true);};
    q("[data-cancel]").onclick=()=>{
      if(confirmRestore){confirmRestore(false);return;}
      cancelled=true;detail.textContent="จะหยุดหลังบันทึกไฟล์ที่กำลังดำเนินการ";
    };
    q("[data-report]").onclick=()=>download(new Blob([JSON.stringify({version:1,files:report},null,2)],{type:"application/json"}),"TOMS-ISO-Shared-Folder-Report-"+new Date().toISOString().slice(0,10)+".json");
    q("[data-restore-files]").onclick=async()=>{
      if(busy||window.restoring||backupImportBusy)return alert("กำลังนำเข้าข้อมูลอื่นอยู่ กรุณารอให้เสร็จ");
      const file=input.files[0];if(!file)return;
      busy=true;window.restoring=true;cancelled=false;report=[];progress.hidden=false;progress.value=0;paint();
      let total=0,bytes=0,phase="ตรวจสอบ Backup",linked=0,unlinked=0,registryChanged=false;
      const stop=()=>{if(cancelled)throw Error("หยุดตามคำขอ");};
      const update=(read,size)=>{stop();progress.value=Math.floor(100*read/size);status.textContent=phase+" "+progress.value+"%";};
      const scan=raw=>{
        stop();backupRecord(raw);
        for(const x of [raw,...(raw.revisionHistory||[])]){
          const n=TomsBackupStream.attachmentSize(x.attachment);
          if(n!==null){total++;bytes+=n;}
        }
      };
      try{
        await TomsBackupStream.walk(file,{documents:scan,trash:t=>scan(t.doc)},{attachmentMode:"summary",onProgress:update});
        if(!total)throw Error("Backup นี้ไม่มีไฟล์แนบจริง กรุณาเลือกไฟล์สำรองต้นฉบับ");
        // Native confirm() may be suppressed after a long asynchronous scan.
        // Await an explicit click in the existing dialog; do not rescan or write
        // anything before the user confirms the exact file and folder.
        const approved=await new Promise(resolve=>{
          confirmRestore=answer=>{
            confirmRestore=null;
            q("[data-confirm-restore]").hidden=true;
            q("[data-cancel]").textContent="หยุดหลังไฟล์นี้";
            resolve(answer);
          };
          q("[data-confirm-restore]").hidden=false;
          q("[data-cancel]").textContent="ยกเลิก";
          status.textContent="ตรวจสอบ Backup สำเร็จ • รอการยืนยัน";
          detail.textContent="พบไฟล์แนบ "+total+" ไฟล์ รวม "+backupSize(bytes)+" · กดยืนยันกู้ไฟล์ลง N: เพื่อเริ่มบันทึก (ยังไม่ได้บันทึกไฟล์)";
          q("[data-confirm-restore]").focus();
        });
        if(!approved){
          status.textContent="ยกเลิกก่อนกู้ไฟล์";
          detail.textContent="ยังไม่ได้บันทึกไฟล์หรือแก้ไขทะเบียน";
          return;
        }
        stop();
        phase="กู้ไฟล์แนบ";progress.value=0;
        status.textContent=phase+" 0%";
        detail.textContent="กำลังเตรียมทะเบียนสำหรับกู้ไฟล์…";
        const baseline=await allDocs(),trash=await readTrash();
        const byId=new Map(baseline.map(d=>[d.id,d])),byTrash=new Map(trash.map(t=>[t.key,t.doc]));
        async function restore(raw,section,key){
          stop();
          let local=section==="documents"?byId.get(raw.id):byTrash.get(key);
          if(!sameDoc(local,raw))local=null;
          for(const [i,part] of [raw,...(raw.revisionHistory||[])].entries()){
            stop();
            const blob=S.asBlob(part.attachment);if(!blob)continue;
            detail.textContent="ไฟล์ "+(report.length+1)+"/"+total+" · "+raw.code+" · "+part.fileName+" ("+backupSize(blob.size)+")";
            const row={section,id:raw.id,code:raw.code,revision:part.revision,fileName:part.fileName};
            try{
              const ref=await S.put(blob,part.fileName);row.reference=ref;
              const hit=S.target(local,raw,part,i===0);
              if(!hit){row.status="ไม่พบรายการ/Revision ที่ตรงกัน";unlinked++;report.push(row);continue;}
              const current=hit.value;
              if(current.serverAttachment&&(!S.valid(current.serverAttachment)||current.serverAttachment.hash!==ref.hash||current.serverAttachment.folderId!==ref.folderId)){
                row.status="มีพาธเดิมต่างจาก Backup";unlinked++;report.push(row);continue;
              }
              if(current.attachment&&await S.hash(S.asBlob(current.attachment))!==ref.hash){
                row.status="ไฟล์ในเครื่องต่างจาก Backup";unlinked++;report.push(row);continue;
              }
              // Transaction checks the latest live record before committing only one reference.
              local=await link(section,key,raw,local,hit,ref);registryChanged=true;
              if(section==="documents")byId.set(raw.id,local);else byTrash.set(key,local);
              row.status="เชื่อมกับทะเบียนแล้ว";linked++;report.push(row);
            }catch(e){row.status="หยุด: "+e.message;report.push(row);throw e;}
          }
        }
        await TomsBackupStream.walk(file,{documents:raw=>restore(raw,"documents",raw.id),trash:t=>restore(t.doc,"trash",t.key)},{attachmentMode:"blob",onProgress:update});
        status.textContent="กู้ไฟล์เสร็จแล้ว";detail.textContent="เชื่อมทะเบียน "+linked+" ไฟล์ · เก็บแล้วแต่ไม่ได้เชื่อม "+unlinked+" ไฟล์";
        detail.textContent+=" · กรุณาดาวน์โหลดรายงานและตรวจสอบ Cloud Sync";
      }catch(e){status.textContent="หยุดการกู้ไฟล์";detail.textContent=e.message+" · เชื่อมแล้ว "+linked+" ไฟล์ · ไม่ได้เชื่อม "+unlinked+" ไฟล์ สามารถเริ่มใหม่ด้วย Backup เดิมและโฟลเดอร์เดิมได้";}
      finally{
        window.restoring=false;busy=false;confirmRestore=null;
        if(registryChanged){
          try{docs=await allDocs();render();}catch(e){detail.textContent+=" · เปิดทะเบียนใหม่ไม่ได้: "+e.message;}
          window.dispatchEvent(new Event("iso-data-changed"));
        }
        const message=status.textContent;paint();status.textContent=message;
      }
    };
  }
  function link(section,key,source,previous,hit,ref){
    return new Promise((resolve,reject)=>{
      const name=section==="documents"?"documents":"settings",tx=db.transaction(name,"readwrite"),st=tx.objectStore(name),r=st.get(key);
      let saved,reason;
      tx.oncomplete=()=>resolve(saved);
      tx.onabort=tx.onerror=()=>reject(reason||tx.error||Error("บันทึกทะเบียนไม่สำเร็จ"));
      r.onsuccess=()=>{
        try{
          const wrapper=r.result,live=section==="documents"?wrapper:wrapper?.doc;
          if(!sameDoc(live,source)||live.updatedAt!==previous.updatedAt)throw Error("ทะเบียนถูกแก้ไขระหว่างกู้ไฟล์");
          const p=hit.index<0?live:live.revisionHistory?.[hit.index];
          if(!p||p.fileName!==hit.value.fileName||p.revision!==hit.value.revision||
             p.archivedAt!==hit.value.archivedAt||JSON.stringify(p.serverAttachment)!==JSON.stringify(hit.value.serverAttachment)||
             S.size(p)!==S.size(hit.value))throw Error("Revision ถูกแก้ไขระหว่างกู้ไฟล์");
          const next={...p,serverAttachment:ref}; // preserve any pre-existing local binary, never delete it
          saved=hit.index<0?next:{...live,revisionHistory:live.revisionHistory.map((h,i)=>i===hit.index?next:h)};
          st.put(section==="documents"?saved:{...wrapper,doc:saved});
        }catch(e){reason=e;tx.abort();}
      };
    });
  }
  // Keep the existing synchronous viewer/wrappers; load only the opened file.
  window.openSharedPreview=function(d,modal){
    const target=modal.querySelector(".file-preview");if(!target)return;
    target.innerHTML='<div class="file-unpreviewable"><b>ไฟล์แนบบน Shared Folder N:</b><p>เชื่อมโฟลเดอร์ก่อนเปิดไฟล์</p><button class="btn primary" data-open-shared>เปิดไฟล์จาก Server</button><p data-shared-error role="status"></p></div>';
    const b=target.querySelector("[data-open-shared]"),error=target.querySelector("[data-shared-error]");
    b.onclick=async()=>{
      b.disabled=true;error.textContent="กำลังตรวจสอบไฟล์บน Server…";
      try{
        const file=await S.resolve(d);if(!modal.isConnected)return;
        const mime=guessMime(d.fileName),blob=new Blob([file],{type:mime}),url=URL.createObjectURL(blob);
        target.innerHTML=(mime==="application/pdf"?'<iframe class="file-preview-frame" title="PDF" src="'+url+'#toolbar=1"></iframe>':mime.startsWith("image/")?'<img class="file-preview-image" alt="ไฟล์แนบ" src="'+url+'">':'<p>ไฟล์นี้เปิดผ่านโปรแกรมที่รองรับ</p>')+'<a class="btn primary" href="'+url+'" download="'+esc(d.fileName||"document")+'">ดาวน์โหลดไฟล์</a>';
        const observer=new MutationObserver(()=>{if(!modal.isConnected){URL.revokeObjectURL(url);observer.disconnect();}});
        observer.observe(document.body,{childList:true,subtree:true});
      }catch(e){error.textContent=e.message;b.disabled=false;}
    };
  };
  const base=renderBackup;
  renderBackup=function(){
    const result=base();
    const btn=document.createElement("button");btn.className="btn primary";btn.textContent="📁 กู้ไฟล์แนบไป Shared Folder N:";btn.onclick=open;
    const panel=document.createElement("div");panel.className="notice";panel.textContent="ไฟล์บน N: ไม่รวมใน JSON Backup หรือ Supabase Storage · สำรองโฟลเดอร์บริษัทแยกต่างหาก ";
    panel.append(btn);document.querySelector("#content").prepend(panel);
    return result;
  };
})();
