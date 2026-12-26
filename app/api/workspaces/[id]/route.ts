import {identity,authorize,reply,normEmail,validEmail,sameOrigin,uuid} from "../../../workspace-server";
import {getDb} from "@/db";
import {workspaceMembers} from "@/db/schema";
import {eq,and} from "drizzle-orm";
type Ctx={params:Promise<{id:string}>};
async function owner(ctx:Ctx){const {id}=await ctx.params;const user=await identity();if(!user||!uuid(id))return null;const w=await authorize(user,id);return w?.role==="owner"?{user,w}:null}
export const dynamic="force-dynamic";
export async function GET(_req:Request,ctx:Ctx){
 try{const a=await owner(ctx);if(!a)return reply({error:"Pouze správce prostoru."},403);
 const members=await getDb().select({email:workspaceMembers.email,role:workspaceMembers.role,userId:workspaceMembers.userId}).from(workspaceMembers).where(eq(workspaceMembers.workspaceId,a.w.id));return reply({members});
 }catch{return reply({error:"Nešlo načíst členy."},503)}
}
export async function POST(req:Request,ctx:Ctx){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{const a=await owner(ctx);if(!a)return reply({error:"Pouze správce prostoru."},403);
 const b:any=await req.json(),email=normEmail(b.email);
 if(!validEmail(email)||email===a.user.email)return reply({error:"Zadejte platný e-mail jiného uživatele."},400);
 if(b.action==="remove"){await getDb().delete(workspaceMembers).where(and(eq(workspaceMembers.workspaceId,a.w.id),eq(workspaceMembers.email,email)));return reply({ok:true})}
 if(b.role!=="editor"&&b.role!=="viewer")return reply({error:"Neplatná role."},400);
 const id=a.w.id+":"+email;await getDb().insert(workspaceMembers).values({id,workspaceId:a.w.id,email,role:b.role,createdAt:Date.now()}).onConflictDoUpdate({target:workspaceMembers.id,set:{role:b.role}});return reply({ok:true})
 }catch{return reply({error:"Změnu člena se nepodařilo uložit."},503)}
}
