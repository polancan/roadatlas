import {travelPhotos} from "@/db/schema";
export const maxBytes=20*1024*1024;
export const noStore={"Cache-Control":"private, no-store"};
export const idOK=(id:string)=>/^[a-zA-Z0-9_-]{1,100}$/.test(id);
export function out(row:typeof travelPhotos.$inferSelect){
 const {scope,...safe}=row;return {...safe,lat:row.lat!==null?Number(row.lat):null,lng:row.lng!==null?Number(row.lng):null};
}
export function normalizeCoords(lat:unknown,lng:unknown):{lat:string|null;lng:string|null}{
 if(lat===null||lng===null||lat===undefined||lng===undefined||lat===""||lng==="")return {lat:null,lng:null};
 const a=Number(lat),b=Number(lng);
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180)throw Error("Neplatné GPS souřadnice.");
 return {lat:String(a),lng:String(b)};
}
export function imageType(bytes:Uint8Array){
 const ascii=(start:number,n:number)=>String.fromCharCode(...bytes.slice(start,start+n));
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "image/jpeg";
 if(bytes[0]===137&&ascii(1,3)==="PNG"&&bytes[4]===13&&bytes[5]===10)return "image/png";
 if(ascii(0,4)==="RIFF"&&ascii(8,4)==="WEBP")return "image/webp";
 if(ascii(4,4)==="ftyp"&&/heic|heix|hevc|heim|heis|mif1|msf1|avif/.test(ascii(8,32)))return ascii(8,32).includes("avif")?"image/avif":"image/heic";
 return null;
}
export function validDate(v:unknown){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(v)?v:"";}
export function sameOrigin(req:Request){const origin=req.headers.get("origin");return !origin||origin===new URL(req.url).origin}
