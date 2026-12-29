// จัดหน้าจอให้ใช้ง่ายขึ้น (เปลี่ยนเฉพาะการแสดงผล ไม่แตะข้อมูล)
(()=>{
  const root=document.querySelector('#content');
  function tidy(){
    const bar=root.querySelector('#bulk-delete')?.closest('.toolbar');
    if(bar&&!bar.querySelector('.more')){
      const more=document.createElement('details');more.className='more';
      more.innerHTML='<summary class="btn">ส่งออก ▾</summary><div></div>';
      [...bar.querySelectorAll('button')].filter(b=>b.textContent.includes('CSV')).forEach(b=>more.lastChild.append(b));
      const add=bar.querySelector('[data-action="add"]');
      bar.append(more);if(add)bar.append(add);
    }
    root.querySelectorAll('table').forEach(t=>{
      const heads=[...t.querySelectorAll('thead th')].map(h=>h.textContent.trim());
      const type=heads.indexOf('Type'),title=heads.indexOf('Document Title');
      if(type<0)return;
      t.classList.add('doc-table');
      t.querySelectorAll('tbody tr').forEach(r=>{
        if(r.dataset.ux||r.cells.length<heads.length)return;
        r.dataset.ux=1;
        const c=r.cells[type],full=c.textContent.trim(),code=full.match(/\(([A-Z]+)\)$/);
        if(code){c.textContent=code[1];c.title=full;}
        r.cells[title]?.classList.add('doc-title');
      });
    });
  }
  new MutationObserver(tidy).observe(root,{childList:true,subtree:true});
  document.addEventListener('click',e=>document.querySelectorAll('.more[open]').forEach(m=>{if(!m.contains(e.target))m.open=false;}));
  tidy();
})();
