import {DAY,hash,randomToken,emailOK,loadSettings,publicSettings,cleanSettings,seal,queueStatement} from "./mail-core.mjs";
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const err=(m,s=400)=>json({error:m},s);
export async function inviteMail(db,env,email,token,tokenHash,now){
 if(!env.ROADATLAS_MAIL_KEY)return null;
 const c=await loadSettings(db,env.ROADATLAS_MAIL_KEY);
 if(!c.enabled||!c.autoInvites||!emailOK(email))return null;
 return queueStatement(db,env.ROADATLAS_MAIL_KEY,{kind:"invite",recipient:email,eventKey:"invite:"+tokenHash,ref:tokenHash,subject:"RoadAtlas: pozvánka k registraci",body:"Byli jste pozváni do RoadAtlasu.\n\nJednorázový registrační kód (platnost 7 dní):\n"+token+"\n\nNa počítači s RoadAtlasem vyberte Mám pozvánku a vložte tento kód. Nepředávejte jej dál.",expiresAt:now+7*DAY,now});
}
export async function registrationMail(db,env,email,userId,now){
 const key=env.ROADATLAS_MAIL_KEY;if(!key||!emailOK(email))return;
 const c=await loadSettings(db,key);if(!c.enabled||!c.autoInvites)return;
 await (await queueStatement(db,key,{kind:"registration",recipient:email,userId,eventKey:"registration:"+userId,subject:"RoadAtlas: registrace dokončena",body:"Váš místní účet v RoadAtlasu byl vytvořen. Přihlaste se na počítači, kde je RoadAtlas spuštěn. Heslo nikomu neposílejte.",expiresAt:now+DAY,now})).run();
}
// Recovery uses the immutable account e-mail, not the editable contact card.
export async function requestReset(db,env,email,now){
 const key=env.ROADATLAS_MAIL_KEY;if(!key||!emailOK(email))return;
 const c=await loadSettings(db,key);if(!c.enabled)return;
 const a=await db.prepare("SELECT id,email FROM road_atlas_local_accounts WHERE email=? AND role='user' AND disabled=0").bind(email).first();if(!a)return;
 const prev=await db.prepare("SELECT created_at FROM roadatlas_mail_resets WHERE user_id=?").bind(a.id).first();
 if(prev&&prev.created_at>now-300000)return;
 const token=randomToken(),ref=await hash(token),expiry=now+30*60000;
 const q=await queueStatement(db,key,{kind:"reset",recipient:a.email,userId:a.id,eventKey:"reset:"+ref,ref,subject:"RoadAtlas: obnovení hesla",body:"Na váš účet byl vyžádán reset hesla.\n\nJednorázový kód (30 minut):\n"+token+"\n\nNa počítači s RoadAtlasem vyberte Obnovit heslo. Pokud jste o reset nepožádali, zprávu ignorujte.",expiresAt:expiry,now});
 await db.batch([db.prepare("DELETE FROM roadatlas_mail_resets WHERE user_id=? OR expires_at<=?").bind(a.id,now),db.prepare("INSERT INTO roadatlas_mail_resets(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)").bind(ref,a.id,expiry,now),q]);
}
export async function handleMail(req,env,user){
 const path=new URL(req.url).pathname,db=env.DB,key=env.ROADATLAS_MAIL_KEY;
 if(!user)return err("Přihlaste se.",401);
 if(!key)return err("E-mailový modul je dostupný jen v místní instalaci.",404);
 try{
  const c=await loadSettings(db,key),admin=user.role==="admin";
  if(path==="/api/local-mail/preferences"){
   const old=await db.prepare("SELECT reminders,owner_email FROM roadatlas_mail_preferences WHERE user_id=?").bind(user.id).first();
   if(req.method==="GET")return json({reminders:old?.reminders===1,email:admin?old?.owner_email||"":user.email,admin,available:c.enabled});
  }
  if(req.method==="GET"&&path==="/api/local-mail/admin"){
   if(!admin)return err("Pouze správce.",403);
   const rows=(await db.prepare("SELECT id,kind,recipient,status,attempts,created_at,sent_at,expires_at,error FROM roadatlas_mail_queue ORDER BY created_at DESC LIMIT 100").all()).results;
   return json({settings:publicSettings(c),rows});
  }
  if(req.method!=="POST")return err("Metoda není povolena.",405);
  if(req.headers.get("origin")!==new URL(req.url).origin||!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>8192)return err("Neplatný požadavek.",403);
  const raw=await req.text();if(raw.length>8192)return err("Příliš velký požadavek.",413);
  const b=JSON.parse(raw),now=Date.now();
  if(path==="/api/local-mail/preferences"){
   const email=admin?String(b.email||"").trim():"";
   if(admin&&(email&&!emailOK(email)||b.reminders===true&&!email))return err("Zadejte platnou vlastní adresu.");
   await db.prepare("INSERT INTO roadatlas_mail_preferences(user_id,reminders,owner_email) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET reminders=excluded.reminders,owner_email=excluded.owner_email").bind(user.id,b.reminders===true?1:0,email).run();
   return json({ok:true});
  }
  if(!admin)return err("Pouze správce.",403);
  if(path!=="/api/local-mail/admin")return err("Neznámá operace.",404);
  if(b.action==="save"){
   const next=cleanSettings(b.settings,c);
   await db.prepare("INSERT INTO roadatlas_mail_settings(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").bind(await seal(next,key)).run();
   return json({ok:true,settings:publicSettings(next)});
  }
  if(b.action==="clear"){
   if(c.enabled)return err("Nejdříve vypněte SMTP.");
   await db.prepare("DELETE FROM roadatlas_mail_settings WHERE id=1").run();return json({ok:true});
  }
  if(b.action==="test"){
   if(!c.enabled||!emailOK(b.recipient))return err("Zapněte SMTP a zadejte platného příjemce.");
   const recent=await db.prepare("SELECT COUNT(*) AS n FROM roadatlas_mail_queue WHERE kind='test' AND created_at>?").bind(now-60000).first();
   if(Number(recent.n)>=3)return err("Počkejte minutu.",429);
   await (await queueStatement(db,key,{kind:"test",recipient:b.recipient,subject:"RoadAtlas: test SMTP",body:"Testovací zpráva z místního RoadAtlasu. Pokud ji čtete, poštovní server zprávu doručil.",eventKey:"test:"+crypto.randomUUID(),expiresAt:now+DAY,now})).run();
   return json({ok:true});
  }
  if(b.action==="cancel"){
   await db.prepare("UPDATE roadatlas_mail_queue SET status='cancelled',payload='',error='' WHERE id=? AND status IN ('queued','failed','uncertain')").bind(String(b.id)).run();return json({ok:true});
  }
  if(b.action==="retry"){
   const r=await db.prepare("UPDATE roadatlas_mail_queue SET status='queued',next_at=?,error='',attempts=0 WHERE id=? AND status IN ('failed','uncertain') AND expires_at>? AND payload<>''").bind(now,String(b.id),now).run();
   return r.meta.changes?json({ok:true}):err("Zprávu již nelze opakovat.");
  }
  return err("Neznámá operace.",404);
 }catch(e){return err(e?.message==="Zkontrolujte SMTP údaje, šifrování a denní limit."?e.message:"Operaci nelze dokončit. Zkontrolujte nastavení.")}
}
