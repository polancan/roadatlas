import {z} from "zod";
import {date,recordId} from "../planning/model";
export const DOCUMENT_CATEGORIES=["reservation","ferry","vignette","receipt","ticket","insurance","other"] as const;
export const DOC_LABEL:Record<typeof DOCUMENT_CATEGORIES[number],string>={reservation:"Ubytování",ferry:"Trajekt",vignette:"Dálniční známka",receipt:"Účtenka",ticket:"Vstupenka",insurance:"Pojištění / asistence",other:"Jiný dokument"};
export const MAX_DOCUMENT=10*1024*1024;
export const MAX_DOCUMENTS=150;
export const MAX_DOCUMENT_TOTAL=300*1024*1024;
export const documentMeta=z.object({tripId:z.union([z.literal(""),recordId]),title:z.string().trim().min(1).max(150),category:z.enum(DOCUMENT_CATEGORIES),validUntil:z.union([z.literal(""),date]),note:z.string().trim().max(800)}).strict();
export type DocumentMeta=z.infer<typeof documentMeta>;
export type TravelDocument=DocumentMeta&{id:string;fileName:string;mime:string;bytes:number;createdAt:number;trashedAt:number|null};
export const blankDocument=():DocumentMeta=>({tripId:"",title:"",category:"other",validUntil:"",note:""});
export function safeFileName(name:string){return name.replace(/[\u0000-\u001f\u007f/\\]/g,"_").slice(0,200)||"dokument"}
export function contentDisposition(name:string){return "attachment; filename*=UTF-8''"+encodeURIComponent(safeFileName(name)).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase())}
export function documentMime(bytes:Uint8Array,name:string):string|null{
 const a=(i:number,n:number)=>String.fromCharCode(...bytes.slice(i,i+n));
 if(a(0,5)==="%PDF-")return "application/pdf";
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "image/jpeg";
 if(bytes[0]===137&&a(1,3)==="PNG"&&bytes[4]===13&&bytes[5]===10)return "image/png";
 if(a(0,4)==="RIFF"&&a(8,4)==="WEBP")return "image/webp";
 if(/\.(txt|eml)$/i.test(name)&&!bytes.includes(0)){
  try{new TextDecoder("utf-8",{fatal:true}).decode(bytes);return name.toLowerCase().endsWith(".eml")?"message/rfc822":"text/plain"}catch{return null}
 }
 return null;
}
