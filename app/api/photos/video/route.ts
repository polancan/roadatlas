import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {travelPhotos} from "@/db/schema";
import {eq} from "drizzle-orm";
import {access,sameOrigin,reply,uuid} from "../../../workspace-server";
import {idOK,out,normalizeCoords,validDate} from "../helpers";
import {VIDEO_MAX_BYTES,VIDEO_PART_BYTES,VIDEO_MIMES,videoType,type VideoMime} from "../../../video-model";
export const dynamic="force-dynamic";
type Manifest={id:string;scope:string;owner:string;uploadId:string;tripId:string;name:string;mime:VideoMime;bytes:number;capturedAt:string;lat:string|null;lng:string|null;createdAt:number};
const manifestKey=(id:string)=>"video-uploads/"+id+".json";
const key=(id:string)=>"photos/"+id;
const err=(message:string,status=400)=>reply({error:message},status);
const unavailable=()=>err("Úložiště videí není dostupné.",503);
async function manifest(id:string,a:{user:{userId:string};workspace:{scope:string}}){
 if(!uuid(id))return null;
 const obj=await env.BUCKET!.get(manifestKey(id));if(!obj||obj.size>8192)return null;
 const m=await obj.json<Manifest>();
 return m.id===id&&m.owner===a.user.userId&&m.scope===a.workspace.scope?m:null;
}
async function readExact(req:Request,size:number){
 if(!req.body||req.headers.has("content-length")&&Number(req.headers.get("content-length"))!==size)return null;
 const reader=req.body.getReader(),data=new Uint8Array(size);let offset=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>size){await reader.cancel();return null}data.set(value,offset);offset+=value.length}}
 finally{reader.releaseLock()}
 return offset===size?data:null;
}
export async function POST(req:Request){
 if(!sameOrigin(req))return err("Nepovolený požadavek.",403);
 if(!env.BUCKET)return unavailable();
 try{
  const a=await access(req,true);if("error" in a)return a.error;
  const raw=await readSmallJSON(req);if(!raw)return err("Neplatná data.");
  if(raw.action==="start"){
   const bytes=raw.bytes,mime=raw.mime as VideoMime,tripId=raw.tripId;
   if(!Number.isSafeInteger(bytes)||bytes<16||bytes>VIDEO_MAX_BYTES||!VIDEO_MIMES.includes(mime)||typeof tripId!=="string"||!idOK(tripId))return err("Vyberte podporované video do 512 MB a výlet.");
   const coords=normalizeCoords(raw.lat,raw.lng),id=crypto.randomUUID();
   const upload=await env.BUCKET.createMultipartUpload(key(id),{httpMetadata:{contentType:mime}});
   const m:Manifest={id,scope:a.workspace.scope,owner:a.user.userId,uploadId:upload.uploadId,tripId,name:String(raw.name||"Video").slice(0,255),mime,bytes,capturedAt:validDate(raw.capturedAt),...coords,createdAt:Date.now()};
   try{await env.BUCKET.put(manifestKey(id),JSON.stringify(m))}catch(e){await upload.abort().catch(()=>{});throw e}
   return reply({id,partBytes:VIDEO_PART_BYTES},201);
  }
  if(raw.action!=="complete"||typeof raw.id!=="string"||!uuid(raw.id))return err("Neplatná operace.");
  const m=await manifest(raw.id,a);
  if(!m||Date.now()-m.createdAt>86400000)return err("Přenos neexistuje nebo vypršel.",404);
  const [existing]=await getDb().select().from(travelPhotos).where(eq(travelPhotos.id,m.id));if(existing&&existing.scope===m.scope)return reply({photo:out(existing)});
  const n=Math.ceil(m.bytes/VIDEO_PART_BYTES);
  if(!Array.isArray(raw.parts)||raw.parts.length!==n||!raw.parts.every((p:any,i:number)=>p&&p.partNumber===i+1&&typeof p.etag==="string"&&p.etag.length>0&&p.etag.length<=256))return err("Chybí části videa.");
  // A retry after R2 completion but before DB insertion can finalize the same object.
  if(!await env.BUCKET.head(key(m.id)))await env.BUCKET.resumeMultipartUpload(key(m.id),m.uploadId).complete(raw.parts);
  const file=await env.BUCKET.get(key(m.id),{range:{offset:0,length:Math.min(4096,m.bytes)}});
  if(!file||file.size!==m.bytes||videoType(new Uint8Array(await file.arrayBuffer()))!==m.mime){await env.BUCKET.delete([key(m.id),manifestKey(m.id)]);return err("Video není platné nebo je neúplné.",415)}
  const row={id:m.id,scope:m.scope,tripId:m.tripId,name:m.name,mime:m.mime,bytes:m.bytes,capturedAt:m.capturedAt,lat:m.lat,lng:m.lng,caption:"",place:"",createdAt:m.createdAt};
  try{await getDb().insert(travelPhotos).values(row)}catch(e){const [saved]=await getDb().select().from(travelPhotos).where(eq(travelPhotos.id,m.id));if(!saved||saved.scope!==m.scope)throw e;return reply({photo:out(saved)})}
  await env.BUCKET.delete(manifestKey(m.id)).catch(()=>{});
  return reply({photo:out(row)},201);
 }catch{return err("Přenos videa se nepodařilo potvrdit. Zkontrolujte galerii.",503)}
}
async function readSmallJSON(req:Request){
 if(!req.body)return null;
 const reader=req.body.getReader();const chunks:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>32768){await reader.cancel();return null}chunks.push(value)}
  const data=new Uint8Array(total);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length}return JSON.parse(new TextDecoder().decode(data));
 }catch{return null}finally{reader.releaseLock()}
}
export async function PUT(req:Request){
 if(!sameOrigin(req))return err("Nepovolený požadavek.",403);if(!env.BUCKET)return unavailable();
 try{
  const a=await access(req,true);if("error" in a)return a.error;
  const q=new URL(req.url).searchParams,m=await manifest(q.get("id")||"",a);
  if(!m||Date.now()-m.createdAt>86400000)return err("Přenos neexistuje nebo vypršel.",404);
  const part=Number(q.get("part")),n=Math.ceil(m.bytes/VIDEO_PART_BYTES);
  if(!Number.isSafeInteger(part)||part<1||part>n)return err("Neplatný blok.");
  const data=await readExact(req,Math.min(VIDEO_PART_BYTES,m.bytes-(part-1)*VIDEO_PART_BYTES));if(!data)return err("Nesprávná velikost bloku.");
  if(part===1&&videoType(data.subarray(0,4096))!==m.mime)return err("Nepodporovaný formát videa.",415);
  const result=await env.BUCKET.resumeMultipartUpload(key(m.id),m.uploadId).uploadPart(part,data);
  return reply({partNumber:result.partNumber,etag:result.etag});
 }catch{return err("Blok videa se nepodařilo uložit.",503)}
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return err("Nepovolený požadavek.",403);if(!env.BUCKET)return unavailable();
 try{
  const a=await access(req,true);if("error" in a)return a.error;
  const m=await manifest(new URL(req.url).searchParams.get("id")||"",a);if(!m)return err("Přenos neexistuje.",404);
  // Never delete a completed original here; gallery deletion is the only path.
  await env.BUCKET.resumeMultipartUpload(key(m.id),m.uploadId).abort();
  await env.BUCKET.delete(manifestKey(m.id));return reply({ok:true});
 }catch{return err("Zrušení přenosu se nepodařilo potvrdit.",503)}
}
