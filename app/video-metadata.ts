// Read only bounded MP4/QuickTime metadata atoms, never decode video content.
// Date stays in the camera's recorded local calendar time; no guess from file modification time.
type Metadata={capturedAt:string;lat:number|null;lng:number|null};
function box(b:Uint8Array,p:number,end:number){
 if(p+8>end)return null;
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);let size=d.getUint32(p),header=8;
 if(size===1){if(p+16>end)return null;size=Number(d.getBigUint64(p+8));header=16}
 if(size===0)size=end-p;
 if(!Number.isSafeInteger(size)||size<header||p+size>end)return null;
 return {name:String.fromCharCode(...b.slice(p+4,p+8)),start:p+header,end:p+size};
}
function date(s:string){
 const m=/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}:\d{2}))?/.exec(s.trim());
 if(!m||!Number.isFinite(Date.parse(m[1]+"T00:00:00Z"))||new Date(m[1]+"T00:00:00Z").toISOString().slice(0,10)!==m[1]||m[2]&&!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(m[2]))return "";
 return m[1]+(m[2]?"T"+m[2]:"");
}
function apply(out:Metadata,key:string,value:string){
 if(key==="com.apple.quicktime.creationdate"||key==="©day"){const d=date(value);if(d)out.capturedAt=d}
 if(key==="com.apple.quicktime.location.ISO6709"||key==="©xyz"){
  const m=/^([+-]\d{1,2}(?:\.\d+)?)([+-]\d{1,3}(?:\.\d+)?)(?:[+-]\d+(?:\.\d+)?)?\/?$/.exec(value.trim());
  if(m&&Math.abs(Number(m[1]))<=90&&Math.abs(Number(m[2]))<=180){out.lat=Number(m[1]);out.lng=Number(m[2])}
 }
}
function parse(b:Uint8Array,out:Metadata){
 const str=(s:number,e:number)=>new TextDecoder().decode(b.slice(s,e)).replace(/\0+$/,"");
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 function children(start:number,end:number){const list=[];for(let p=start;p<end&&list.length<10000;){const x=box(b,p,end);if(!x)break;list.push(x);p=x.end}return list}
 function walk(start:number,end:number,depth:number){
  if(depth>5)return;
  for(const x of children(start,end)){
   if(x.name==="moov"||x.name==="udta")walk(x.start,x.end,depth+1);
   if(x.name==="©day"||x.name==="©xyz"){if(x.start+4<=x.end)apply(out,x.name,str(x.start+4,x.end))}
   if(x.name==="meta"){
    const atoms=children(x.start+4,x.end);
    const keys=atoms.find(a=>a.name==="keys"),items=atoms.find(a=>a.name==="ilst");
    if(!keys||!items||keys.start+8>keys.end)continue;
    const names:string[]=[];let p=keys.start+8;
    for(let i=0;i<Math.min(d.getUint32(keys.start+4),1000);i++){const k=box(b,p,keys.end);if(!k)break;names.push(str(k.start,k.end));p=k.end}
    for(const item of children(items.start,items.end)){
     const index=d.getUint32(item.start-4);const key=names[index-1];if(!key)continue;
     for(const a of children(item.start,item.end))if(a.name==="data"&&a.start+8<=a.end&&a.end-a.start<=4096)apply(out,key,str(a.start+8,a.end));
    }
   }
  }
 }
 walk(0,b.length,0);
}
export async function readVideoMetadata(file:Blob):Promise<Metadata>{
 const out:Metadata={capturedAt:"",lat:null,lng:null};
 try{
  for(let p=0,i=0;p+8<=file.size&&i<5000;i++){
   const h=new Uint8Array(await file.slice(p,p+16).arrayBuffer()),d=new DataView(h.buffer);let size=d.getUint32(0),header=8;
   if(size===1){if(h.length<16)break;size=Number(d.getBigUint64(8));header=16}
   if(size===0)size=file.size-p;
   if(!Number.isSafeInteger(size)||size<header||p+size>file.size)break;
   if(String.fromCharCode(...h.slice(4,8))==="moov"&&size<=16*1024*1024)parse(new Uint8Array(await file.slice(p,p+size).arrayBuffer()),out);
   p+=size;
  }
 }catch{/* No reliable metadata; user can fill the fields manually. */}
 return out;
}
