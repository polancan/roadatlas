import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {travelState,workspaces,workspaceMembers} from "@/db/schema";
import {eq} from "drizzle-orm";
import {identity,authorize,reply,sameOrigin,claimMemberships} from "../../workspace-server";
import {emptyState} from "../../workspace-model";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const user=await identity();if(!user)return reply({error:"Přihlaste se."},401);
  await claimMemberships(user);
  const owned=await getDb().select().from(workspaces).where(eq(workspaces.ownerId,user.userId));
  const member=await getDb().select({workspace:workspaces,role:workspaceMembers.role}).from(workspaceMembers).innerJoin(workspaces,eq(workspaces.id,workspaceMembers.workspaceId)).where(eq(workspaceMembers.userId,user.userId));
  return reply({workspaces:[{id:"mine",name:"Můj soukromý atlas",role:"owner"},...owned.map(w=>({id:w.id,name:w.name,role:"owner"})),...member.filter(m=>m.workspace.ownerId!==user.userId).map(m=>({id:m.workspace.id,name:m.workspace.name,role:m.role}))]});
 }catch{return reply({error:"Prostory nelze načíst."},503)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{
  const user=await identity();if(!user)return reply({error:"Přihlaste se."},401);const body:any=await req.json();
  const name=typeof body.name==="string"?body.name.trim().slice(0,100):"";if(!name)return reply({error:"Zadejte název prostoru."},400);
  const id=crypto.randomUUID(),now=Date.now();let data:any=emptyState();
  if(body.copyTripId){
   const source=await authorize(user,typeof body.source==="string"?body.source:"mine");if(!source||source.role!=="owner")return reply({error:"Kopírovat lze jen z vlastního prostoru."},403);
   const [row]=await getDb().select().from(travelState).where(eq(travelState.id,source.scope));
   if(!row||row.updated!==body.revision)return reply({error:"Nejdříve uložte výlet a načtěte aktuální verzi."},409);
   const original=JSON.parse(row.data);const trip=original.trips.find((t:any)=>t.id===body.copyTripId);
   if(!trip)return reply({error:"Výlet nebyl nalezen."},404);
   data={...data,trips:[{...trip,people:trip.people?.map(({contact,accountId,...p}:any)=>p)}],stays:(original.stays||[]).filter((s:any)=>s.tripId===trip.id)};
  }
  if(!env.DB)throw Error();
  await env.DB.batch([env.DB.prepare("INSERT INTO road_atlas_workspaces (id,name,owner_id,created_at) VALUES (?,?,?,?)").bind(id,name,user.userId,now),env.DB.prepare("INSERT INTO travel_state (id,data,updated) VALUES (?,?,?)").bind("group:"+id,JSON.stringify(data),now)]);
  return reply({workspace:{id,name,role:"owner"}},201)
 }catch{return reply({error:"Prostor se nepodařilo vytvořit."},503)}
}
