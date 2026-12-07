'use strict';
// Store PNGs without recompressing them. ZIP filenames are UTF-8.
window.WeeklyImageZip=class {
 constructor(){this.files=[];this.offset=0;this.encoder=new TextEncoder();}
 async add(name,blob){
  const filename=this.encoder.encode(name),bytes=new Uint8Array(await blob.arrayBuffer());
  if(filename.length>65535||bytes.length>0xffffffff||this.files.length>=65535||this.offset+bytes.length+filename.length+30>0xffffffff)throw new Error('zip_too_large');
  let crc=0xffffffff;for(const byte of bytes)crc=WeeklyImageZip.table[(crc^byte)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
  const head=new Uint8Array(30),v=new DataView(head.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);
  v.setUint32(14,crc,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,filename.length,true);
  this.files.push({filename,bytes,head,crc,offset:this.offset});this.offset+=head.length+filename.length+bytes.length;
 }
 finish(){
  const parts=[],central=[];let size=0;
  for(const f of this.files){
   parts.push(f.head,f.filename,f.bytes);
   const head=new Uint8Array(46),v=new DataView(head.buffer);
   v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(14,33,true);
   v.setUint32(16,f.crc,true);v.setUint32(20,f.bytes.length,true);v.setUint32(24,f.bytes.length,true);v.setUint16(28,f.filename.length,true);v.setUint32(42,f.offset,true);
   central.push(head,f.filename);size+=head.length+f.filename.length;
  }
  if(this.offset+size>0xffffffff)throw new Error('zip_too_large');
  const end=new Uint8Array(22),v=new DataView(end.buffer);
  v.setUint32(0,0x06054b50,true);v.setUint16(8,this.files.length,true);v.setUint16(10,this.files.length,true);v.setUint32(12,size,true);v.setUint32(16,this.offset,true);
  return new Blob([...parts,...central,end],{type:'application/zip'});
 }
 static table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
};
