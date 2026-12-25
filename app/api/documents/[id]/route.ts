import {env} from "cloudflare:workers";
import {access,reply,sameOrigin,uuid,noStore} from "../../../workspace-server";
import {contentDisposition} from "../../../features/documents/model";
import {documentKey,findDocument} from "../../../features/documents/store";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{id:string}>};
export async function GET(req:Request,ctx:Ctx){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req);if("error" in a)return a.error;
 if(a.workspace.role!=="owner")return reply({error:"Dokument je soukromý."},403);
 const {id}=await ctx.params;if(!uuid(id))return reply({error:"Dokument nebyl nalezen."},404);
 const row=await findDocument(a.workspace.scope,id);if(!row||row.trashedAt===-1)return reply({error:"Dokument nebyl nalezen nebo čeká na odstranění."},404);
 const obj=await env.BUCKET?.get(await documentKey(a.workspace.scope,id));if(!obj)return reply({error:"Soubor chybí v úložišti."},404);
 return new Response(obj.body,{headers:{...noStore,"Content-Type":row.mime,"Content-Disposition":contentDisposition(row.fileName),"Content-Length":String(obj.size),"X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox; default-src 'none'"}});
 }catch{return reply({error:"Dokument nelze stáhnout."},503)}
}
export async function PATCH(req:Request,ctx:Ctx){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req,true);if("error" in a)return a.error;
 if(a.workspace.role!=="owner")return reply({error:"Dokument je soukromý."},403);
 const {id}=await ctx.params;if(!uuid(id))return reply({error:"Dokument nebyl nalezen."},404);
 const row=await findDocument(a.workspace.scope,id);if(!row||row.trashedAt===-1)return reply({error:"Dokument nebyl nalezen nebo čeká na odstranění."},404);
 const raw=await req.text();if(raw.length>512)return reply({error:"Neplatný požadavek."},400);
 let body:any;try{body=JSON.parse(raw)}catch{return reply({error:"Neplatný JSON."},400)}
 if(body.action!=="trash"&&body.action!=="restore")return reply({error:"Neplatný požadavek."},400);
 const trashedAt=body.action==="trash"?(row.trashedAt??Date.now()):null;
 if(!env.DB)throw Error();
 const result=await env.DB.prepare("UPDATE road_atlas_documents SET trashed_at=? WHERE id=? AND scope=? AND (trashed_at IS NULL OR trashed_at>=0)").bind(trashedAt,id,a.workspace.scope).run();
 if(result.meta.changes!==1)return reply({error:"Dokument čeká na trvalé odstranění."},409);
 return reply({ok:true,trashedAt});
 }catch{return reply({error:"Změnu dokumentu nelze uložit."},503)}
}
export async function DELETE(req:Request,ctx:Ctx){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req,true);if("error" in a)return a.error;
 if(a.workspace.role!=="owner")return reply({error:"Dokument je soukromý."},403);
 const {id}=await ctx.params;if(!uuid(id))return reply({error:"Dokument nebyl nalezen."},404);
 if(!env.DB||!env.BUCKET)throw Error();
 const scope=a.workspace.scope;
 // Mark deletion before touching the blob. Restore cannot race this transition.
 const result=await env.DB.prepare("UPDATE road_atlas_documents SET trashed_at=-1 WHERE scope=? AND id=? AND trashed_at IS NOT NULL").bind(scope,id).run();
 if(result.meta.changes!==1)return reply({error:"Nejdříve přesuňte dokument do koše."},409);
 await env.BUCKET.delete(await documentKey(scope,id));
 await env.DB.prepare("DELETE FROM road_atlas_documents WHERE scope=? AND id=? AND trashed_at=-1").bind(scope,id).run();
 return reply({ok:true});
 }catch{return reply({error:"Mazání nebylo dokončeno. Zkuste trvalé odstranění znovu."},503)}
}
