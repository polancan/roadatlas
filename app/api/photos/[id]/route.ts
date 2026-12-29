import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {travelPhotos} from "@/db/schema";
import {eq} from "drizzle-orm";
import {identity,authorize} from "../../../workspace-server";
import {noStore,idOK,out,normalizeCoords,validDate,sameOrigin} from "../helpers";
import {isVideo,videoRange} from "../../../video-model";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{id:string}>};
async function getPhoto(req:Request,ctx:Ctx,write=false){const {id}=await ctx.params;if(!idOK(id))return null;const [row]=await getDb().select().from(travelPhotos).where(eq(travelPhotos.id,id));if(!row)return null;const user=await identity();if(!user)return null;const expected=req.headers.get("x-roadatlas-account");if(expected&&expected!==user.userId)return null;const w=await authorize(user,row.scope);return w&&(!write||w.role!=="viewer")?row:null;}
const missing=()=>Response.json({error:"Fotografie nebyla nalezena."},{status:404,headers:noStore});
export async function GET(req:Request,ctx:Ctx){
 try{
  const row=await getPhoto(req,ctx);if(!row)return missing();
  const params=new URL(req.url).searchParams;const download=params.has("download"),thumb=params.has("thumb")&&!download;
  if(isVideo(row)){
   if(thumb)return missing();
   const range=videoRange(req.headers.get("range"),row.bytes);
   const base:Record<string,string>={...noStore,"Content-Type":row.mime,"X-Content-Type-Options":"nosniff","Accept-Ranges":"bytes"};
   if(download)base["Content-Disposition"]="attachment; filename*=UTF-8''"+encodeURIComponent(row.name.replace(/[\r\n]/g,""));
   if(range===null)return new Response(null,{status:416,headers:{...base,"Content-Range":"bytes */"+row.bytes}});
   const file=await env.BUCKET?.get("photos/"+row.id,range?{range}:undefined);if(!file||file.size!==row.bytes)return missing();
   base["Content-Length"]=String(range?.length??row.bytes);
   if(range)base["Content-Range"]="bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+row.bytes;
   return new Response(file.body,{status:range?206:200,headers:base});
  }
  const thumbnail=thumb?await env.BUCKET?.get("photos/"+row.id+"/thumb"):null;const image=thumbnail||await env.BUCKET?.get("photos/"+row.id);if(!image)return missing();
  const headers:Record<string,string>={...noStore,"Content-Type":thumbnail?"image/jpeg":row.mime,"X-Content-Type-Options":"nosniff","Content-Length":String(image.size)};
  if(download)headers["Content-Disposition"]="attachment; filename*=UTF-8''"+encodeURIComponent(row.name.replace(/[\r\n]/g,""));
  return new Response(image.body,{headers});
 }catch{return Response.json({error:"Fotografii se nepodařilo načíst."},{status:503,headers:noStore})}
}
export async function PATCH(req:Request,ctx:Ctx){
 if(!sameOrigin(req))return new Response(null,{status:403});
 try{
  const row=await getPhoto(req,ctx,true);if(!row)return missing();
  const body:any=await req.json();
  const coords=normalizeCoords(body.lat,body.lng);
  const updated={...row,...coords,caption:String(body.caption||"").slice(0,500),place:String(body.place||"").slice(0,250),capturedAt:validDate(body.capturedAt),tripId:typeof body.tripId==="string"&&idOK(body.tripId)?body.tripId:row.tripId};
  await getDb().update(travelPhotos).set(updated).where(eq(travelPhotos.id,row.id));
  return Response.json({photo:out(updated)},{headers:noStore});
 }catch{return Response.json({error:"Změnu fotografie se nepodařilo uložit."},{status:400,headers:noStore})}
}
export async function DELETE(req:Request,ctx:Ctx){
 if(!sameOrigin(req))return new Response(null,{status:403});
 try{
  const row=await getPhoto(req,ctx,true);if(!row)return missing();
  if(!env.BUCKET)throw Error();
  await env.BUCKET.delete(["photos/"+row.id,"photos/"+row.id+"/thumb"]);
  await getDb().delete(travelPhotos).where(eq(travelPhotos.id,row.id));
  return Response.json({ok:true},{headers:noStore});
 }catch{return Response.json({error:"Fotografii se nepodařilo odstranit."},{status:503,headers:noStore})}
}
