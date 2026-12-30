/* TOMS ISO large-backup reader.
 * Reads bounded slices of a File, keeps one JSON value at a time, and validates
 * the complete envelope. Never materializes the entire backup as a string.
 */
(function(global){
"use strict";
const CHUNK_BYTES=1024*1024;
const MAX_VALUE_CHARS=128*1024*1024;
function readSlice(blob){
  if(typeof blob.arrayBuffer==="function")return blob.arrayBuffer().catch(err=>{
    if(typeof FileReader==="undefined")throw err;
    return new Promise((resolve,reject)=>{
      const r=new FileReader();
      r.onload=()=>resolve(r.result);
      r.onerror=()=>reject(r.error||err);
      r.onabort=()=>reject(new Error("ยกเลิกการอ่านไฟล์"));
      r.readAsArrayBuffer(blob);
    });
  });
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    r.onabort=()=>reject(new Error("ยกเลิกการอ่านไฟล์"));r.readAsArrayBuffer(blob);
  });
}
class Reader{
  constructor(file,options={}){
    if(!file||!Number.isSafeInteger(file.size)||file.size<=0)throw new Error("ไฟล์สำรองว่างเปล่าหรือไม่ถูกต้อง");
    this.file=file;this.chunkBytes=options.chunkBytes||CHUNK_BYTES;
    this.maxValueChars=options.maxValueChars||MAX_VALUE_CHARS;
    this.onProgress=options.onProgress||(()=>{});
    this.decoder=new TextDecoder("utf-8",{fatal:true});
    this.buffer="";this.pos=0;this.offset=0;this.finished=false;
  }
  async ensure(){
    while(this.pos>=this.buffer.length){
      if(this.finished)return false;
      try{
        if(this.offset<this.file.size){
          const end=Math.min(this.offset+this.chunkBytes,this.file.size);
          const data=await readSlice(this.file.slice(this.offset,end));
          if(data.byteLength!==end-this.offset)throw new Error("ไฟล์อ่านได้ไม่ครบส่วน");
          this.offset=end;
          this.buffer=this.decoder.decode(data,{stream:true});
          this.onProgress(this.offset,this.file.size);
        }else{
          this.buffer=this.decoder.decode();
          this.finished=true;
        }
        this.pos=0;
      }catch(e){
        const err=new Error("อ่าน Backup ไม่สำเร็จที่ประมาณ "+Math.floor(this.offset/1024/1024)+" MB: "+(e?.message||e)+". กรุณาตรวจสอบไฟล์ต้นฉบับและพื้นที่จัดเก็บ");
        err.cause=e;throw err;
      }
    }
    return true;
  }
  async ws(){
    while(await this.ensure()){
      const m=/[^ \t\r\n]/g;m.lastIndex=this.pos;
      const match=m.exec(this.buffer);
      if(match){this.pos=match.index;return;}
      this.pos=this.buffer.length;
    }
  }
  async peek(){await this.ws();return await this.ensure()?this.buffer[this.pos]:"";}
  async expect(c){
    if(await this.peek()!==c)throw new Error("โครงสร้าง JSON ไม่ถูกต้อง: ต้องการ "+c+" (ใกล้ตำแหน่ง "+Math.floor(this.offset/1024/1024)+" MB)");
    this.pos++;
  }
  async rawValue(){
    const first=await this.peek();
    if(!first||first===","||first==="]"||first==="}"||first===":")throw new Error("ไม่พบค่า JSON ที่ต้องการ");
    const isPrimitive=first!=="{"&&first!=="["&&first!=='"';
    const parts=[];let total=0,inside=false,escaped=false,complete=false;
    const stack=[];
    const append=(s,a,b)=>{
      if(b<=a)return;
      total+=b-a;
      if(total>this.maxValueChars)throw new Error("เอกสารหนึ่งรายการมีขนาด JSON เกิน "+Math.floor(this.maxValueChars/1024/1024)+" MB; กรุณาใช้ Backup แบบแยกไฟล์หรือย้ายจากทะเบียนต้นฉบับ");
      parts.push(s.slice(a,b));
    };
    while(await this.ensure()){
      const s=this.buffer,begin=this.pos;
      if(isPrimitive){
        const delimiter=/[,\]} \t\r\n]/g;delimiter.lastIndex=this.pos;
        const m=delimiter.exec(s);
        this.pos=m?m.index:s.length;
        append(s,begin,this.pos);
        if(m){complete=true;break;}
        continue;
      }
      while(this.pos<s.length){
        if(inside){
          if(escaped){this.pos++;escaped=false;continue;}
          const special=/["\\]/g;special.lastIndex=this.pos;
          const hit=special.exec(s);
          if(!hit){this.pos=s.length;break;}
          this.pos=hit.index+1;
          if(hit[0]==="\\"){escaped=true;continue;}
          inside=false;
          if(first==='"'&&stack.length===0){complete=true;break;}
        }else{
          const special=/["{}\[\]]/g;special.lastIndex=this.pos;
          const hit=special.exec(s);
          if(!hit){this.pos=s.length;break;}
          this.pos=hit.index+1;
          const c=hit[0];
          if(c==='"'){inside=true;continue;}
          if(c==="{"||c==="["){stack.push(c);continue;}
          const open=stack.pop();
          if((c==="}"&&open!=="{")||(c==="]"&&open!=="["))throw new Error("วงเล็บ JSON ไม่สมดุล");
          if(!stack.length){complete=true;break;}
        }
      }
      append(s,begin,this.pos);
      if(complete)break;
    }
    if(!complete&&!isPrimitive)throw new Error("ไฟล์ JSON จบก่อนเอกสารสมบูรณ์");
    if(!parts.length)throw new Error("ค่า JSON ว่างเปล่า");
    return parts.join("");
  }
  async value(){
    const text=await this.rawValue();
    try{return JSON.parse(text);}catch(err){throw new Error("ค่า JSON ไม่ถูกต้องใกล้ตำแหน่ง "+Math.floor(this.offset/1024/1024)+" MB: "+err.message);}
  }
}
// Visitor receives one decoded JSON record at a time. Awaiting it keeps memory bounded.
async function walk(file,visitor={},options={}){
  const r=new Reader(file,options),header=Object.create(null),seen=new Set();
  const counts={documents:0,trash:0};
  await r.expect("{");
  if(await r.peek()!=="}"){
    while(true){
      if(await r.peek()!=='"')throw new Error("ไม่พบชื่อฟิลด์ JSON");
      const key=await r.value();
      if(typeof key!=="string"||seen.has(key))throw new Error("ชื่อฟิลด์ซ้ำหรือไม่ถูกต้อง");
      seen.add(key);await r.expect(":");
      if(key==="documents"||key==="trash"){
        await r.expect("[");
        if(await r.peek()!=="]"){
          while(true){
            const item=await r.value();
            if(!item||typeof item!=="object"||Array.isArray(item))throw new Error("ข้อมูล "+key+" ไม่ใช่รายการเอกสาร");
            const index=counts[key]++;
            if(visitor[key])await visitor[key](item,index);
            if(await r.peek()==="]")break;
            await r.expect(",");
          }
        }
        await r.expect("]");
      }else{
        header[key]=await r.value();
      }
      if(await r.peek()==="}")break;
      await r.expect(",");
    }
  }
  await r.expect("}");
  if(await r.peek()!=="")throw new Error("มีข้อมูลต่อท้าย JSON ที่ไม่ถูกต้อง");
  if(!seen.has("documents"))throw new Error("ไฟล์สำรองไม่มีรายการ documents");
  return {header,counts};
}
// Base64 decoder avoids a full extra binary string for the entire attachment.
function decodeAttachment(value){
  if(typeof value!=="string")return value;
  if(!value.length)return new ArrayBuffer(0);
  if(value.length%4!==0)throw new Error("Base64 ของไฟล์แนบไม่สมบูรณ์");
  const padding=value.endsWith("==")?2:value.endsWith("=")?1:0;
  const out=new Uint8Array(value.length/4*3-padding);
  let at=0;
  const step=64*1024; // multiple of 4; each atob call is bounded.
  for(let i=0;i<value.length;i+=step){
    const part=value.slice(i,i+step);
    if(i+step<value.length&&part.includes("="))throw new Error("Base64 ของไฟล์แนบไม่ถูกต้อง");
    const bin=atob(part);
    for(let j=0;j<bin.length;j++)out[at++]=bin.charCodeAt(j);
  }
  if(at!==out.length)throw new Error("ขนาดไฟล์แนบไม่ตรงกับ Base64");
  return out.buffer;
}
const api={walk,decodeAttachment,CHUNK_BYTES,MAX_VALUE_CHARS};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else global.TomsBackupStream=api;
})(typeof globalThis!=="undefined"?globalThis:this);
