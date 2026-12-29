// จัด SDS-/MSDS- เป็นเอกสารย่อยใต้ SD-SF-11 (เปลี่ยนเฉพาะการแสดงผล ไม่แตะข้อมูล)
(()=>{
  const root=document.querySelector('#content');
  const bare=c=>String(c||'').trim().toUpperCase().replace(/^TOMS[-_ ]+/,'');
  const isParent=d=>/^SD[-_ ]?SF[-_ ]?0*11$/.test(bare(d.code));
  const isChild=d=>/^M?SDS(?![A-Z])/.test(bare(d.code));
  const CATS=['Color','Thinner','Other','Gas','Halliburton'], NONE='ยังไม่จัดหมวด';
  // เดาหมวดจากรหัส/ชื่อ ถ้าผู้ใช้เลือกเองแล้วใช้ค่าที่เลือก
  const catOf=d=>{
    if(CATS.includes(d.sdsCategory))return d.sdsCategory;
    const letter=bare(d.code).match(/[-_ ]([CTOGH])(?=[-_ ])/)?.[1]; // รหัสหมวด เช่น SDS-C-001
    if(letter)return {C:'Color',T:'Thinner',O:'Other',G:'Gas',H:'Halliburton'}[letter];
    const t=`${d.code} ${d.title}`.toLowerCase();
    if(/halliburton/.test(t))return 'Halliburton';
    if(/thinner|ทินเนอร์/.test(t))return 'Thinner';
    if(/(?<![a-z])(colou?r|paint)(?![a-z])/.test(t))return 'Color';
    if(/(?<![a-z])gas(?![a-z])|แก๊ส|ก๊าซ/.test(t))return 'Gas';
    return NONE;
  };
  // หน้าแก้ไขสร้างข้อมูลเอกสารใหม่ จึงต้องคงหมวดเดิมไว้
  const baseSave=saveDoc;
  saveDoc=doc=>{const old=docs.find(x=>x.id===doc.id);return baseSave(old?.sdsCategory&&!doc.sdsCategory?{...doc,sdsCategory:old.sdsCategory}:doc);};
  let open=false;
  const openCats=new Set();
  const watch=()=>obs.observe(root,{childList:true,subtree:true});
  const button=(cls,text,click)=>{
    const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;
    b.onclick=e=>{e.stopPropagation();click();group();};b.onkeydown=e=>e.stopPropagation();
    return b;
  };
  function picker(d){
    const s=document.createElement('select');s.className='sds-cat';s.setAttribute('aria-label','หมวด SDS');
    [NONE,...CATS].forEach(c=>s.add(new Option(c,c)));
    s.value=catOf(d);
    s.onclick=s.onkeydown=e=>e.stopPropagation();
    s.onchange=async()=>{
      const old=d.sdsCategory;d.sdsCategory=s.value===NONE?'':s.value;
      try{await baseSave(d);if(d.sdsCategory)openCats.add(d.sdsCategory);else openCats.add(NONE);}
      catch(e){d.sdsCategory=old;alert('บันทึกหมวดไม่สำเร็จ');}
      group();
    };
    return s;
  }
  function group(){
    obs.disconnect();
    const byId=new Map(docs.map(d=>[String(d.id),d]));
    root.querySelectorAll('tbody').forEach(body=>{
      body.querySelectorAll('.sds-head,.sds-toggle,.sds-cat').forEach(x=>x.remove());
      const rows=[...body.querySelectorAll('tr[data-view]')].map(r=>({r,d:byId.get(r.dataset.view)})).filter(x=>x.d);
      const kids=rows.filter(x=>isChild(x.d)).sort((a,b)=>bare(a.d.code).replace(/^MS/,'S').localeCompare(bare(b.d.code).replace(/^MS/,'S'),undefined,{numeric:true}));
      kids.forEach(k=>{k.r.classList.remove('sds-child','sds-hidden');k.r.querySelector('b').parentElement.append(picker(k.d));});
      const parents=rows.filter(x=>isParent(x.d));
      if(!parents.length)return; // ตัวหลักไม่อยู่ในรายการที่กรอง ให้แสดง SDS ตามปกติ
      const searching=!!root.querySelector('#q')?.value.trim();
      const show=open||searching;
      parents.forEach(p=>{
        const mine=kids.filter(k=>(parents.find(x=>x.d.language===k.d.language)||parents[0])===p);
        if(p!==parents[0]&&!mine.length)return;
        p.r.querySelector('b').parentElement.append(button('sds-toggle',`${show?'▾':'▸'} SDS ${mine.length} รายการ`,()=>{open=!open;}));
        let last=p.r;
        [...CATS,NONE].forEach((c,i)=>{
          const list=mine.filter(k=>catOf(k.d)===c);
          if((c===NONE||searching)&&!list.length)return;
          const catOpen=searching||openCats.has(c);
          const head=document.createElement('tr');head.className='sds-head'+(show?'':' sds-hidden');
          const cell=head.insertCell();cell.colSpan=p.r.cells.length;
          cell.append(button('sds-cat-toggle',`${catOpen?'▾':'▸'} ${c===NONE?'':i+1+'. '}${c} (${list.length})`,()=>{openCats.has(c)?openCats.delete(c):openCats.add(c);}));
          last.after(head);last=head;
          list.forEach(k=>{
            last.after(k.r);last=k.r;
            k.r.classList.add('sds-child');
            const checked=k.r.querySelector('input[type=checkbox]')?.checked; // ไม่ซ่อนรายการที่ถูกเลือกไว้
            k.r.classList.toggle('sds-hidden',!checked&&!(show&&catOpen));
          });
        });
      });
    });
    watch();
  }
  const obs=new MutationObserver(group);
  root.addEventListener('change',()=>setTimeout(group));
  watch();
})();
