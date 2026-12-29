import {VIDEO_MAX_BYTES,videoMimeFromName} from "./video-model";
import {PHOTO_MAX_BYTES} from "./photo-batch";

// A ZIP is only a local source of photographs. No archive or extracted paths
// are sent to the server. Read the directory once, then one bounded image at a time.
export const PHOTO_ARCHIVE_MAX_BYTES=2*1024*1024*1024;
const MAX_DIRECTORY=8*1024*1024,MAX_ENTRIES=5000;
const types:Record<string,string>={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",heic:"image/heic",heif:"image/heif",avif:"image/avif"};
export type PhotoSource={name:string;size:number;open:()=>Promise<File>};
export const fileSource=(file:File):PhotoSource=>({name:file.name,size:file.size,open:async()=>file});
const fail=(message="Neplatný nebo poškozený ZIP archiv."):never=>{throw Error(message)};
const dataView=(buf:ArrayBuffer)=>new DataView(buf);
async function read(blob:Blob,start:number,length:number){if(start<0||length<0||start+length>blob.size)fail();return dataView(await blob.slice(start,start+length).arrayBuffer())}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(parts:Uint8Array[]){let c=0xffffffff;for(const p of parts)for(const byte of p)c=crcTable[(c^byte)&255]^(c>>>8);return (c^0xffffffff)>>>0}

export async function archivePhotos(archive:Blob,options:{videos?:boolean}={}):Promise<{files:PhotoSource[];ignored:number}>{
 if(archive.size<22||archive.size>PHOTO_ARCHIVE_MAX_BYTES)fail("ZIP musí mít nejvýše 2 GB. Větší archiv rozdělte.");
 const tail=await read(archive,Math.max(0,archive.size-65557),Math.min(archive.size,65557));let e=-1;
 for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){e=i;break}
 if(e<0)fail();
 const entries=tail.getUint16(e+10,true),dirSize=tail.getUint32(e+12,true),offset=tail.getUint32(e+16,true),end=archive.size-tail.byteLength+e;
 if(tail.getUint16(e+4,true)!==0||tail.getUint16(e+6,true)!==0||tail.getUint16(e+8,true)!==entries||entries===0xffff||offset===0xffffffff||dirSize===0xffffffff)fail("Použijte běžný ZIP, nikoliv ZIP64 nebo rozdělený archiv.");
 if(entries>MAX_ENTRIES||dirSize>MAX_DIRECTORY||offset+dirSize>end)fail("ZIP má příliš mnoho položek nebo neplatnou strukturu.");
 const dir=await read(archive,offset,dirSize),files:PhotoSource[]=[];
 let pos=0,ignored=0;
 for(let i=0;i<entries;i++){
  if(pos+46>dirSize||dir.getUint32(pos,true)!==0x02014b50)fail();
  const flags=dir.getUint16(pos+8,true),method=dir.getUint16(pos+10,true),crc=dir.getUint32(pos+16,true),compressed=dir.getUint32(pos+20,true),size=dir.getUint32(pos+24,true),n=dir.getUint16(pos+28,true),extra=dir.getUint16(pos+30,true),comment=dir.getUint16(pos+32,true),local=dir.getUint32(pos+42,true),disk=dir.getUint16(pos+34,true);
  if(pos+46+n+extra+comment>dirSize||disk!==0)fail();
  const full=new TextDecoder().decode(new Uint8Array(dir.buffer,dir.byteOffset+pos+46,n)).replace(/\\/g,"/");pos+=46+n+extra+comment;
  const components=full.split("/"),name=components.at(-1)||"",type=types[name.split(".").at(-1)?.toLowerCase()||""]||(options.videos?videoMimeFromName(name):undefined);
  if(!name||!type||components.some(p=>p.startsWith("."))||components.includes("__MACOSX")){ignored++;continue}
  if(flags&1)fail("ZIP je šifrovaný. Použijte archiv bez hesla.");
  if([size,compressed,local].includes(0xffffffff)||local+30>offset)fail("Není podporována struktura ZIP64 nebo poškozená položka.");
  files.push({name:name.slice(0,255),size,open:async()=>{
   const video=type.startsWith("video/"),limit=video?(method===0?VIDEO_MAX_BYTES:64*1024*1024):PHOTO_MAX_BYTES;
   if(size<1||size>limit||compressed>limit+65536)fail(video?"Video v ZIP může mít 512 MB bez komprese, 64 MB s kompresí. Větší rozbalte v Souborech a nahrajte přímo.":"Fotografie musí mít nejvýše 20 MB.");
   if(method!==0&&method!==8)fail("Nepodporovaný způsob komprese ZIP.");
   const h=await read(archive,local,30);
   if(h.getUint32(0,true)!==0x04034b50||h.getUint16(8,true)!==method||h.getUint16(6,true)&1)fail();
   const start=local+30+h.getUint16(26,true)+h.getUint16(28,true);
   if(start+compressed>offset||method===0&&compressed!==size)fail();
   const blob=archive.slice(start,start+compressed);const chunks:Uint8Array<ArrayBuffer>[]=[];let total=0;
   if(method===0&&video){
    // Stored videos remain Blob slices; CRC is checked in bounded blocks.
    let c=0xffffffff;
    for(let i=0;i<blob.size;i+=1024*1024){const bytes=new Uint8Array(await blob.slice(i,i+1024*1024).arrayBuffer());for(const byte of bytes)c=crcTable[(c^byte)&255]^(c>>>8)}
    if(((c^0xffffffff)>>>0)!==crc)fail("Kontrola integrity videa v ZIP selhala.");
    return new File([blob],name.slice(0,255),{type});
   }else if(method===0){chunks.push(new Uint8Array(await blob.arrayBuffer()));total=compressed;}
   else {
    let stream:ReadableStream<Uint8Array>;try{stream=blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))}catch{fail("Tento prohlížeč neumí rozbalit komprimovaný ZIP. Použijte novější Safari nebo nekomprimovaný ZIP.");}
    const reader=stream!.getReader();try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>size||total>limit){await reader.cancel();fail("Položka ZIP překračuje deklarovanou velikost.")};chunks.push(new Uint8Array(value))}}finally{reader.releaseLock()}
   }
   if(total!==size||crc32(chunks)!==crc)fail("Kontrola integrity snímku v ZIP selhala.");
   return new File(chunks,name.slice(0,255),{type});
  }});
 }
 if(!files.length)fail("ZIP neobsahuje podporované fotografie ani vybraná videa.");
 return {files,ignored};
}
