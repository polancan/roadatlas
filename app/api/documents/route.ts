import {env} from "cloudflare:workers";
import {access,reply,sameOrigin} from "../../workspace-server";
import {documentMeta,documentMime,MAX_DOCUMENT,MAX_DOCUMENTS,MAX_DOCUMENT_TOTAL,safeFileName} from "../../features/documents/model";
import {documentKey,listDocuments} from "../../features/documents/store";
import {workspaceReferences} from "../../features/planning/store";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req);if("error" in a)return a.error;
 if(a.workspace.role!=="owner")return reply({error:"Dokumenty jsou soukromé; dostupné pouze správci prostoru."},403);
 return reply({documents:await listDocuments(a.workspace.scope)});
 }catch{return reply({error:"Dokumenty nelze načíst."},503)}
}
export async function POST(req:Request){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 let key="";
 try{const a=await access(req,true);if("error" in a)return a.error;
 if(a.workspace.role!=="owner")return reply({error:"Dokumenty může spravovat pouze správce."},403);
 if(!env.BUCKET||!env.DB)return reply({error:"Úložiště není dostupné."},503);
 if(Number(req.headers.get("content-length"))>MAX_DOCUMENT+64000)return reply({error:"Soubor je příliš velký."},413);
 // Bound the multipart body even if the request has no Content-Length.
 if(!req.body)return reply({error:"Chybí soubor."},400);
 const rd=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 while(true){const {done,value}=await rd.read();if(done)break;size+=value.byteLength;if(size>MAX_DOCUMENT+64000){await rd.cancel();return reply({error:"Soubor je příliš velký."},413)}chunks.push(value)}
 const body=new Uint8Array(size);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength}
 const form=await new Response(body,{headers:{"Content-Type":req.headers.get("content-type")||""}}).formData(),file=form.get("file");
 const meta=documentMeta.safeParse({tripId:form.get("tripId")||"",title:form.get("title"),category:form.get("category"),validUntil:form.get("validUntil")||"",note:form.get("note")||""});
 if(!meta.success||!(file instanceof File)||!file.size||file.size>MAX_DOCUMENT)return reply({error:"Zkontrolujte dokument a jeho název (max. 10 MB)."},400);
 if(meta.data.tripId&&!(await workspaceReferences(a.workspace.scope)).trip.has(meta.data.tripId))return reply({error:"Vybraný výlet není v tomto prostoru."},400);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=documentMime(bytes,file.name);
 if(!mime)return reply({error:"Použijte PDF, JPG, PNG, WebP, TXT nebo EML v UTF-8."},415);
 const id=crypto.randomUUID(),fileName=safeFileName(file.name),createdAt=Date.now(),scope=a.workspace.scope;
 key=await documentKey(scope,id);
 await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime}});
 const m=meta.data;
 const result=await env.DB.prepare("INSERT INTO road_atlas_documents (id,scope,trip_id,title,file_name,mime,bytes,category,valid_until,note,created_at,trashed_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,NULL WHERE (SELECT COUNT(*) FROM road_atlas_documents WHERE scope=?)<? AND (SELECT COALESCE(SUM(bytes),0) FROM road_atlas_documents WHERE scope=?)+?<=?").bind(id,scope,m.tripId,m.title,fileName,mime,file.size,m.category,m.validUntil,m.note,createdAt,scope,MAX_DOCUMENTS,scope,file.size,MAX_DOCUMENT_TOTAL).run();
 if(result.meta.changes!==1){await env.BUCKET.delete(key).catch(()=>{});return reply({error:"Byla dosažena kapacita soukromých dokumentů (150 dokumentů / 300 MB včetně koše)."},413)}
 key="";
 return reply({document:{id,...m,fileName,mime,bytes:file.size,createdAt,trashedAt:null}},201);
 }catch{if(key)await env.BUCKET?.delete(key).catch(()=>{});return reply({error:"Dokument se nepodařilo uložit."},503)}
}
