// UI-only helpers. No network or registry access.
((root)=>{
'use strict';
const norm=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s_./–—-]+/gu,'');
const words=text=>String(text??'').split(/\s+/u).map(norm).filter(Boolean);
const typeLabel=t=>/(?:^SP$|\(SP\)$)/i.test(String(t||'').trim())?'Support Doc (SP)':t||'ไม่ระบุ';
const index=d=>[d.code,d.title,typeLabel(d.type),d.language||'ไม่ระบุ',...(d.departments||[]),'Rev.'+(d.revision||'00'),d.effectiveDate].map(norm).join(' ');
const match=(text,terms)=>terms.every(w=>text.includes(w));
const compare=new Intl.Collator('th',{numeric:true,sensitivity:'base'}).compare;
function dateText(day){
  if(!/^\d{4}-\d\d-\d\d$/.test(day||''))return '';
  const date=new Date(day+'T00:00:00Z');
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==day)return '';
  return date.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
}
function choices(select,first,items){
  const old=select.value,values=[...new Set(items.filter(Boolean))].sort(compare);
  select.replaceChildren(new Option(first,''),...values.map(t=>new Option(t,t)));
  if(values.includes(old))select.value=old;
}
function shelf(account,storage){
  // Keep only opaque publication ids and page numbers. A republished revision
  // has a different batch id and therefore never inherits a previous page.
  const key='toms.iso.shelf.v1.'+account,valid=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/i.test(v);
  let state={},persistent=true;
  try{state=JSON.parse(storage.getItem(key))||{};}catch{persistent=false;}
  let stars=new Set(Array.isArray(state.stars)?state.stars.filter(valid):[]);
  let recent=new Map();
  if(Array.isArray(state.pages))for(const pair of state.pages.slice(0,50)){
    if(Array.isArray(pair)&&valid(pair[0])&&Number.isInteger(pair[1])&&pair[1]>0)recent.set(pair[0],pair[1]);
  }
  function save(){
    try{
      if(!stars.size&&!recent.size)storage.removeItem(key);
      else storage.setItem(key,JSON.stringify({stars:[...stars],pages:[...recent]}));
      persistent=true;
    }catch{persistent=false;}
  }
  return {
    has:id=>stars.has(id),page:id=>recent.get(id)||0,
    order:()=>[...recent.keys()],get saved(){return persistent;},
    toggle(id){if(!valid(id))return;if(stars.has(id))stars.delete(id);else stars.add(id);save();},
    visit(id,n){
      if(!valid(id)||!Number.isInteger(n)||n<1)return;
      recent.delete(id);recent=new Map([[id,n],...[...recent].slice(0,49)]);save();
    },
    clearHistory(){recent.clear();save();},
    clearStars(){stars.clear();save();},
    // Reconcile only after a complete, authenticated catalog refresh.
    reconcile(allowed){
      const size=recent.size+stars.size;
      for(const id of stars)if(!allowed.has(id))stars.delete(id);
      for(const id of recent.keys())if(!allowed.has(id))recent.delete(id);
      if(size!==recent.size+stars.size)save();
    }
  };
}
function localState({invalid,attached,key,keys,supported,failed}){
  if(invalid||failed)return 'error';
  if(!attached)return 'missing';
  if(!key||!keys)return 'unchecked';
  if(keys.has(key))return 'ready';
  return supported?'pending':'companion';
}
function publication(d,k,row,known){
  if(!known)return 'unknown';
  if(!row)return d?.status==='Active'?'unpublished':'inactive';
  if(!d||d.status!=='Active'||!row.info||row.info.status!=='Active')return 'stale';
  const f=row.info;
  if(row.source_stamp!==(d.updatedAt||'')||String(d.revision||'00')!==String(f.revision||'00')||
     d.code!==f.code||d.title!==f.title||(d.effectiveDate||'')!==(f.effectiveDate||'')||
     (d.language||'')!==(f.language||'')||typeLabel(d.type)!==typeLabel(f.type)||
     (Array.isArray(d.departments)&&JSON.stringify(d.departments)!==JSON.stringify(f.departments)))return 'stale';
  if(!Array.isArray(d.departments)&&JSON.stringify((d.department||'SF').split(';'))!==JSON.stringify(f.departments))return 'stale';
  if(!k)return 'unverified';
  return row.source_hash===k.split('/').pop()?'published':'stale';
}
const api={norm,words,typeLabel,index,match,compare,dateText,choices,shelf,localState,publication};
if(typeof module==='object'&&module.exports)module.exports=api;else root.IsoCatalog=api;
})(globalThis);
