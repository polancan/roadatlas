import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {planningRecords,travelState} from "@/db/schema";
import {eq} from "drizzle-orm";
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
 return {vehicle:new Set<string>((state.garage||[]).map((v:any)=>v.id)),trip:new Set<string>((state.trips||[]).map((v:any)=>v.id))};
}
export function hasReference(refs:Awaited<ReturnType<typeof workspaceReferences>>,record:{kind:Kind;id:string}){
 return record.kind==="rule"||refs[record.kind].has(record.id);
}
type Write=PlanningExport["records"][number];
export async function savePlanning(scope:string,record:Write){
 const {kind,id,revision,value}=record;
 if(!env.DB)throw Error("Úložiště nedostupné.");
 const time=Date.now(),next=revision+1,json=JSON.stringify(value);
 const result=revision===0?
  await env.DB.prepare("INSERT INTO road_atlas_planning_records (scope,kind,id,payload,revision,updated_at) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM road_atlas_planning_records WHERE scope=?)<500 ON CONFLICT(scope,kind,id) DO NOTHING").bind(scope,kind,id,json,next,time,scope).run():
  await env.DB.prepare("UPDATE road_atlas_planning_records SET payload=?,revision=?,updated_at=? WHERE scope=? AND kind=? AND id=? AND revision=?").bind(json,next,time,scope,kind,id,revision).run();
 return result.meta.changes===1?{kind,id,value,revision:next,updatedAt:time}:null;
}
// Safe, bounded import: create new records only. One transaction, no overwrite.
export async function importPlanning(scope:string,records:Write[]){
 if(!env.DB)throw Error("Úložiště nedostupné.");
 const existing=await listPlanning(scope),ids=new Set(existing.map(r=>r.kind+":"+r.id));
 if(records.length+existing.length>500||records.some(r=>ids.has(r.kind+":"+r.id)))return false;
 if(!records.length)return true;
 // Include an atomic final check using a constraint on an attempted duplicate.
 // Each new record uses a plain INSERT; concurrent duplicates roll back the batch.
 // The workspace can exceed the limit only if concurrent imports interleave;
 // reject atomically by making the values of an overflow INSERT violate NOT NULL.
 const now=Date.now();
 const db=env.DB; const stmts=records.map(r=>db.prepare("INSERT INTO road_atlas_planning_records (scope,kind,id,payload,revision,updated_at) VALUES (CASE WHEN (SELECT COUNT(*) FROM road_atlas_planning_records WHERE scope=?)<500 THEN ? ELSE NULL END,?,?,?,?,?)").bind(scope,scope,r.kind,r.id,JSON.stringify(r.value),1,now));
 try{await env.DB.batch(stmts);return true}catch{return false}
}
