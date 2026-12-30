/* TOMS ISO large-backup reader.
 * Reads bounded slices of a File, streams attachments separately, and validates
 * the complete envelope. Never materializes the entire backup as a string.
 */
(function(global){
"use strict";
const CHUNK_BYTES=1024*1024;
// Limit only ordinary metadata values; attachments use separate streaming paths.
const MAX_VALUE_CHARS=128*1024*1024;
const BINARY_CHUNK=1024*1024;
class AttachmentSummary{
  constructor(size){this.size=size;Object.freeze(this);}
}
function attachmentSize(value){
  if(value instanceof AttachmentSummary||value instanceof Blob)return value.size;
  return null;
}
class BinarySink{
  constructor(mode){this.mode=mode;this.size=0;this.parts=[];this.buffer=null;this.used=0;}
  putByte(n){
    this.size++;
    if(this.mode!=="blob")return;
    if(!this.buffer)this.buffer=new Uint8Array(BINARY_CHUNK);
    this.buffer[this.used++]=n;
    if(this.used===this.buffer.length){this.parts.push(new Blob([this.buffer]));this.buffer=null;this.used=0;}
  }
  putBase64(s){
    // Called with validated complete quartets, at most one text slice at a time.
    const n=s.length/4*3-(s.endsWith("==")?2:s.endsWith("=")?1:0);
    this.size+=n;
    if(this.mode!=="blob")return;
    const binary=atob(s),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    this.parts.push(new Blob([bytes]));
  }
  finish(){
    if(this.mode!=="blob")return new AttachmentSummary(this.size);
    if(this.used)this.parts.push(new Blob([this.buffer.subarray(0,this.used)]));
    const blob=new Blob(this.parts);
    if(blob.size!==this.size)throw Error("จำนวนไบต์ของไฟล์แนบไม่ตรงกับข้อมูล");
    return blob;
  }
}
class Base64Sink{
  constructor(mode){this.binary=new BinarySink(mode);this.tail="";this.finished=false;}
  feed(text){
    if(!text)return;
    if(this.finished||/[^A-Za-z0-9+/=]/.test(text))throw Error("ไฟล์แนบ Base64 ไม่สมบูรณ์");
    const joined=this.tail+text;
    const n=joined.length-joined.length%4;
    const complete=joined.slice(0,n);
    this.tail=joined.slice(n);
    const eq=complete.indexOf("=");
    if(eq!==-1){
      // Padding may appear only in the last quartet, as one or two trailing '='.
      if(this.tail||eq<complete.length-2||!/^[A-Za-z0-9+/]{2,3}={1,2}$/.test(complete.slice(-4)))
        throw Error("ตำแหน่ง padding ของไฟล์แนบ Base64 ไม่ถูกต้อง");
      atob(complete.slice(-4)); // Validate final quartet even in scan mode.
      this.finished=true;
    }
    if(complete)this.binary.putBase64(complete);
  }
  finish(){
    if(this.tail)throw Error("ไฟล์แนบ Base64 จบก่อนครบ 4 ตัวอักษร");
    return this.binary.finish();
  }
}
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
      if(total>this.maxValueChars)throw new Error("ค่าข้อความหรือ metadata เกิน "+Math.floor(this.maxValueChars/1024/1024)+" MB (ไม่ใช่ขนาดไฟล์แนบ)");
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

  async char(){
    if(!await this.ensure())throw Error("ไฟล์ JSON จบก่อนข้อมูลสมบูรณ์");
    return this.buffer[this.pos++];
  }
  async escapedChar(){
    const ch=await this.char();
    if(ch==="u"){
      let hex="";
      for(let i=0;i<4;i++)hex+=await this.char();
      if(!/^[0-9a-fA-F]{4}$/.test(hex))throw Error("รหัส Unicode escape ไม่ถูกต้อง");
      return String.fromCharCode(parseInt(hex,16));
    }
    const escapes={'"':'"','\\':'\\','/':'/','b':'\b','f':'\f','n':'\n','r':'\r','t':'\t'};
    if(!Object.prototype.hasOwnProperty.call(escapes,ch))throw Error("JSON escape ไม่ถูกต้อง");
    return escapes[ch];
  }
  async base64Attachment(mode){
    await this.expect('"');
    const sink=new Base64Sink(mode);
    while(await this.ensure()){
      const s=this.buffer,start=this.pos;
      const re=/["\\\x00-\x1f]/g;re.lastIndex=start;
      const m=re.exec(s);
      const end=m?m.index:s.length;
      // Process plain Base64 without materializing a complete JSON string.
      sink.feed(s.slice(start,end));
      this.pos=m?end+1:end;
      if(!m)continue;
      if(m[0]==='"')return sink.finish();
      if(m[0]==='\\'){sink.feed(await this.escapedChar());continue;}
      throw Error("อักขระควบคุมในไฟล์แนบ JSON ไม่ถูกต้อง");
    }
    throw Error("ไฟล์ JSON จบก่อนเครื่องหมายปิดไฟล์แนบ");
  }
  async byteArrayAttachment(mode){
    await this.expect("[");
    const sink=new BinarySink(mode);
    let state="start",number=0,digits=0,zero=false;
    const flush=()=>{sink.putByte(number);number=0;digits=0;zero=false;state="after";};
    // Legacy backup exports contain JSON byte arrays like [0,255,12].
    // Parse directly from bounded slices, including numbers split across slices.
    while(await this.ensure()){
      const s=this.buffer;
      while(this.pos<s.length){
        const ch=s.charCodeAt(this.pos++);
        if(ch>=48&&ch<=57){
          if(state==="after")throw Error("ไฟล์แนบแบบ byte array ไม่มีเครื่องหมายคั่น");
          if(state!=="number"){state="number";number=0;digits=0;zero=ch===48;}
          if((zero&&digits>0)||digits>=3)throw Error("ตัวเลขใน byte array ไม่ถูกต้อง");
          digits++;number=number*10+ch-48;
          if(number>255)throw Error("ค่า byte นอกช่วง 0–255");
          continue;
        }
        if(ch===32||ch===9||ch===10||ch===13){if(state==="number")flush();continue;}
        if(ch===44){
          if(state==="number")flush();
          if(state!=="after")throw Error("เครื่องหมายคั่น byte array ไม่ถูกต้อง");
          state="need";continue;
        }
        if(ch===93){
          if(state==="number")flush();
          if(state!=="start"&&state!=="after")throw Error("byte array จบหลังเครื่องหมายคั่น");
          return sink.finish();
        }
        throw Error("ไฟล์แนบแบบเดิมต้องเป็นจำนวนเต็ม 0–255");
      }
    }
    throw Error("ไฟล์ JSON จบก่อน byte array สมบูรณ์");
  }
  async attachment(mode){
    const c=await this.peek();
    if(c==='"')return this.base64Attachment(mode);
    if(c==="[")return this.byteArrayAttachment(mode);
    const v=await this.value();
    if(v!==null)throw Error("ชนิดไฟล์แนบไม่รองรับ");
    return null;
  }
  async revisionArray(mode){
    if(await this.peek()!=="[")return this.value();
    const entries=[];
    await this.expect("[");
    if(await this.peek()!=="]"){
      while(true){
        entries.push(await this.record("revision",mode));
        if(await this.peek()==="]")break;
        await this.expect(",");
      }
    }
    await this.expect("]");
    return entries;
  }
  async record(role,mode){
    if(mode==="raw")return this.value();
    if(await this.peek()!=="{")return this.value();
    const record={},seen=new Set();
    await this.expect("{");
    if(await this.peek()!=="}"){
      while(true){
        if(await this.peek()!=='"')throw Error("ชื่อฟิลด์เอกสารไม่ถูกต้อง");
        const key=await this.value();
        if(typeof key!=="string"||seen.has(key))throw Error("ฟิลด์เอกสารซ้ำหรือไม่ถูกต้อง");
        seen.add(key);
        await this.expect(":");
        let val;
        if((role==="document"||role==="revision")&&key==="attachment")
          val=await this.attachment(mode);
        else if(role==="document"&&key==="revisionHistory")
          val=await this.revisionArray(mode);
        else if(role==="trash"&&key==="doc")
          val=await this.record("document",mode);
        else val=await this.value();
        // Like JSON.parse, __proto__ is treated as a normal own property.
        Object.defineProperty(record,key,{value:val,writable:true,enumerable:true,configurable:true});
        if(await this.peek()==="}")break;
        await this.expect(",");
      }
    }
    await this.expect("}");
    return record;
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
            const index=counts[key];
            const mode=typeof options.attachmentMode==="function"?options.attachmentMode(key,index):(options.attachmentMode||"raw");
            if(!["raw","summary","blob"].includes(mode))throw Error("รูปแบบอ่านไฟล์แนบไม่ถูกต้อง");
            const item=await r.record(key==="documents"?"document":"trash",mode);
            if(!item||typeof item!=="object"||Array.isArray(item))throw new Error("ข้อมูล "+key+" ไม่ใช่รายการเอกสาร");
            counts[key]++;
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
const api={walk,decodeAttachment,attachmentSize,attachmentStreaming:true,CHUNK_BYTES,MAX_VALUE_CHARS};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else global.TomsBackupStream=api;
})(typeof globalThis!=="undefined"?globalThis:this);
