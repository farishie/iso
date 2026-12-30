// ตัวโหลด pdf.js (โหลด worker เป็นสคริปต์ปกติ เพื่อให้ใช้ได้เมื่อเปิดจากไฟล์โดยตรง)
let pdfLoading;
function loadPdf(){
  const add=src=>new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();fail(Error('โหลด '+src+' ไม่ได้'));};document.head.append(s);});
  return pdfLoading||=add('pdf.worker.min.js?v=6.5.438').then(()=>add('pdf.min.js?v=6.5.438')).catch(e=>{pdfLoading=null;throw e;});
}
function isoPdfOptions(data){
  const path=s=>new URL(s,document.baseURI).href;
  return {data,isEvalSupported:false,enableXfa:false,useSystemFonts:true,
    ...(location.protocol==='file:'?{}:{iccUrl:path('iccs/'),standardFontDataUrl:path('standard_fonts/'),cMapUrl:path('cmaps/'),cMapPacked:true,wasmUrl:path('wasm/')})};
}
// ค้นหาในเนื้อหา PDF และเปรียบเทียบข้อความระหว่าง Rev. (ไฟล์สแกนที่ไม่มีข้อความจะอ่านไม่ได้)
(()=>{
  const cache=new Map();
  const squash=t=>t.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  // PDF ภาษาไทยบางไฟล์อ่านวรรณยุกต์ตกหล่น การค้นหาจึงไม่สนวรรณยุกต์และการันต์
  const loose=t=>squash(t).replace(/[\u0e47-\u0e4e\uf700-\uf71a]/g,'');
  async function pages(key,blob){
    const k=`${key}|${blob.size??blob.byteLength}`;
    if(cache.has(k))return cache.get(k);
    await loadPdf();
    const data=blob instanceof ArrayBuffer?blob.slice(0):await blob.arrayBuffer();
    const task=pdfjsLib.getDocument(isoPdfOptions(data)),out=[];
    try{
      const pdf=await task.promise;
      for(let i=1;i<=pdf.numPages;i++){
        const c=await(await pdf.getPage(i)).getTextContent();
        out.push(c.items.map(x=>x.str+(x.hasEOL?'\n':'')).join(''));
      }
    }finally{await task.destroy();}
    cache.set(k,out);return out;
  }
  function dialog(html){
    const box=document.createElement('dialog');box.className='approve pdf-tool';
    box.innerHTML=html+'<div class="toolbar"><button class="btn" data-x>ปิด</button></div>';
    box.onclose=()=>box.remove();box.querySelector('[data-x]').onclick=()=>box.close();
    document.body.append(box);box.showModal();return box;
  }
  function search(){
    const box=dialog('<h3>ค้นในเนื้อหา PDF</h3><form><input name="q" placeholder="คำที่ต้องการค้น" required><button class="btn primary">ค้นหา</button></form><div class="out" aria-live="polite"></div>');
    const out=box.querySelector('.out');let run=0;
    box.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const id=++run,q=loose(e.target.q.value);if(!q)return;
      const list=docs.filter(d=>TomsShareFiles.has(d)&&/\.pdf$/i.test(d.fileName||''));
      const hits=[],unread=[];
      out.innerHTML='<p></p><ul></ul>';
      const status=out.firstChild,ul=out.lastChild;
      for(const [i,d] of list.entries()){
        if(id!==run||!box.isConnected)return;
        status.textContent=`กำลังค้น ${i+1}/${list.length}`;
        try{
          const p=await pages(d.id+d.fileName+(d.updatedAt||''),await TomsShareFiles.resolve(d));
          if(!p.some(t=>t.trim())){unread.push(d.code);continue;}
          const found=p.flatMap((t,n)=>loose(t).includes(q)?[n+1]:[]);
          if(id===run&&found.length){hits.push(d);ul.insertAdjacentHTML('beforeend',`<li><button class="btn" data-view="${esc(d.id)}">${esc(d.code)}</button> ${esc(d.title)} (Rev. ${esc(d.revision||'00')}, ${esc(d.status)}) หน้า ${found.join(', ')}</li>`);}
        }catch{unread.push(d.code);}
      }
      if(id===run)status.textContent=`พบ ${hits.length} จาก ${list.length} ไฟล์`+(unread.length?` · อ่านข้อความไม่ได้ ${unread.length} ไฟล์: ${unread.join(', ')}`:'');
    };
    // ปิดหน้าค้นหาก่อน เพื่อให้หน้าต่างดูเอกสารไม่ถูกบัง
    out.addEventListener('click',e=>{if(e.target.closest('[data-view]'))setTimeout(()=>box.close());});
  }
  // เทียบทีละบรรทัดด้วย LCS
  function diff(a,b){
    const n=a.length,m=b.length,t=Array.from({length:n+1},()=>new Uint16Array(m+1));
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)t[i][j]=squash(a[i])===squash(b[j])?t[i+1][j+1]+1:Math.max(t[i+1][j],t[i][j+1]);
    const out=[];let i=0,j=0;
    while(i<n||j<m){
      if(i<n&&j<m&&squash(a[i])===squash(b[j])){i++;j++;}
      else if(j>=m||(i<n&&t[i+1][j]>=t[i][j+1]))out.push(['del',a[i++]]);
      else out.push(['ins',b[j++]]);
    }
    return out;
  }
  async function compare(d,h){
    const box=dialog(`<h3>${esc(d.code)}: Rev. ${esc(h.revision||'00')} → ${esc(d.revision||'00')}</h3><div class="out">กำลังอ่านไฟล์</div>`),out=box.querySelector('.out');
    try{
      const lines=async(k,f)=>(await pages(d.id+k,f)).join('\n').split('\n').map(x=>x.trim()).filter(Boolean);
      const a=await lines('old'+h.revision+h.fileName+h.archivedAt,await TomsShareFiles.resolve(h)),b=await lines(d.fileName+(d.updatedAt||''),await TomsShareFiles.resolve(d));
      if(!a.length||!b.length)throw Error('ไฟล์ไม่มีข้อความ (อาจเป็นภาพสแกน)');
      if(a.length>5000||b.length>5000)throw Error('ไฟล์ยาวเกินกว่าจะเทียบได้');
      const changes=diff(a,b);
      out.innerHTML=changes.length?'<p>ขีดฆ่า = ถูกตัดออก, พื้นเขียว = เพิ่มใหม่ (ข้อความที่อ่านจาก PDF ไทยอาจวรรณยุกต์ไม่ครบ ให้ตรวจกับไฟล์จริง)</p>'+changes.map(([tag,text])=>`<p><${tag}>${esc(text)}</${tag}></p>`).join(''):'<p>ไม่พบความต่างของข้อความ (ไม่ได้เทียบรูปภาพและรูปแบบ)</p>';
    }catch(e){out.textContent='เปรียบเทียบไม่ได้: '+e.message;}
  }
  let docId='';
  document.addEventListener('click',e=>{const b=e.target.closest('[data-history]');if(b)docId=b.dataset.history;},true);
  new MutationObserver(()=>{
    const bar=document.querySelector('#bulk-delete')?.closest('.toolbar');
    if(bar&&!bar.querySelector('.pdf-search')){
      const b=document.createElement('button');b.className='btn pdf-search';b.textContent='🔎 ค้นในไฟล์ PDF';b.onclick=search;bar.prepend(b);
    }
    const body=document.querySelector('[data-close-history]')?.closest('section')?.querySelector('.viewer-body');
    const d=docs.find(x=>x.id===docId);
    if(!body||!TomsShareFiles.has(d)||!/\.pdf$/i.test(d.fileName||'')||body.querySelector('.compare'))return;
    const old=(d.revisionHistory||[]).filter(h=>TomsShareFiles.has(h)&&/\.pdf$/i.test(h.fileName||''));
    if(!old.length)return;
    const bar2=document.createElement('div');bar2.className='compare';
    old.forEach(h=>{const b=document.createElement('button');b.className='btn';b.textContent=`เทียบ Rev. ${h.revision||'00'} กับปัจจุบัน`;b.onclick=()=>compare(d,h);bar2.append(b);});
    body.prepend(bar2);
  }).observe(document.body,{childList:true,subtree:true});
})();
