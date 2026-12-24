import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {travelPhotos} from "@/db/schema";
import {desc,eq} from "drizzle-orm";
import {access} from "../../workspace-server";
import {maxBytes,noStore,idOK,out,normalizeCoords,imageType,validDate,sameOrigin} from "./helpers";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 try{
  const a=await access(req);if("error" in a)return a.error;
  const rows=await getDb().select().from(travelPhotos).where(eq(travelPhotos.scope,a.workspace.scope)).orderBy(desc(travelPhotos.createdAt));
  return Response.json({photos:rows.map(out)},{headers:noStore});
 }catch{return Response.json({error:"Fotogalerii se nepodařilo načíst."},{status:503,headers:noStore})}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return Response.json({error:"Nepovolený požadavek."},{status:403});
 if(!env.BUCKET)return Response.json({error:"Úložiště fotografií není dostupné."},{status:503});
 if(Number(req.headers.get("content-length"))>maxBytes+600000)return Response.json({error:"Fotografie může mít nejvýše 20 MB."},{status:413});
 let key="";
 try{
  const a=await access(req,true);if("error" in a)return a.error;
  const form=await req.formData();
  const file=form.get("file");
  const tripId=String(form.get("tripId")||"");
  if(!(file instanceof File)||!file.size||file.size>maxBytes||!idOK(tripId))return Response.json({error:"Vyberte platnou fotografii do 20 MB a výlet."},{status:400});
  const mime=imageType(new Uint8Array(await file.slice(0,64).arrayBuffer()));
  if(!mime)return Response.json({error:"Nepodporovaný formát. Použijte JPG, PNG, WebP, HEIC nebo AVIF."},{status:415});
  const coords=normalizeCoords(form.get("lat"),form.get("lng"));
  const id=crypto.randomUUID();key="photos/"+id;
  const row={id,scope:a.workspace.scope,tripId,name:file.name.slice(0,255)||"Fotografie",mime,bytes:file.size,capturedAt:validDate(form.get("capturedAt")),...coords,caption:"",place:"",createdAt:Date.now()};
  await env.BUCKET.put(key,file.stream(),{httpMetadata:{contentType:mime}});
  const thumb=form.get("thumbnail");if(thumb instanceof File&&thumb.size>0&&thumb.size<500000&&imageType(new Uint8Array(await thumb.slice(0,64).arrayBuffer()))==="image/jpeg"){await env.BUCKET.put(key+"/thumb",thumb.stream(),{httpMetadata:{contentType:"image/jpeg"}}).catch(()=>{});}
  try{await getDb().insert(travelPhotos).values(row);}catch(e){await env.BUCKET.delete([key,key+"/thumb"]).catch(()=>{});throw e;}
  return Response.json({photo:out(row)},{headers:noStore,status:201});
 }catch(e){return Response.json({error:"Nahrání fotografie se nezdařilo. Zkontrolujte formát a připojení."},{status:500,headers:noStore})}
}
