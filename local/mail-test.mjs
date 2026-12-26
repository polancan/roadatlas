import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {createServer} from "node:net";
import {createServer as tlsServer} from "node:tls";
import {spawn,execFileSync} from "node:child_process";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import {Miniflare} from "miniflare";
import {cleanSettings,defaults,seal,unseal,queueStatement,reminderCandidates,dayString,DAY} from "./mail-core.mjs";
import {deliverOne,scheduleReminders,recoverQueue} from "./mail-runner.mjs";
const root=dirname(fileURLToPath(import.meta.url)),temp=await mkdtemp(resolve(tmpdir(),"roadatlas-mail-"));
const key="a4".repeat(32),pass="QA-only-smtp-password";
const cfg=cleanSettings({...defaults(),enabled:true,username:"qa@example.test",password:pass,from:"qa@example.test"});
assert.equal((await unseal(await seal(cfg,key),key)).password,pass);
const encrypted=await seal(cfg,key);await assert.rejects(()=>unseal(encrypted,"b6".repeat(32)));
assert.throws(()=>cleanSettings({...cfg,security:"none"}));
assert.throws(()=>cleanSettings({...cfg,from:"a@example.test\r\nBcc:x@example.test"}));
let mf,child,smtp;
try{
 // Queue tests: genuinely persisted D1, no live recipient or external network.
 mf=new Miniflare({modules:true,script:"export default {fetch(){return new Response('ok')}}",d1Databases:{DB:"qa"},port:0});
 await mf.ready;const db=await mf.getD1Database("DB");
 for(const name of ["0000_gigantic_daimon_hellstrom.sql","0001_outstanding_black_tom.sql","0002_harsh_zombie.sql","0003_zippy_amphibian.sql","0004_high_preak.sql","0005_wet_marvel_boy.sql","0006_local_mail.sql"]){
  const sql=await readFile(resolve(root,"migrations",name),"utf8");
  for(const s of sql.replace(/^\s*--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean))await db.prepare(s).run();
 }
 await db.prepare("INSERT INTO roadatlas_mail_settings VALUES(1,?)").bind(await seal(cfg,key)).run();
 const now=Date.now(),date=dayString(now),user="user1",scope="user:"+user;
 await db.prepare("INSERT INTO road_atlas_local_accounts(id,email,salt,password_hash,role,created_at) VALUES(?,?,?,?,?,?)").bind(user,"user@example.test","salt","hash","user",now).run();
 await db.prepare("INSERT INTO roadatlas_mail_preferences(user_id,reminders) VALUES(?,1)").bind(user).run();
 const state={trips:[{id:"trip1",name:"QA trip",start:date,status:"planned"}],garage:[],stays:[]};
 await db.prepare("INSERT INTO travel_state(id,data,updated) VALUES(?,?,?)").bind(scope,JSON.stringify(state),now).run();
 assert.equal(reminderCandidates(state,scope,user,true,date).length,1);
 assert.equal(reminderCandidates(state,"group:other",user,false,date).length,0);
 await scheduleReminders(db,key,now);await scheduleReminders(db,key,now);
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM roadatlas_mail_queue").first()).n,1);
 let row=await db.prepare("SELECT * FROM roadatlas_mail_queue").first();assert.ok(!row.payload.includes("QA trip"));
 await deliverOne(db,key,{now,transportFactory:()=>({sendMail:async()=>{throw Object.assign(Error(pass),{code:"ECONNECTION"})}})});
 row=await db.prepare("SELECT * FROM roadatlas_mail_queue").first();assert.equal(row.status,"queued");assert.equal(row.attempts,1);assert.ok(row.next_at>now);assert.ok(!row.error.includes(pass));
 let sent=0;await deliverOne(db,key,{now:row.next_at,transportFactory:()=>({sendMail:async msg=>{sent++;assert.equal(msg.to,"user@example.test");assert.match(msg.text,/QA trip/);return {accepted:[msg.to]}}})});
 row=await db.prepare("SELECT * FROM roadatlas_mail_queue").first();assert.equal(row.status,"sent");assert.equal(row.payload,"");assert.equal(sent,1);
 await scheduleReminders(db,key,now);assert.equal(await deliverOne(db,key,{now}),false);
 const stmt=await queueStatement(db,key,{kind:"test",recipient:"qa@example.test",subject:"QA",body:"QA body",eventKey:"test:uncertain",now,expiresAt:now+DAY});await stmt.run();
 await db.prepare("UPDATE roadatlas_mail_queue SET status='sending' WHERE event_key='test:uncertain'").run();await recoverQueue(db);assert.equal((await db.prepare("SELECT status FROM roadatlas_mail_queue WHERE event_key='test:uncertain'").first()).status,"uncertain");
 await mf.dispose();mf=null;
 console.log("OK: AES-GCM, validace, opt-in, izolace prostoru, deduplikace, opakování, historie, stav nejistého doručení");
 // Full API + real TLS SMTP transport, local synthetic sink. Requires OpenSSL for disposable certificate.
 const crt=resolve(temp,"cert.pem"),priv=resolve(temp,"key.pem");
 execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost","-addext","subjectAltName=DNS:localhost,IP:127.0.0.1","-keyout",priv,"-out",crt],{stdio:"ignore"});
 const messages=[];
 smtp=tlsServer({key:await readFile(priv),cert:await readFile(crt)},socket=>{
  socket.setEncoding("utf8");socket.write("220 localhost ESMTP QA\r\n");let buffer="",data=null;
  socket.on("error",()=>{});socket.on("data",chunk=>{buffer+=chunk;let i;while((i=buffer.indexOf("\r\n"))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+2);
   if(data!==null){if(line==="."){messages.push(data);data=null;socket.write("250 OK\r\n")}else data+=line+"\r\n";continue}
   if(/^EHLO /i.test(line))socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
   else if(/^AUTH PLAIN /i.test(line))socket.write("235 OK\r\n");
   else if(/^MAIL FROM:|^RCPT TO:/i.test(line))socket.write("250 OK\r\n");
   else if(line==="DATA"){data="";socket.write("354 End with dot\r\n")}
   else if(line==="QUIT"){socket.end("221 Bye\r\n")}
   else socket.write("250 OK\r\n");
  }});
 });
 smtp.listen(0,"127.0.0.1");await once(smtp,"listening");
 const p=createServer();p.listen(0,"127.0.0.1");await once(p,"listening");const port=p.address().port;p.close();await once(p,"close");
 const url="http://127.0.0.1:"+port;let output="";
 child=spawn(process.execPath,[resolve(root,"local-server.mjs"),"--port",String(port),"--data-dir",resolve(temp,"data")],{env:{...process.env,NODE_EXTRA_CA_CERTS:crt},stdio:["ignore","pipe","pipe"]});child.stdout.on("data",b=>output+=b);child.stderr.on("data",b=>output+=b);
 for(let i=0;!output.includes("LOCAL je spuštěn")&&i<180;i++){if(child.exitCode!==null)throw Error(output);await sleep(250)}
 assert.match(output,/LOCAL je spuštěn/);
 async function api(path,body,cookie="",origin=url){return fetch(url+path,{headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{"Content-Type":"application/json",Origin:origin})},...(body===undefined?{}:{method:"POST",body:JSON.stringify(body)})})}
 const getCookie=r=>r.headers.get("set-cookie").split(";")[0];
 assert.equal((await api("/api/local-mail/admin")).status,401);
 const owner=getCookie(await api("/api/local-auth/setup",{password:"QA-password-long"}));
 const save=await api("/api/local-mail/admin",{action:"save",settings:{...cfg,host:"127.0.0.1",port:smtp.address().port,security:"tls"}},owner);assert.equal(save.status,200);assert.ok(!(await save.text()).includes(pass));
 assert.equal((await api("/api/local-mail/admin",{action:"test",recipient:"qa@example.test"},owner,"http://evil.test")).status,403);
 assert.equal((await api("/api/local-mail/admin",{action:"test",recipient:"qa@example.test"},owner)).status,200);
 const invite=await (await api("/api/local-auth/admin",{action:"invite",email:"friend@example.test"},owner)).json();assert.ok(invite.mailQueued);
 async function waitMessages(n){for(let i=0;i<80&&messages.length<n;i++)await sleep(250);assert.equal(messages.length,n,"SMTP messages: "+output)}
 await waitMessages(2);assert.ok(messages.some(m=>m.includes("friend@example.test")));
 const userCookie=getCookie(await api("/api/local-auth/register",{token:invite.token,password:"QA-friend-password"}));
 assert.equal((await api("/api/local-mail/admin",undefined,userCookie)).status,403);assert.equal((await api("/api/local-mail/preferences",undefined,userCookie)).status,200);
 assert.equal((await api("/api/local-mail/preferences",{reminders:true,email:"other@example.test"},userCookie)).status,200);
 assert.equal((await (await api("/api/local-mail/preferences",undefined,userCookie)).json()).email,"friend@example.test");
 const forgot=await api("/api/local-auth/forgot",{email:"friend@example.test"});assert.equal(forgot.status,200);
 assert.equal((await api("/api/local-auth/forgot",{email:"absent@example.test"})).status,200);
 await waitMessages(4);
 // Decode the plain-text MIME transfer encoding without exposing the token in logs.
 const decode=raw=>{const body=raw.split("\r\n\r\n").slice(1).join("\r\n\r\n");return /Content-Transfer-Encoding: base64/i.test(raw)?Buffer.from(body,"base64").toString():body.replace(/=\r\n/g,"").replace(/=([0-9A-F]{2})/g,(_,v)=>String.fromCharCode(parseInt(v,16)))};
 const token=messages.slice(2).map(decode).map(m=>m.match(/\b[a-f0-9]{64}\b/)?.[0]).find(Boolean);assert.ok(token,"Recovery token was delivered");
 const reset=await api("/api/local-auth/recover",{token,password:"QA-new-password-long"});assert.equal(reset.status,200);
 assert.equal((await api("/api/state",undefined,userCookie)).status,401);
 assert.equal((await api("/api/local-auth/recover",{token,password:"QA-other-password-long"})).status,400);
 const listing=await (await api("/api/local-mail/admin",undefined,owner)).json();assert.ok(listing.rows.every(r=>r.status==="sent"));assert.ok(!JSON.stringify(listing).includes(token));assert.ok(!JSON.stringify(listing).includes(pass));
 console.log("OK: skutečné SMTP přes TLS na localhostu, testovací e-mail, pozvánka, obnova hesla, jednorázový kód, zneplatnění relace, kontrola správce a původu");
}finally{
 if(child&&child.exitCode===null){child.kill("SIGTERM");const timeout=setTimeout(()=>child.kill("SIGKILL"),30000);await once(child,"exit");clearTimeout(timeout)}
 if(smtp){smtp.close();}if(mf)await mf.dispose();await rm(temp,{recursive:true,force:true});
}
