import { getDb } from "@/db";
import { travelState } from "@/db/schema";
import { eq } from "drizzle-orm";
export const dynamic = "force-dynamic";
export async function GET(){
 try{
  const [row]=await getDb().select().from(travelState).where(eq(travelState.id,"personal"));
  return Response.json({state: row ? JSON.parse(row.data) : null},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return Response.json({error:"Úložiště není dostupné."},{status:503});}
}
export async function PUT(req:Request){
 try{
  const body:any=await req.json();
  if(!body || body.version!==1 || !Array.isArray(body.trips)|| !Array.isArray(body.visited)||!Array.isArray(body.ideas)) return Response.json({error:"Neplatná data"},{status:400});
  const data=JSON.stringify(body);if(data.length>900000)return Response.json({error:"Příliš velká data."},{status:413});
  await getDb().insert(travelState).values({id:"personal",data,updated:Date.now()}).onConflictDoUpdate({target:travelState.id,set:{data,updated:Date.now()}});
  return Response.json({ok:true});
 }catch(e){return Response.json({error:"Uložení se nezdařilo."},{status:503});}
}
