// ช่องจัดการเหลือ ดู / แก้ไข / ⋯ ปุ่มที่เหลือเปิดจากเมนู
(()=>{
  const content=document.querySelector('#content');
  function menu(cell){
    const box=document.createElement('dialog');box.className='approve row-menu';
    const title=document.createElement('h3');
    title.textContent=cell.closest('tr').querySelector('b,strong')?.textContent||'จัดการเอกสาร';
    box.append(title);
    cell.querySelectorAll(':scope>button:not(.keep):not(.row-more)').forEach(original=>{
      const b=document.createElement('button');b.className='btn';b.textContent=original.textContent;
      b.onclick=e=>{e.stopPropagation();box.close();original.click();};
      box.append(b);
    });
    const close=document.createElement('button');close.className='btn primary';close.textContent='ปิด';close.onclick=()=>box.close();
    box.append(close);box.onclose=()=>box.remove();
    document.body.append(box);box.showModal();
  }
  function tidy(){
    content.querySelectorAll('tr [data-edit]').forEach(edit=>{
      const cell=edit.parentElement;
      if(cell.querySelector('.row-more'))return;
      const buttons=[...cell.querySelectorAll(':scope>button')];
      buttons.forEach(b=>{if(b===edit||b.textContent.trim()==='ดู')b.classList.add('keep');});
      if(buttons.every(b=>b.classList.contains('keep')))return;
      const more=document.createElement('button');
      more.className='btn row-more';more.textContent='⋯';more.title='คำสั่งเพิ่มเติม';more.setAttribute('aria-label','คำสั่งเพิ่มเติม');
      more.onclick=e=>{e.stopPropagation();menu(cell);};
      cell.classList.add('has-more');cell.append(more);
    });
  }
  new MutationObserver(tidy).observe(content,{childList:true,subtree:true});
  tidy();
})();
