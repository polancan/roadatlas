import {env} from "cloudflare:workers";
import {getChatGPTUser} from "./chatgpt-auth";
import {getDb} from "@/db";
import {workspaces,workspaceMembers} from "@/db/schema";
import {eq,and,isNull} from "drizzle-orm";
import type {Role,Workspace} from "./workspace-model";
export const noStore={"Cache-Control":"private, no-store"};
export const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:noStore});
export const normEmail=(v:unknown)=>typeof v==="string"?v.trim().toLowerCase():"";
export const validEmail=(v:string)=>v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const uuid=(v:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export async function identity(){
 const native=await getChatGPTUser();
 // Development only, compiled out in the production Worker.
 const user=native||(import.meta.env.DEV?{userId:"local-test-owner",email:"owner@roadatlas.test",displayName:"Lokální test",fullName:null}:null);
 if(!user)return null;
 const email=normEmail(user.email),legacyOwner=(env.ROADATLAS_LOCAL_AUTH==="1"?user.userId==="roadatlas-local-owner":Boolean(email&&normEmail(env.ROADATLAS_OWNER_EMAIL)===email))||(import.meta.env.DEV&& !native);
 return {...user,email,legacyOwner,personalScope:legacyOwner?"personal":"user:"+user.userId};
}
export type User=NonNullable<Awaited<ReturnType<typeof identity>>>;
export async function claimMemberships(user:User){
 // Email is trusted platform identity, not a requester-supplied field. Never reassign a claimed membership.
 await getDb().update(workspaceMembers).set({userId:user.userId}).where(and(eq(workspaceMembers.email,user.email),isNull(workspaceMembers.userId)));
}

export async function authorize(user:User,id:string):Promise<(Workspace&{scope:string})|null>{
 if(id==="mine"||id===user.personalScope)return {id:"mine",scope:user.personalScope,name:"Můj soukromý atlas",role:"owner"};
 if(!id.startsWith("group:")&&!uuid(id))return null;
 const key=id.startsWith("group:")?id.slice(6):id;
 if(!uuid(key))return null;
 const [w]=await getDb().select().from(workspaces).where(eq(workspaces.id,key));
 if(!w)return null;
 let role:Role;
 if(w.ownerId===user.userId)role="owner";else{
  let [m]=await getDb().select().from(workspaceMembers).where(and(eq(workspaceMembers.workspaceId,key),eq(workspaceMembers.userId,user.userId)));
  if(!m){
   const [pending]=await getDb().select().from(workspaceMembers).where(and(eq(workspaceMembers.workspaceId,key),eq(workspaceMembers.email,user.email),isNull(workspaceMembers.userId)));
   if(!pending)return null;
   await getDb().update(workspaceMembers).set({userId:user.userId}).where(and(eq(workspaceMembers.id,pending.id),isNull(workspaceMembers.userId)));
   [m]=await getDb().select().from(workspaceMembers).where(and(eq(workspaceMembers.id,pending.id),eq(workspaceMembers.userId,user.userId)));
  }
  if(!m||(m.role!=="editor"&&m.role!=="viewer"))return null;role=m.role;
 }
 return {id:key,scope:"group:"+key,name:w.name,role};
}
export async function access(req:Request,write=false){
 const user=await identity();if(!user)return {error:reply({error:"Přihlaste se do RoadAtlasu."},401)} as const;
 const expected=req.headers.get("x-roadatlas-account");if(expected&&expected!==user.userId)return {error:reply({error:"Přihlášený účet se změnil. Obnovte stránku."},409)} as const;
 const w=await authorize(user,new URL(req.url).searchParams.get("workspace")||"mine");
 if(!w||write&&w.role==="viewer")return {error:reply({error:"Do tohoto prostoru nemáte oprávnění."},403)} as const;
 return {user,workspace:w} as const;
}
export function sameOrigin(req:Request){const origin=req.headers.get("origin");return (!origin||origin===new URL(req.url).origin)&&req.headers.get("sec-fetch-site")!=="cross-site"}
