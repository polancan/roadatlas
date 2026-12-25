import {env} from "cloudflare:workers";
import {access,reply,sameOrigin,uuid} from "../../workspace-server";
import {appendLive,validPoint,LIVE_MAX_HOURS,type LivePoint,type LiveSession} from "../../live-model";
export const dynamic="force-dynamic";
type Row={id:string;scope:string;trip_id:string;owner_id:string;label:string;vehicle_id:string;created_at:number;expires_at:number;updated_at:number;points:string;revision:number};
async function context(req:Request){
 const a=await access(req);if("error" in a)return {error:a.error} as const;
 const tripId=new URL(req.url).searchParams.get("trip")||"";
 if(!tripId||tripId.length>128||!env.DB)return {error:reply({error:"Neplatný výlet."},400)} as const;
 const row=await env.DB.prepare("SELECT data FROM travel_state WHERE id=?").bind(a.workspace.scope).first<{data:string}>();
 const trip=row&&JSON.parse(row.data).trips?.find((t:any)=>t.id===tripId);
 if(!trip)return {error:reply({error:"Výlet nebyl nalezen. Nejdříve jej uložte."},404)} as const;
 return {db:env.DB,scope:a.workspace.scope,uid:a.user.userId,tripId,trip} as const;
}
async function purge(db:D1Database,now:number){await db.prepare("DELETE FROM road_atlas_live_sessions WHERE expires_at<=?").bind(now).run()}
const select="SELECT * FROM road_atlas_live_sessions WHERE scope=? AND trip_id=?";
export async function GET(req:Request){try{
 const c=await context(req);if("error" in c)return c.error;const now=Date.now();await purge(c.db,now);
 const q=await c.db.prepare(select+" AND expires_at>? ORDER BY created_at LIMIT 24").bind(c.scope,c.tripId,now).all<Row>();
 const sessions:LiveSession[]=q.results.map(r=>({id:r.id,label:r.label,vehicleId:r.vehicle_id,mine:r.owner_id===c.uid,createdAt:r.created_at,expiresAt:r.expires_at,updatedAt:r.updated_at,points:JSON.parse(r.points)}));
 return reply({sessions,now});
}catch{return reply({error:"Sdílení polohy není dostupné."},503)}}
export async function POST(req:Request){if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);try{
 const c=await context(req);if("error" in c)return c.error;const now=Date.now();await purge(c.db,now);
 const body=await req.json() as any;const label=typeof body.label==="string"?body.label.trim():"",hours=Number(body.hours),vehicleId=typeof body.vehicleId==="string"?body.vehicleId:"";
 if(!label||label.length>70||!Number.isInteger(hours)||hours<1||hours>LIVE_MAX_HOURS||body.consent!==true||(vehicleId!==""&&!c.trip.vehicles?.some((v:any)=>v.id===vehicleId)))return reply({error:"Zkontrolujte posádku, dobu a souhlas se sdílením."},400);
 const id=crypto.randomUUID(),expires=now+hours*3600000;
 // Conditional insert limits abuse even under simultaneous starts.
 const res=await c.db.prepare("INSERT INTO road_atlas_live_sessions (id,scope,trip_id,owner_id,label,vehicle_id,created_at,expires_at,updated_at,points,revision) SELECT ?,?,?,?,?,?,?,?,?,?,0 WHERE (SELECT COUNT(*) FROM road_atlas_live_sessions WHERE scope=? AND trip_id=?)<24 AND (SELECT COUNT(*) FROM road_atlas_live_sessions WHERE scope=? AND owner_id=?)<8").bind(id,c.scope,c.tripId,c.uid,label,vehicleId,now,expires,now,"[]",c.scope,c.tripId,c.scope,c.uid).run();
 if(res.meta.changes!==1)return reply({error:"Příliš mnoho aktivních sdílení. Ukončete některé vlastní relace."},429);
 return reply({id,expiresAt:expires},201);
}catch{return reply({error:"Sdílení se nepodařilo zahájit."},503)}}
export async function PUT(req:Request){if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);try{
 const c=await context(req);if("error" in c)return c.error;const now=Date.now();const body=await req.json() as any;
 if(typeof body.id!=="string"||!uuid(body.id))return reply({error:"Neplatná relace."},400);
 const row=await c.db.prepare(select+" AND id=? AND owner_id=? AND expires_at>?").bind(c.scope,c.tripId,body.id,c.uid,now).first<Row>();
 if(!row)return reply({error:"Sdílení již není aktivní nebo vám nepatří."},404);
 if(!validPoint(body.point,now,row.created_at))return reply({error:"Neplatný či příliš starý GPS bod."},400);
 const points=JSON.parse(row.points) as LivePoint[],last=points.at(-1);if(last&&(body.point.at<=last.at||now-row.updated_at<7000))return reply({ok:true,skipped:true});
 const p=body.point as LivePoint;const next=appendLive(points,{lat:p.lat,lng:p.lng,accuracy:p.accuracy,at:p.at});
 const result=await c.db.prepare("UPDATE road_atlas_live_sessions SET points=?,updated_at=?,revision=revision+1 WHERE id=? AND scope=? AND trip_id=? AND owner_id=? AND expires_at>? AND revision=?").bind(JSON.stringify(next),now,row.id,c.scope,c.tripId,c.uid,now,row.revision).run();
 return result.meta.changes===1?reply({ok:true}):reply({error:"Relace se změnila nebo skončila."},409);
}catch{return reply({error:"GPS bod se nepodařilo odeslat."},503)}}
export async function DELETE(req:Request){if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);try{
 const c=await context(req);if("error" in c)return c.error;const id=new URL(req.url).searchParams.get("id")||"";if(!uuid(id))return reply({error:"Neplatná relace."},400);
 await c.db.prepare("DELETE FROM road_atlas_live_sessions WHERE id=? AND scope=? AND trip_id=? AND owner_id=?").bind(id,c.scope,c.tripId,c.uid).run();return reply({ok:true});
}catch{return reply({error:"Sdílení se nepodařilo ukončit."},503)}}
