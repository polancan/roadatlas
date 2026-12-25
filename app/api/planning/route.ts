import {access,reply,sameOrigin} from "../../workspace-server";
import {exportSchema,toExport,writeSchema} from "../../features/planning/model";
import {hasReference,importPlanning,listPlanning,savePlanning,workspaceReferences} from "../../features/planning/store";
export const dynamic="force-dynamic";
async function boundedText(req:Request,max:number){if(!req.body)return "";const reader=req.body.getReader(),decoder=new TextDecoder();let size=0,out="";while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return null}out+=decoder.decode(value,{stream:true})}return out+decoder.decode()}
export async function GET(req:Request){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req);if("error" in a)return a.error;
  const records=await listPlanning(a.workspace.scope);
  if(new URL(req.url).searchParams.get("download")==="json")return new Response(JSON.stringify(toExport(records)),{headers:{"Content-Type":"application/json; charset=utf-8","Content-Disposition":'attachment; filename="roadatlas-pravidla.json"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  return reply({records});
 }catch{return reply({error:"Plánovací údaje nejsou dostupné."},503)}
}
export async function PUT(req:Request){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req,true);if("error" in a)return a.error;
  if(Number(req.headers.get("content-length"))>64000)return reply({error:"Příliš velký záznam."},413);
  const raw=await boundedText(req,64000);if(raw===null)return reply({error:"Příliš velký záznam."},413);
  let body:unknown;try{body=JSON.parse(raw)}catch{return reply({error:"Neplatný JSON."},400)}
  const parsed=writeSchema.safeParse(body);if(!parsed.success)return reply({error:"Zkontrolujte všechny údaje a rozměry."},400);
  if(!hasReference(await workspaceReferences(a.workspace.scope),parsed.data))return reply({error:"Výlet nebo vozidlo musí být nejprve uloženo v tomto prostoru."},404);
  const record=await savePlanning(a.workspace.scope,parsed.data);if(!record)return reply({error:"Záznam byl změněn nebo byl dosažen limit. Obnovte seznam; vaše úpravy nebyly přepsány."},409);
  return reply({record});
 }catch{return reply({error:"Záznam se nepodařilo uložit."},503)}
}
export async function POST(req:Request){
 if(!sameOrigin(req)||req.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req,true);if("error" in a)return a.error;
  if(Number(req.headers.get("content-length"))>12_000_000)return reply({error:"Soubor je příliš velký."},413);
  const raw=await boundedText(req,12_000_000);if(raw===null)return reply({error:"Soubor je příliš velký."},413);
  let data:unknown;try{data=JSON.parse(raw.replace(/^\uFEFF/,""))}catch{return reply({error:"Neplatný JSON."},400)}
  const parsed=exportSchema.safeParse(data);if(!parsed.success)return reply({error:"Neplatný soubor plánovacích údajů."},400);
  const refs=await workspaceReferences(a.workspace.scope);
  for(const r of parsed.data.records)if(r.kind==="rule")refs.rule.add(r.id);
  if(parsed.data.records.some(r=>!hasReference(refs,r)))return reply({error:"Nejdříve obnovte odpovídající výlety a vozidla ze základní JSON zálohy."},400);
  if(!await importPlanning(a.workspace.scope,parsed.data.records))return reply({error:"Import nebyl proveden. Existující záznamy se nepřepisují; použijte prázdný prostor."},409);
  return reply({ok:true,count:parsed.data.records.length});
 }catch{return reply({error:"Import se nezdařil."},503)}
}
