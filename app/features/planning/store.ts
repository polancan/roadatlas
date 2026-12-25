import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {planningRecords,travelState} from "@/db/schema";
import {eq,and} from "drizzle-orm";
import {KINDS,parseValue,type Kind,type PlanningRecord,type PlanningExport} from "./model";

export async function listPlanning(scope:string):Promise<PlanningRecord[]>{
 const rows=await getDb().select().from(planningRecords).where(eq(planningRecords.scope,scope)).limit(501);
 if(rows.length>500)throw Error("Limit plánovacích záznamů.");
 return rows.map(row=>{
  if(!KINDS.includes(row.kind as Kind))throw Error("Nepodporovaný modul.");
  return {kind:row.kind as Kind,id:row.id,revision:row.revision,updatedAt:row.updatedAt,value:parseValue(row.kind as Kind,JSON.parse(row.payload))};
 });
}
export async function workspaceReferences(scope:string){
 const [row]=await getDb().select({data:travelState.data}).from(travelState).where(eq(travelState.id,scope));
 const state=row?JSON.parse(row.data):{trips:[],garage:[]};
 const rules=await getDb().select({id:planningRecords.id}).from(planningRecords).where(and(eq(planningRecords.scope,scope),eq(planningRecords.kind,"rule"))).limit(500);
 return {rule:new Set(rules.map(r=>r.id)),vehicle:new Set<string>((state.garage||[]).map((v:any)=>v.id)),trip:new Set<string>((state.trips||[]).map((v:any)=>v.id))};
}
export function hasReference(refs:Awaited<ReturnType<typeof workspaceReferences>>,record:{kind:Kind;id:string}){
 return record.kind==="rule"||(record.kind==="zone"?refs.rule:record.kind==="journey"?refs.trip:refs[record.kind]).has(record.id);
}
type Write=PlanningExport["records"][number];
export async function savePlanning(scope:string,record:Write){
 const {kind,id,revision,value}=record;
 if(!env.DB)throw Error("Úložiště nedostupné.");
 const time=Date.now(),next=revision+1,json=JSON.stringify(value);
 const bytes=new TextEncoder().encode(json).byteLength;if(bytes>63000)return null;
 const result=revision===0?
  await env.DB.prepare("INSERT INTO road_atlas_planning_records (scope,kind,id,payload,revision,updated_at) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM road_atlas_planning_records WHERE scope=?)<500 AND (SELECT COALESCE(SUM(length(CAST(payload AS BLOB))),0) FROM road_atlas_planning_records WHERE scope=?)+?<=10000000 ON CONFLICT(scope,kind,id) DO NOTHING").bind(scope,kind,id,json,next,time,scope,scope,bytes).run():
  await env.DB.prepare("UPDATE road_atlas_planning_records SET payload=?,revision=?,updated_at=? WHERE scope=? AND kind=? AND id=? AND revision=? AND ((SELECT COALESCE(SUM(length(CAST(payload AS BLOB))),0) FROM road_atlas_planning_records WHERE scope=?)-length(CAST(payload AS BLOB))+?<=10000000 OR ?<=length(CAST(payload AS BLOB)))").bind(json,next,time,scope,kind,id,revision,scope,bytes,bytes).run();
 return result.meta.changes===1?{kind,id,value,revision:next,updatedAt:time}:null;
}
// Safe, bounded import: create new records only. One transaction, no overwrite.
export async function importPlanning(scope:string,records:Write[]){
 if(!env.DB)throw Error("Úložiště nedostupné.");
 const existing=await listPlanning(scope),ids=new Set(existing.map(r=>r.kind+":"+r.id));
 if(records.length+existing.length>500||records.some(r=>ids.has(r.kind+":"+r.id)))return false;
 if(!records.length)return true;
 // Guard the full import once in the same transaction. Subsequent inserts
 // do not rescan all payloads. A concurrent duplicate or exceeded quota
 // violates the composite key / NOT NULL constraint and rolls back everything.
 const now=Date.now(),encoded=records.map(r=>JSON.stringify(r.value)),sizes=encoded.map(v=>new TextEncoder().encode(v).byteLength);
 if(sizes.some(n=>n>63000))return false;
 const db=env.DB,totalBytes=sizes.reduce((a,b)=>a+b,0);
 const stmts=records.map((r,i)=>i===0?
 db.prepare("INSERT INTO road_atlas_planning_records (scope,kind,id,payload,revision,updated_at) VALUES (CASE WHEN (SELECT COUNT(*) FROM road_atlas_planning_records WHERE scope=?)+?<=500 AND (SELECT COALESCE(SUM(length(CAST(payload AS BLOB))),0) FROM road_atlas_planning_records WHERE scope=?)+?<=10000000 THEN ? ELSE NULL END,?,?,?,?,?)").bind(scope,records.length,scope,totalBytes,scope,r.kind,r.id,encoded[i],1,now):
 db.prepare("INSERT INTO road_atlas_planning_records (scope,kind,id,payload,revision,updated_at) VALUES (?,?,?,?,?,?)").bind(scope,r.kind,r.id,encoded[i],1,now));
 try{await env.DB.batch(stmts);return true}catch{return false}
}
