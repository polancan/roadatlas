import {env} from "cloudflare:workers";
import {access,reply,sameOrigin} from "../../../workspace-server";
import {fromRow,type ProfileRow} from "../../../features/accounts/server";
import {sharedContact} from "../../../features/accounts/model";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 if(!sameOrigin(req))return reply({error:"Nepovolený požadavek."},403);
 try{const a=await access(req);if("error" in a)return a.error;
 const own=await env.DB!.prepare("SELECT * FROM road_atlas_account_profiles WHERE user_id=?").bind(a.user.userId).first<ProfileRow>();
 // Only registered, consenting accounts bound to this specific group are visible.
 const rows=a.workspace.id==="mine"?[]:(await env.DB!.prepare("SELECT DISTINCT p.* FROM road_atlas_account_profiles p JOIN road_atlas_workspaces w ON w.id=? WHERE p.share_contact=1 AND p.user_id<>? AND (p.user_id=w.owner_id OR EXISTS (SELECT 1 FROM road_atlas_members m WHERE m.workspace_id=w.id AND m.user_id=p.user_id AND m.role IN ('editor','viewer'))) ORDER BY p.name LIMIT 500").bind(a.workspace.id,a.user.userId).all<ProfileRow>()).results;
 return reply({own:own?{id:own.user_id,name:own.name,contact:fromRow(own).contact}:null,members:rows.map(r=>({id:r.user_id,name:r.name,contact:sharedContact(fromRow(r).contact)}))});
 }catch{return reply({error:"Kontakty se nepodařilo načíst."},503)}
}
