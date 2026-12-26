import nodemailer from "nodemailer";
import {DAY,dayString,emailOK,hash,loadSettings,queueStatement,reminderCandidates,unseal} from "./mail-core.mjs";
const OWNER="roadatlas-local-owner";
const safeError=e=>e?.code==="EAUTH"?"SMTP odmítl přihlášení":e?.code==="ECONNECTION"||e?.code==="ETIMEDOUT"?"SMTP připojení nedostupné":e?.code==="ETLS"?"Chyba ověření TLS":Number.isInteger(e?.responseCode)?"SMTP odpověď "+e.responseCode:"Odeslání selhalo";
export function smtpTransport(c){
 return nodemailer.createTransport({host:c.host,port:c.port,secure:c.security==="tls",requireTLS:c.security==="starttls",auth:{user:c.username,pass:c.password},tls:{minVersion:"TLSv1.2",rejectUnauthorized:true},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:20000,logger:false,debug:false,disableFileAccess:true,disableUrlAccess:true});
}
async function scopeAccess(db,user,scope){
 if(scope===(user===OWNER?"personal":"user:"+user))return {owner:true};
 if(!scope.startsWith("group:"))return null;
 const w=await db.prepare("SELECT owner_id FROM road_atlas_workspaces WHERE id=?").bind(scope.slice(6)).first();
 if(!w)return null;if(w.owner_id===user)return {owner:true};
 const m=await db.prepare("SELECT user_id FROM road_atlas_members WHERE workspace_id=? AND user_id=? AND role IN ('editor','viewer')").bind(scope.slice(6),user).first();
 return m?{owner:false}:null;
}
async function preference(db,id){
 const p=await db.prepare("SELECT a.id,a.email,p.owner_email FROM road_atlas_local_accounts a JOIN roadatlas_mail_preferences p ON p.user_id=a.id WHERE a.id=? AND a.disabled=0 AND p.reminders=1").bind(id).first();
 if(!p)return null;
 const recipient=p.id===OWNER?p.owner_email:p.email;
 return emailOK(recipient)?recipient:null;
}
export async function scheduleReminders(db,key,now=Date.now()){
 const users=(await db.prepare("SELECT a.id,a.email,p.owner_email FROM road_atlas_local_accounts a JOIN roadatlas_mail_preferences p ON p.user_id=a.id WHERE a.disabled=0 AND p.reminders=1 LIMIT 500").all()).results;
 for(const u of users){
  const recipient=u.id===OWNER?u.owner_email:u.email;if(!emailOK(recipient))continue;
  const scopes=[{scope:u.id===OWNER?"personal":"user:"+u.id,owner:true}];
  const groups=(await db.prepare("SELECT DISTINCT w.id,w.owner_id FROM road_atlas_workspaces w LEFT JOIN road_atlas_members m ON m.workspace_id=w.id AND m.user_id=? AND m.role IN ('editor','viewer') WHERE w.owner_id=? OR m.user_id=?").bind(u.id,u.id,u.id).all()).results;
  for(const g of groups)scopes.push({scope:"group:"+g.id,owner:g.owner_id===u.id});
  for(const {scope,owner} of scopes){
   const row=await db.prepare("SELECT data FROM travel_state WHERE id=?").bind(scope).first();if(!row)continue;
   let events;try{events=reminderCandidates(JSON.parse(row.data),scope,u.id,owner,dayString(now))}catch{continue}
   for(const event of events.slice(0,200)){
    const eventKey="reminder:"+await hash(JSON.stringify([u.id,scope,event.ref]));
    if(await db.prepare("SELECT id FROM roadatlas_mail_queue WHERE event_key=?").bind(eventKey).first())continue;
    await (await queueStatement(db,key,{...event,eventKey,userId:u.id,scope,recipient,now})).run();
   }
  }
 }
}
async function stillAllowed(db,row,now){
 if(row.kind==="invite")return !!await db.prepare("SELECT token_hash FROM road_atlas_local_invitations WHERE token_hash=? AND email=? AND expires_at>?").bind(row.ref,row.recipient,now).first();
 if(row.kind==="reset")return !!await db.prepare("SELECT r.token_hash FROM roadatlas_mail_resets r JOIN road_atlas_local_accounts a ON a.id=r.user_id WHERE r.token_hash=? AND r.expires_at>? AND a.email=? AND a.disabled=0").bind(row.ref,now,row.recipient).first();
 if(row.kind==="registration")return !!await db.prepare("SELECT id FROM road_atlas_local_accounts WHERE id=? AND email=? AND disabled=0").bind(row.user_id,row.recipient).first();
 if(row.kind==="test")return true;
 if(row.kind!=="reminder"||await preference(db,row.user_id)!==row.recipient)return false;
 const a=await scopeAccess(db,row.user_id,row.scope);if(!a)return false;
 const state=await db.prepare("SELECT data FROM travel_state WHERE id=?").bind(row.scope).first();
 try{return !!state&&reminderCandidates(JSON.parse(state.data),row.scope,row.user_id,a.owner,dayString(now)).some(e=>e.ref===row.ref)}catch{return false}
}
export async function recoverQueue(db){
 // A crash after the SMTP final acknowledgement is ambiguous. Never automatically resend it.
 await db.prepare("UPDATE roadatlas_mail_queue SET status='uncertain',error='Předchozí odeslání přerušeno; ověřte doručení.' WHERE status='sending'").run();
}
export async function deliverOne(db,key,{now=Date.now(),transportFactory=smtpTransport}={}){
 await db.prepare("UPDATE roadatlas_mail_queue SET status='expired',payload='',error='Vypršela platnost' WHERE expires_at<=? AND status IN ('queued','failed','uncertain')").bind(now).run();
 await db.prepare("DELETE FROM roadatlas_mail_resets WHERE expires_at<=?").bind(now).run();
 const c=await loadSettings(db,key);if(!c.enabled)return false;
 const quota=await db.prepare("SELECT COUNT(*) AS n FROM roadatlas_mail_queue WHERE sent_at>? OR (status='uncertain' AND next_at>?)").bind(now-DAY,now-DAY).first();
 if(Number(quota.n)>=c.dailyLimit)return false;
 const row=await db.prepare("SELECT * FROM roadatlas_mail_queue WHERE status='queued' AND next_at<=? AND expires_at>? ORDER BY CASE WHEN kind IN ('invite','registration','reset','test') THEN 0 ELSE 1 END,created_at LIMIT 1").bind(now,now).first();
 if(!row)return false;
 if(!await stillAllowed(db,row,now)){await db.prepare("UPDATE roadatlas_mail_queue SET status='cancelled',payload='',error='Událost již není platná' WHERE id=? AND status='queued'").bind(row.id).run();return true}
 const claim=await db.prepare("UPDATE roadatlas_mail_queue SET status='sending',attempts=attempts+1,next_at=? WHERE id=? AND status='queued'").bind(now,row.id).run();
 if(!claim.meta.changes)return false;
 let transport, smtpAccepted=false;
 try{
  const p=await unseal(row.payload,key);
  transport=transportFactory(c);
  const t=c.templates?.[row.kind];
  const info=await transport.sendMail({from:{name:c.name,address:c.from},to:row.recipient,subject:t?.subject||p.subject,text:(t?.intro?t.intro+"\n\n":"")+p.body+(c.footer?"\n\n"+c.footer:""),messageId:"<"+row.id+"@roadatlas.local>",disableFileAccess:true,disableUrlAccess:true});
  if(!info.accepted?.length)throw Object.assign(Error("SMTP rejected"),{responseCode:550});
  smtpAccepted=true;
  await db.prepare("UPDATE roadatlas_mail_queue SET status='sent',sent_at=?,payload='',error='' WHERE id=?").bind(Date.now(),row.id).run();
 }catch(e){
  const attempts=row.attempts+1,code=Number(e?.responseCode),next=now+Math.min(3600000,60000*2**(attempts-1));
  // A disconnect after DATA may mean delivery happened. Require human verification.
  const ambiguous=smtpAccepted||["DATA","."].includes(e?.command)&&!Number.isInteger(code);
  const failed=attempts>=5||code>=500||e?.code==="EAUTH"||next>=row.expires_at;
  await db.prepare("UPDATE roadatlas_mail_queue SET status=?,next_at=?,error=? WHERE id=?").bind(ambiguous?"uncertain":failed?"failed":"queued",next,ambiguous?"Doručení nelze potvrdit; ověřte schránku.":safeError(e),row.id).run();
 }finally{transport?.close?.()}
 return true;
}
export function startMailRunner(db,key){
 let stopped=false,active=Promise.resolve(),timer,lastScan=0;
 const tick=()=>{active=(async()=>{
  try{
   const now=Date.now();if(now-lastScan>=60000){const c=await loadSettings(db,key);if(c.enabled)await scheduleReminders(db,key,now);lastScan=now}
   await deliverOne(db,key);
   // Remove old history only after its event can no longer be valid.
   await db.prepare("DELETE FROM roadatlas_mail_queue WHERE expires_at<? AND status IN ('sent','cancelled','expired','failed','uncertain')").bind(now-90*DAY).run();
  }catch{console.error("RoadAtlas: zpracování e-mailové fronty selhalo; zkontrolujte lokální konfiguraci.")}
 })().finally(()=>{if(!stopped)timer=setTimeout(tick,5000)})};
 tick();return async()=>{stopped=true;clearTimeout(timer);await active};
}
