import {env} from "cloudflare:workers";
import {access,reply,sameOrigin,uuid,noStore} from "../../../workspace-server";
import {imageType} from "../../photos/helpers";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{id:string}>};
// Workspace-specific opaque namespace; access() enforces membership and editor role.
async function key(scope:string,id:string){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(scope));return "receipts/"+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("")+"/"+id}
export async function GET(req:Request,ctx:Ctx){
 try{const a=await access(req);if("error" in a)return a.error;const {id}=await ctx.params;if(!uuid(id))return reply({error:"Neplatný doklad."},404);
 const object=await env.BUCKET?.get(await key(a.workspace.scope,id));if(!object)return reply({error:"Doklad nebyl nalezen."},404);
 return new Response(object.body,{headers:{...noStore,"Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff","Content-Length":String(object.size)}});
 }catch{return reply({error:"Doklad nelze načíst."},503)}
}
export async function PUT(req:Request,ctx:Ctx){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req,true);if("error" in a)return a.error;const {id}=await ctx.params;if(!uuid(id))return reply({error:"Neplatný doklad."},400);
 if(!env.BUCKET)return reply({error:"Úložiště dokladů není dostupné."},503);
 if(Number(req.headers.get("content-length"))>5_000_000)return reply({error:"Doklad je příliš velký."},413);
 // Bound the body even if the request omitted Content-Length.
 if(!req.body)return reply({error:"Chybí fotografie."},400);
 const rd=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 while(true){const {done,value}=await rd.read();if(done)break;size+=value.byteLength;if(size>5_000_000){await rd.cancel();return reply({error:"Doklad je příliš velký."},413)}chunks.push(value)}
 const body=new Uint8Array(size);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength}
 if(imageType(body.slice(0,64))!=="image/jpeg")return reply({error:"Doklad musí být JPEG."},415);
 await env.BUCKET.put(await key(a.workspace.scope,id),body,{httpMetadata:{contentType:"image/jpeg"}});
 return reply({ok:true,id},201);
 }catch{return reply({error:"Doklad se nepodařilo uložit."},503)}
}
