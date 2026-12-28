import {inviteMail,registrationMail,requestReset} from "./mail-worker.mjs";
// Local distribution only. Not included in the hosted Worker.
const OWNER="roadatlas-local-owner",OWNER_EMAIL="local-owner@roadatlas.invalid",COOKIE="roadatlas_session";
const HOUR=3600000,DAY=24*HOUR,encoder=new TextEncoder();
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",...headers}});
const err=(message,status=400)=>json({error:message},status);
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)||[],n=>parseInt(n,16));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async s=>hex(await crypto.subtle.digest("SHA-256",encoder.encode(s)));
const safeEqual=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const passwordOK=p=>typeof p==="string"&&p.length>=12&&p.length<=256;
const tokenOK=t=>typeof t==="string"&&/^[a-f0-9]{64}$/.test(t);
const validEmail=s=>s.length<=254&&/^[^\s@<>(),;:\"\\]+@[^\s@<>(),;:\"\\]+\.[^\s@<>(),;:\"\\]+$/.test(s);
const normalize=s=>typeof s==="string"?s.trim().toLowerCase():"";
async function hashPassword(password,salt){
 const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
 return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:unhex(salt),iterations:600000},key,256));
}
const dbOf=env=>{if(!env.DB)throw Error("DB");return env.DB};
const cookieValue=req=>req.headers.get("cookie")?.split(";").map(v=>v.trim()).find(v=>v.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
const secureCookie=req=>new URL(req.url).protocol==="https:"?"; Secure":"";
const sessionCookie=(t,req)=>COOKIE+"="+t+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+(7*DAY/1000)+secureCookie(req);
const expiredCookie=req=>COOKIE+"=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"+secureCookie(req);
export async function localUser(req,env){
 const t=cookieValue(req);if(!tokenOK(t))return null;
 return await dbOf(env).prepare("SELECT a.id,a.email,a.role,s.token_hash FROM road_atlas_local_sessions s JOIN road_atlas_local_accounts a ON a.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND a.disabled=0").bind(await digest(t),Date.now()).first();
}
async function issue(db,id,req){
 const token=random(),now=Date.now();
 await db.batch([db.prepare("DELETE FROM road_atlas_local_sessions WHERE expires_at<=?").bind(now),db.prepare("INSERT INTO road_atlas_local_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await digest(token),id,now+7*DAY)]);
 return json({ok:true},200,{"Set-Cookie":sessionCookie(token,req)});
}
// Global durable limiter fits the localhost trust boundary; not for Internet hosting.
async function throttle(db,key="login"){
 const now=Date.now(),r=await db.prepare("INSERT INTO road_atlas_local_auth_attempts(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN until<=? THEN 1 ELSE count+1 END,until=CASE WHEN until<=? THEN excluded.until ELSE until END RETURNING count").bind(key,now+5*60000,now,now).first();
 return Number(r.count)<=15;
}
async function body(req){
 if(Number(req.headers.get("content-length"))>8192)throw Error("body");
 const raw=await req.text();if(raw.length>8192)throw Error("body");const b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))throw Error("body");return b;
}
export async function handleLocalAuth(req,env,user){
 const path=new URL(req.url).pathname,db=dbOf(env),now=Date.now();
 try{
  if(req.method==="GET"&&path==="/api/local-auth/status"){
   const owner=await db.prepare("SELECT id FROM road_atlas_local_accounts WHERE id=?").bind(OWNER).first();
   return json({setup:!owner,signedIn:!!user,admin:user?.role==="admin"});
  }
  if(req.method==="GET"&&path==="/api/local-auth/admin"){
   if(user?.role!=="admin")return err("Pouze správce.",403);
   const accounts=(await db.prepare("SELECT id,email,role,disabled,created_at FROM road_atlas_local_accounts ORDER BY created_at LIMIT 501").all()).results;
   const pending=(await db.prepare("SELECT email,expires_at FROM road_atlas_local_invitations WHERE expires_at>? ORDER BY created_at LIMIT 500").bind(now).all()).results;
   return json({accounts,pending});
  }
  if(req.method!=="POST")return err("Metoda není povolena.",405);
  if(!req.headers.get("content-type")?.startsWith("application/json")||req.headers.get("origin")!==new URL(req.url).origin)return err("Neplatný původ požadavku.",403);
  const b=await body(req);
  if(path==="/api/local-auth/setup"){
   if(env.ROADATLAS_LAN_ORIGIN)return err("První nastavení správce je povoleno pouze z lokálního počítače.",403);
   if(await db.prepare("SELECT id FROM road_atlas_local_accounts WHERE id=?").bind(OWNER).first())return err("Správce již existuje.",409);
   if(!passwordOK(b.password))return err("Heslo musí mít 12–256 znaků.");
   if(!await throttle(db))return err("Příliš mnoho pokusů. Počkejte pět minut.",429);
   const salt=random(),hash=await hashPassword(b.password,salt);
   const r=await db.prepare("INSERT INTO road_atlas_local_accounts(id,email,salt,password_hash,role,created_at) VALUES(?,?,?,?,'admin',?) ON CONFLICT DO NOTHING").bind(OWNER,OWNER_EMAIL,salt,hash,now).run();
   if(r.meta.changes!==1)return err("Správce již existuje.",409);
   await db.prepare("DELETE FROM road_atlas_local_auth_attempts WHERE key='login'").run();
   return await issue(db,OWNER,req);
  }
  if(path==="/api/local-auth/login"){
   if(!await throttle(db))return err("Příliš mnoho pokusů. Počkejte pět minut.",429);
   const email=normalize(b.email)==="spravce"?OWNER_EMAIL:normalize(b.email);
   if(typeof b.password!=="string"||b.password.length>256)return err("Neplatné přihlašovací údaje.",401);
   const a=await db.prepare("SELECT id,salt,password_hash,disabled FROM road_atlas_local_accounts WHERE email=?").bind(email).first();
   const hash=await hashPassword(b.password,a?.salt||"00".repeat(32));
   if(!a||a.disabled||!safeEqual(hash,a.password_hash))return err("Neplatné přihlašovací údaje.",401);
   await db.prepare("DELETE FROM road_atlas_local_auth_attempts WHERE key='login'").run();
   return await issue(db,a.id,req);
  }
  if(path==="/api/local-auth/register"){
   if(!await throttle(db))return err("Příliš mnoho pokusů. Počkejte pět minut.",429);
   if(!passwordOK(b.password)||!tokenOK(b.token))return err("Zkontrolujte kód pozvánky a heslo (12–256 znaků).");
   const tokenHash=await digest(b.token),inv=await db.prepare("SELECT email FROM road_atlas_local_invitations WHERE token_hash=? AND expires_at>?").bind(tokenHash,now).first();
   if(!inv)return err("Pozvánka není platná nebo vypršela.",400);
   const id=crypto.randomUUID(),salt=random(),hash=await hashPassword(b.password,salt);
   const results=await db.batch([db.prepare("INSERT INTO road_atlas_local_accounts(id,email,salt,password_hash,role,created_at) SELECT ?,email,?,?,'user',? FROM road_atlas_local_invitations WHERE token_hash=? AND expires_at>? ON CONFLICT DO NOTHING").bind(id,salt,hash,now,tokenHash,Date.now()),db.prepare("DELETE FROM road_atlas_local_invitations WHERE token_hash=? AND EXISTS(SELECT 1 FROM road_atlas_local_accounts WHERE id=?)").bind(tokenHash,id)]);
   if(results[0].meta.changes!==1)return err("Pozvánka již byla použita nebo účet existuje.",409);
   try{await registrationMail(db,env,inv.email,id,Date.now())}catch{/* Registration remains valid even when mail is unavailable. */}
   await db.prepare("DELETE FROM road_atlas_local_auth_attempts WHERE key='login'").run();
   return await issue(db,id,req);
  }
  if(path==="/api/local-auth/forgot"){
   // Identical public response for known and unknown e-mail; independent durable rate limit.
   if(!await throttle(db,"forgot"))return err("Příliš mnoho pokusů. Počkejte pět minut.",429);
   try{await requestReset(db,env,normalize(b.email),now)}catch{/* Do not expose account existence or SMTP configuration. */}
   return json({ok:true});
  }
  if(path==="/api/local-auth/recover"){
   if(!await throttle(db,"recover"))return err("Příliš mnoho pokusů. Počkejte pět minut.",429);
   if(!passwordOK(b.password)||!tokenOK(b.token))return err("Zkontrolujte kód a heslo (12–256 znaků).");
   const ref=await digest(b.token),a=await db.prepare("SELECT a.id FROM roadatlas_mail_resets r JOIN road_atlas_local_accounts a ON a.id=r.user_id WHERE r.token_hash=? AND r.expires_at>? AND a.disabled=0 AND a.role='user'").bind(ref,now).first();
   if(!a)return err("Kód není platný nebo vypršel.");
   const salt=random(),hash=await hashPassword(b.password,salt);
   const result=await db.batch([db.prepare("UPDATE road_atlas_local_accounts SET salt=?,password_hash=? WHERE id=? AND disabled=0 AND EXISTS(SELECT 1 FROM roadatlas_mail_resets WHERE token_hash=? AND user_id=? AND expires_at>?)").bind(salt,hash,a.id,ref,a.id,Date.now()),db.prepare("DELETE FROM road_atlas_local_sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM roadatlas_mail_resets WHERE token_hash=? AND user_id=? AND expires_at>?)").bind(a.id,ref,a.id,Date.now()),db.prepare("DELETE FROM roadatlas_mail_resets WHERE token_hash=?").bind(ref)]);
   if(!result[0].meta.changes)return err("Kód již není platný.");
   await db.prepare("DELETE FROM road_atlas_local_auth_attempts WHERE key='login'").run();
   return await issue(db,a.id,req);
  }
  if(!user)return err("Přihlaste se.",401);
  if(path==="/api/local-auth/logout"){
   await db.prepare("DELETE FROM road_atlas_local_sessions WHERE token_hash=?").bind(user.token_hash).run();
   return json({ok:true},200,{"Set-Cookie":expiredCookie(req)});
  }
  if(path==="/api/local-auth/password"){
   if(!passwordOK(b.password)||typeof b.oldPassword!=="string"||b.oldPassword.length>256)return err("Nové heslo musí mít 12–256 znaků.");
   if(!await throttle(db))return err("Příliš mnoho pokusů. Počkejte pět minut.",429);
   const a=await db.prepare("SELECT salt,password_hash FROM road_atlas_local_accounts WHERE id=?").bind(user.id).first();
   if(!a||!safeEqual(await hashPassword(b.oldPassword,a.salt),a.password_hash))return err("Současné heslo není správné.",403);
   const salt=random(),hash=await hashPassword(b.password,salt);
   const result=await db.batch([db.prepare("UPDATE road_atlas_local_accounts SET salt=?,password_hash=? WHERE id=? AND password_hash=?").bind(salt,hash,user.id,a.password_hash),db.prepare("DELETE FROM road_atlas_local_sessions WHERE user_id=?").bind(user.id),db.prepare("DELETE FROM roadatlas_mail_resets WHERE user_id=?").bind(user.id)]);
   if(result[0].meta.changes!==1)return err("Heslo se mezitím změnilo.",409);
   await db.prepare("DELETE FROM road_atlas_local_auth_attempts WHERE key='login'").run();
   return await issue(db,user.id,req);
  }
  if(user.role!=="admin")return err("Pouze správce.",403);
  if(path==="/api/local-auth/admin"){
   if(b.action==="invite"){
    const email=normalize(b.email);if(!validEmail(email)||email===OWNER_EMAIL)return err("Zadejte platný e-mail.");
    if(await db.prepare("SELECT id FROM road_atlas_local_accounts WHERE email=?").bind(email).first())return err("Účet již existuje.",409);
    const count=await db.prepare("SELECT (SELECT COUNT(*) FROM road_atlas_local_accounts)+(SELECT COUNT(*) FROM road_atlas_local_invitations WHERE expires_at>?) AS n").bind(now).first();
    if(count.n>=500)return err("Dosažen limit účtů a pozvánek.",409);
    const token=random(),tokenHash=await digest(token);
    const mail=await inviteMail(db,env,email,token,tokenHash,now);
    await db.batch([db.prepare("DELETE FROM road_atlas_local_invitations WHERE expires_at<=? OR email=?").bind(now,email),db.prepare("INSERT INTO road_atlas_local_invitations(token_hash,email,expires_at,created_at) VALUES(?,?,?,?)").bind(tokenHash,email,now+7*DAY,now),...(mail?[mail]:[])]);
    return json({token,email,expiresAt:now+7*DAY,mailQueued:!!mail});
   }
   if(b.action==="cancel"){
    await db.prepare("DELETE FROM road_atlas_local_invitations WHERE email=?").bind(normalize(b.email)).run();return json({ok:true});
   }
   if(b.action==="disable"||b.action==="enable"){
    if(typeof b.id!=="string"||b.id===OWNER)return err("Správce nelze zakázat.",403);
    const r=await db.batch([db.prepare("UPDATE road_atlas_local_accounts SET disabled=? WHERE id=? AND role='user'").bind(b.action==="disable"?1:0,b.id),db.prepare("DELETE FROM road_atlas_local_sessions WHERE user_id=?").bind(b.id),db.prepare("DELETE FROM roadatlas_mail_resets WHERE user_id=?").bind(b.id)]);
    return r[0].meta.changes===1?json({ok:true}):err("Účet nenalezen.",404);
   }
   if(b.action==="reset"){
    // One-time password set by administrator, never returned or stored in plaintext.
    if(!passwordOK(b.password)||typeof b.id!=="string"||b.id===OWNER)return err("Zadejte nové heslo (12–256 znaků).");
    const salt=random(),hash=await hashPassword(b.password,salt);
    const r=await db.batch([db.prepare("UPDATE road_atlas_local_accounts SET salt=?,password_hash=? WHERE id=? AND role='user'").bind(salt,hash,b.id),db.prepare("DELETE FROM road_atlas_local_sessions WHERE user_id=?").bind(b.id),db.prepare("DELETE FROM roadatlas_mail_resets WHERE user_id=?").bind(b.id)]);
    return r[0].meta.changes===1?json({ok:true}):err("Účet nenalezen.",404);
   }
  }
  return err("Neznámá operace.",404);
 }catch{return err("Operaci nelze dokončit. Zkontrolujte údaje a zkuste znovu.",400)}
}
export function localLoginPage(lanHttp=false){
 const html=`<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RoadAtlas – přihlášení</title><style>body{margin:0;background:#f2f5f4;color:#173b3a;font:16px system-ui;min-height:100vh;display:grid;place-items:center;padding:16px;box-sizing:border-box}main{background:white;border:1px solid #dce5e2;border-radius:20px;padding:28px;width:min(420px,100%);box-sizing:border-box;box-shadow:0 12px 50px #173b3a12}h1{margin:0;font-size:30px}h2{font-size:21px}p{color:#576866;line-height:1.55}label{display:block;margin:14px 0;font-weight:600}input{display:block;margin-top:6px;border:1px solid #bacbc5;border-radius:8px;padding:12px;width:100%;box-sizing:border-box;font:inherit}button{background:#17665b;border:0;border-radius:8px;color:white;font:inherit;font-weight:600;padding:12px 18px;cursor:pointer;width:100%;margin-top:8px}button.secondary{background:#e8f1ee;color:#17665b}button:disabled{opacity:.5}#message{color:#a0402a;min-height:1.2em;overflow-wrap:anywhere}small{color:#576866} [hidden]{display:none!important}</style></head><body><main><h1>RoadAtlas</h1><p>Lokální cestovní atlas</p>${lanHttp?'<p style="background:#fff3dc;padding:10px;border-radius:8px;color:#7a4918">Dočasný LAN režim HTTP: heslo, relace ani fotografie nejsou šifrované. Používejte pouze důvěryhodnou místní síť.</p>':""}<h2 id="heading">Přihlášení</h2><p id="description"></p><form id="form"><label id="email-label">E-mail nebo spravce<input id="email" name="email" autocomplete="username"></label><label id="token-label" hidden>Kód pozvánky<input id="token" name="token" autocomplete="off"></label><label>Heslo<input id="password" name="password" type="password" autocomplete="current-password" required maxlength="256"></label><label id="confirm-label" hidden>Potvrdit heslo<input id="confirm-password" type="password" maxlength="256" autocomplete="new-password"></label><button id="submit" type="submit">Přihlásit se</button></form><button id="toggle" type="button" class="secondary">Mám pozvánku</button><button id="recover-toggle" type="button" class="secondary">Zapomenuté heslo</button><section id="recovery" hidden><h2>Obnovení hesla</h2><form id="forgot-form"><label>E-mail účtu<input id="forgot-email" type="email" required autocomplete="email"></label><button>Vyžádat kód e-mailem</button></form><form id="recover-form"><label>Kód z e-mailu<input id="recover-code" required autocomplete="off"></label><label>Nové heslo (min. 12 znaků)<input id="recover-password" type="password" minlength="12" maxlength="256" required autocomplete="new-password"></label><button>Obnovit heslo</button></form><small>E-mailový reset je pouze pro běžné účty, nikoli pro správce spravce.</small></section><p id="message" role="status"></p><small>Účty jsou místní, nezávislé na ChatGPT. Používejte oddělené profily prohlížeče, pokud počítač sdílíte.</small></main><script>
const $=id=>document.getElementById(id);let mode="login",setup=false;
function render(){const reg=mode==="register";$("heading").textContent=setup?"První spuštění – založení správce":reg?"Registrace s pozvánkou":"Přihlášení";$("description").textContent=setup?"Zvolte heslo správce (alespoň 12 znaků). Vaše stávající výlety zůstanou v jeho soukromém atlasu. Přihlašovací jméno: spravce.":reg?"Vložte jednorázový kód od správce a zvolte heslo.":"Přihlaste se ke svému místnímu účtu.";$("email-label").hidden=setup||reg;$("token-label").hidden=!reg;$("toggle").hidden=setup;$("toggle").textContent=reg?"Zpět k přihlášení":"Mám pozvánku";$("submit").textContent=setup?"Založit správce":reg?"Registrovat se":"Přihlásit se";$("password").autocomplete=setup||reg?"new-password":"current-password";$("password").minLength=setup||reg?12:0;$("confirm-label").hidden=!setup&&!reg;$("confirm-password").required=setup||reg;$("email").required=!setup&&!reg;$("token").required=reg;}
$("toggle").onclick=()=>{mode=mode==="login"?"register":"login";$("message").textContent="";render()};
$("form").onsubmit=async e=>{e.preventDefault();if((setup||mode==="register")&&$("password").value!==$("confirm-password").value){$("message").textContent="Hesla nesouhlasí.";return}$("submit").disabled=true;$("message").textContent="Ověřuji…";try{const r=await fetch("/api/local-auth/"+(setup?"setup":mode),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:$("email").value,token:$("token").value.trim(),password:$("password").value})});const j=await r.json();if(!r.ok)throw Error(j.error);try{localStorage.setItem("roadatlas-local-session-change",String(Date.now()))}catch{};location.replace("/")}catch(e){$("message").textContent=e.message;$("submit").disabled=false}};
$("recover-toggle").onclick=()=>{$("recovery").hidden=!$("recovery").hidden};
async function recovery(path,data){const r=await fetch("/api/local-auth/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error);return j}
$("forgot-form").onsubmit=async e=>{e.preventDefault();try{await recovery("forgot",{email:$("forgot-email").value});$("message").textContent="Pokud účet existuje a odesílání je aktivní, zařadili jsme kód do fronty."}catch(e){$("message").textContent=e.message}};
$("recover-form").onsubmit=async e=>{e.preventDefault();try{await recovery("recover",{token:$("recover-code").value.trim(),password:$("recover-password").value});try{localStorage.setItem("roadatlas-local-session-change",String(Date.now()))}catch{};location.replace("/")}catch(e){$("message").textContent=e.message}};
fetch("/api/local-auth/status",{cache:"no-store"}).then(r=>r.json()).then(j=>{if(j.signedIn){location.replace("/");return}setup=j.setup;$("recover-toggle").hidden=setup;if(location.hash==="#register"&&!setup)mode="register";render()}).catch(()=>{$("message").textContent="Server není dostupný."});render();
</script></body></html>`;
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'","X-Content-Type-Options":"nosniff"}});
}
