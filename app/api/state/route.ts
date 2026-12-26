import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {travelState} from "@/db/schema";
import {eq} from "drizzle-orm";
import {access,reply,sameOrigin} from "../../workspace-server";
import {parseBackup} from "../../backup-model";
import {emptyState} from "../../workspace-model";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 try{
  if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
  const a=await access(req);if("error" in a)return a.error;
  const [row]=await getDb().select().from(travelState).where(eq(travelState.id,a.workspace.scope));
  const state=row?JSON.parse(row.data):emptyState();
  if(new URL(req.url).searchParams.get("download")==="json")return new Response(JSON.stringify(state,null,2),{headers:{"Content-Type":"application/json; charset=utf-8","Content-Disposition":'attachment; filename="roadatlas-zaloha.json"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  const profile=await env.DB?.prepare("SELECT name FROM road_atlas_account_profiles WHERE user_id=?").bind(a.user.userId).first<{name:string}>();
  return reply({state,revision:row?.updated||0,workspace:{id:a.workspace.id,name:a.workspace.name,role:a.workspace.role},identity:{name:profile?.name||a.user.displayName,email:a.user.email,legacyOwner:a.user.legacyOwner,userId:a.user.userId,local:env.ROADATLAS_LOCAL_AUTH==="1"}});
 }catch{return reply({error:"Úložiště není dostupné."},503)}
}
export async function PUT(req:Request){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{
  const a=await access(req,true);if("error" in a)return a.error;if(Number(req.headers.get("content-length"))>4000000)return reply({error:"Příliš velká data."},413);
  const raw=await req.text();if(raw.length>3000000)return reply({error:"Příliš velká data."},413);
  let body:any;try{body=JSON.parse(raw)}catch{return reply({error:"Neplatný JSON."},400)}const s=body?.state,rev=body?.revision;
  if(!s||s.version!==1||!Array.isArray(s.trips)||!Array.isArray(s.visited)||!Array.isArray(s.ideas)||(s.stays!==undefined&&!Array.isArray(s.stays))||!Number.isSafeInteger(rev)||rev<0)return reply({error:"Neplatná data nebo stará verze aplikace. Obnovte stránku."},400);
  const data=JSON.stringify(s);if(data.length>900000)return reply({error:"Příliš velká data."},413);
  try{parseBackup(data)}catch(e){return reply({error:e instanceof Error?e.message:"Neplatná struktura dat."},400)}
  const next=Math.max(Date.now(),rev+1);
  if(!env.DB)throw Error();
  const result=rev===0?
    await env.DB.prepare("INSERT INTO travel_state (id,data,updated) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING").bind(a.workspace.scope,data,next).run():
    await env.DB.prepare("UPDATE travel_state SET data=?,updated=? WHERE id=? AND updated=?").bind(data,next,a.workspace.scope,rev).run();
  if(result.meta.changes!==1)return reply({error:"Jiný uživatel mezitím uložil změnu. Exportujte neuložené změny a znovu načtěte prostor.",conflict:true},409);
  return reply({ok:true,revision:next});
 }catch{return reply({error:"Uložení se nezdařilo."},503)}
}
