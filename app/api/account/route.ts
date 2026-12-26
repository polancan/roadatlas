import {env} from "cloudflare:workers";
import {identity,reply,sameOrigin} from "../../workspace-server";
import {cleanProfile,blankProfile,type Profile} from "../../features/accounts/model";
export const dynamic="force-dynamic";
import {fromRow,type ProfileRow} from "../../features/accounts/server";
export async function GET(req:Request){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{const u=await identity();if(!u)return reply({error:"Přihlaste se."},401);const expected=req.headers.get("x-roadatlas-account");if(expected&&expected!==u.userId)return reply({error:"Účet se změnil. Obnovte stránku."},409);
 const r=await env.DB!.prepare("SELECT * FROM road_atlas_account_profiles WHERE user_id=?").bind(u.userId).first<ProfileRow>();
 return reply({registered:!!r,profile:r?fromRow(r):blankProfile(u.fullName||u.displayName),loginEmail:u.email,local:env.ROADATLAS_LOCAL_AUTH==="1"});}
 catch{return reply({error:"Profil se nepodařilo načíst."},503)}
}
export async function PUT(req:Request){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{const u=await identity();if(!u)return reply({error:"Přihlaste se."},401);const expected=req.headers.get("x-roadatlas-account");if(expected&&expected!==u.userId)return reply({error:"Účet se změnil. Obnovte stránku."},409);
 if(Number(req.headers.get("content-length"))>8192)return reply({error:"Příliš velký profil."},413);
 let p:Profile;try{const raw=await req.text();if(raw.length>8192)return reply({error:"Příliš velký profil."},413);p=cleanProfile(JSON.parse(raw))}catch(e){return reply({error:e instanceof Error?e.message:"Neplatné údaje."},400)}
 const c=p.contact,now=Date.now(),rev=p.revision+1;
 const result=p.revision===0?await env.DB!.prepare("INSERT INTO road_atlas_account_profiles (user_id,name,phone,address,contact_email,emergency_name,emergency_phone,share_contact,revision,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING").bind(u.userId,p.name,c.phone,c.address,c.email,c.emergencyName,c.emergencyPhone,+p.shareContact,rev,now).run():
 await env.DB!.prepare("UPDATE road_atlas_account_profiles SET name=?,phone=?,address=?,contact_email=?,emergency_name=?,emergency_phone=?,share_contact=?,revision=?,updated_at=? WHERE user_id=? AND revision=?").bind(p.name,c.phone,c.address,c.email,c.emergencyName,c.emergencyPhone,+p.shareContact,rev,now,u.userId,p.revision).run();
 if(result.meta.changes!==1)return reply({error:"Profil se mezitím změnil. Obnovte jeho aktuální verzi."},409);
 return reply({registered:true,profile:{...p,revision:rev}});
 }catch{return reply({error:"Profil se nepodařilo uložit."},503)}
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{const u=await identity();if(!u)return reply({error:"Přihlaste se."},401);const expected=req.headers.get("x-roadatlas-account");if(expected&&expected!==u.userId)return reply({error:"Účet se změnil. Obnovte stránku."},409);
 const rev=Number(new URL(req.url).searchParams.get("revision"));if(!Number.isSafeInteger(rev)||rev<1)return reply({error:"Neplatná revize."},400);
 const r=await env.DB!.prepare("DELETE FROM road_atlas_account_profiles WHERE user_id=? AND revision=?").bind(u.userId,rev).run();
 return r.meta.changes===1?reply({ok:true}):reply({error:"Profil se mezitím změnil."},409);
 }catch{return reply({error:"Profil se nepodařilo odstranit."},503)}
}
