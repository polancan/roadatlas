let exifPending:Promise<any>|null=null;
function exifLib(){return exifPending||(exifPending=new Promise((res,rej)=>{const w=window as any;if(w.exifr)return res(w.exifr);const s=document.createElement("script");s.src="/vendor/exifr.js";s.onload=()=>res(w.exifr);s.onerror=()=>{exifPending=null;rej(new Error("EXIF parser unavailable"))};document.head.appendChild(s);}));}
const pad=(n:number)=>String(n).padStart(2,"0");
export function localDate(d:unknown){if(!(d instanceof Date)||!Number.isFinite(d.getTime()))return "";return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes())+":"+pad(d.getSeconds());}
export async function readPhotoMetadata(file:File){
 let lat:number|null=null,lng:number|null=null,capturedAt="";
 try{const exifr=await exifLib();const [gps,meta]=await Promise.all([exifr.gps(file).catch(()=>null),exifr.parse(file,["DateTimeOriginal","CreateDate"]).catch(()=>null)]);
 if(gps&&Number.isFinite(gps.latitude)&&Number.isFinite(gps.longitude)&&Math.abs(gps.latitude)<=90&&Math.abs(gps.longitude)<=180){lat=gps.latitude;lng=gps.longitude}
 capturedAt=localDate(meta?.DateTimeOriginal||meta?.CreateDate);
 }catch{}
 return {lat,lng,capturedAt};
}
export async function makeThumbnail(file:File):Promise<Blob|null>{
 try{const bitmap=await createImageBitmap(file);try{const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext("2d");if(!ctx)return null;ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);return await new Promise(res=>canvas.toBlob(res,"image/jpeg",.8))}finally{bitmap.close()}}catch{return null}
}
