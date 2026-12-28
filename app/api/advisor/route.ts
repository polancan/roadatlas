import {env} from "cloudflare:workers";
import {access,reply,sameOrigin} from "../../workspace-server";
import {createContext,contextSchema,validateProposal} from "../../features/advisor/model";
import {analyze,providerConfig} from "../../features/advisor/provider";
import type {Trip} from "../../model";
export const dynamic="force-dynamic";
async function savedTrip(scope:string,id:string):Promise<Trip|null>{
 if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return null;
 const row=await env.DB?.prepare("SELECT data FROM travel_state WHERE id=?").bind(scope).first<{data:string}>();
 const state=row?JSON.parse(row.data):{trips:[]};return state.trips.find((t:Trip)=>t.id===id)||null;
}
const canAnalyze=(a:{user:{legacyOwner:boolean};workspace:{role:string}})=>env.ROADATLAS_LOCAL_AUTH==="1"&&a.user.legacyOwner&&a.workspace.role!=="viewer"&&!!env.ROADATLAS_AI_FETCH&&!!providerConfig(env);
export async function GET(req:Request){
 if(!sameOrigin(req))return reply({error:"Forbidden"},403);try{
 const a=await access(req);if("error" in a)return a.error;
 const url=new URL(req.url),t=await savedTrip(a.workspace.scope,url.searchParams.get("trip")||"");if(!t)return reply({error:"Trip not found"},404);
 const lang=url.searchParams.get("lang"),context=createContext(t,lang==="en"||lang==="de"?lang:"cs");
 return reply({context,providerEnabled:canAnalyze(a)});
 }catch{return reply({error:"Unable to read plan"},503)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:"Forbidden"},403);
 try{
 const a=await access(req);if("error" in a)return a.error;
 if(Number(req.headers.get("content-length"))>150000)return reply({error:"Request too large"},413);
 const raw=await req.text();if(raw.length>150000)return reply({error:"Request too large"},413);
 const b=JSON.parse(raw);if(!["validate","analyze"].includes(b.action)||typeof b.trip!=="string")return reply({error:"Invalid request"},400);
 const t=await savedTrip(a.workspace.scope,b.trip);if(!t)return reply({error:"Trip not found"},404);
 const c=contextSchema.parse(b.context),base=createContext(t,c.language);
 if(c.planToken!==base.planToken)return reply({error:"Plan has changed. Reload and export again."},409);
 // Use server-side plan only, never accept substituted coordinates/dates/stops.
 const context={...base,variants:c.variants,points:c.points.filter(p=>p.leg<t.stops.length-1&&!base.manualFerries.includes(p.leg)),weatherOptions:c.weatherOptions,weatherFetchedAt:c.weatherFetchedAt};
 if(b.action==="validate")return reply({proposal:validateProposal(b.proposal,context)});
 if(!canAnalyze(a))return reply({error:"AI provider is disabled or restricted to the local administrator"},403);
 // Only a deliberate, authorized request can send the minimized bundle.
 if(b.consent!==true)return reply({error:"Explicit consent is required"},400);
 try{return reply({proposal:await analyze(context,providerConfig(env)!,((_input,init)=>{const {cache:_cache,...request}=init||{};return env.ROADATLAS_AI_FETCH!.fetch("http://ai.internal/chat/completions",{...request,redirect:"manual"})}) as typeof fetch)})}catch{return reply({error:"AI provider failed or returned an invalid proposal. No trip data was changed."},502)}
 }catch{return reply({error:"Invalid context or proposal"},400)}
}
