import { Miniflare, Log, LogLevel } from "miniflare";
import {acquireDataLock} from "./local-lock.mjs";
import { mkdir, readdir, readFile, realpath, writeFile, chmod, unlink } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {recoverQueue,startMailRunner} from "./mail-runner.mjs";
import {loadSettings,seal} from "./mail-core.mjs";
import {parseArgs,lanCandidates,pickLan,peerAllowed,readTls} from "./lan-config.mjs";
import {createLanServer,listenLan,closeLan} from "./lan-proxy.mjs";

const root = dirname(fileURLToPath(import.meta.url));
let config;try{config=parseArgs(process.argv.slice(2))}catch(e){console.error("RoadAtlas: "+e.message);process.exit(1)}
if(config.listLan){
  try{const choices=lanCandidates();console.log(choices.length?choices.map(i=>i.address+" / "+i.netmask+" ("+i.name+")").join("\n"):"Nenalezena privátní IPv4.")}
  catch{console.error("Nelze načíst síťová rozhraní.");process.exitCode=1}
  process.exit(process.exitCode||0);
}
const {port,initOnly,openBrowser}=config;
let lan,tls;try{lan=config.lan?pickLan(config.bind):null;tls=lan?await readTls(config,lan.address):undefined}catch(e){console.error("RoadAtlas: "+e.message);process.exit(1)}
const lanOrigin=lan?(tls?"https://":"http://")+lan.address+":"+port:"";
const proxyToken=lan?randomBytes(32).toString("hex"):"";
let dataDir=resolve(config.dataDir||resolve(root,"data"));
await mkdir(dataDir, {recursive:true});
dataDir=await realpath(dataDir);
let unlock=async()=>{};
let keepLock=false;
let mailKey;

const serverDir=resolve(root,"dist/server");
async function moduleFiles(dir){
  const found=[];
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const path=resolve(dir,entry.name);
    if(entry.isDirectory()) found.push(...await moduleFiles(path));
    else if(/\.m?js$/.test(entry.name)) found.push(path);
  }
  return found;
}
const entry=resolve(serverDir,"local-entry.js");
const modules=[entry,...(await moduleFiles(serverDir)).filter(p=>p!==entry).sort()].map(path=>({type:"ESModule",path}));
const baseOptions = {
  host:"127.0.0.1",
  name:"roadatlas-v11-local",
  modules,
  modulesRoot:serverDir,
  cf:false,
  compatibilityDate:"2026-05-15",
  compatibilityFlags:["nodejs_compat"],
  bindings:{ROADATLAS_OWNER_EMAIL:"local-owner@roadatlas.invalid",ROADATLAS_LOCAL_AUTH:"1"},
  d1Databases:{DB:"roadatlas-local-d1-v11"},
  r2Buckets:{BUCKET:"roadatlas-local-files"},
  d1Persist:resolve(dataDir,"db"),
  r2Persist:resolve(dataDir,"files"),
  assets:{directory:resolve(root,"dist/client"),binding:"ASSETS",routerConfig:{has_user_worker:true}},
  log:new Log(LogLevel.WARN),
};

async function initialize() {
  const local = new Miniflare({...baseOptions,port:0});
  try {
    await local.ready;
    const db = await local.getD1Database("DB");
    await db.prepare("CREATE TABLE IF NOT EXISTS _roadatlas_local_migrations (name TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL, applied_at INTEGER NOT NULL)").run();
    const entries = (await readdir(resolve(root,"migrations"))).filter(n=>/^\d{4}_.+\.sql$/.test(n)).sort();
    if (!entries.length) throw Error("Chybí databázové migrace.");
    for (const name of entries) {
      const sql = await readFile(resolve(root,"migrations",name),"utf8");
      const sha = createHash("sha256").update(sql).digest("hex");
      const old = await db.prepare("SELECT sha256 FROM _roadatlas_local_migrations WHERE name=?").bind(name).first();
      if (old) { if (old.sha256!==sha) throw Error("Migrace "+name+" byla po použití změněna. Obnovte původní soubor."); continue; }
      // These shipped, trusted schema migrations are simple DDL, with no
      // semicolons in strings. Each migration and ledger record are atomic.
      const list = sql.replace(/^\s*--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean);
      await db.batch([...list.map(s=>db.prepare(s)), db.prepare("INSERT INTO _roadatlas_local_migrations (name,sha256,applied_at) VALUES (?,?,?)").bind(name,sha,Date.now())]);
      console.log("Databáze: použita migrace "+name);
    }
    const schema = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('travel_state','travel_photos','road_atlas_members','road_atlas_workspaces','road_atlas_live_sessions','road_atlas_planning_records','road_atlas_documents','road_atlas_account_profiles','road_atlas_local_accounts','road_atlas_local_sessions','road_atlas_local_invitations','road_atlas_local_auth_attempts')").all();
    if (schema.results.length!==12) throw Error("Neúplná databáze; obnovení zálohy nebo kontrola migrací je nutná.");
    const mailTables=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('roadatlas_mail_settings','roadatlas_mail_preferences','roadatlas_mail_queue','roadatlas_mail_resets')").first();
    if(mailTables.n!==4)throw Error("Chybí migrace e-mailového modulu.");
    if(lan){
      const owner=await db.prepare("SELECT id FROM road_atlas_local_accounts WHERE id='roadatlas-local-owner' AND disabled=0").first();
      if(!owner)throw Error("Nejprve spusťte START_RoadAtlas.cmd pouze lokálně a nastavte heslo správce. První registrace správce přes LAN není povolena.");
    }
    console.log("Databáze SQLite připravena: "+resolve(dataDir, "db"));
  } finally { await local.dispose(); }
}

try {
  unlock=await acquireDataLock(dataDir);
  const keyPath=resolve(dataDir,".mail-key");
  try{mailKey=(await readFile(keyPath,"utf8")).trim()}catch(e){if(e.code!=="ENOENT")throw e;mailKey=randomBytes(32).toString("hex");await writeFile(keyPath,mailKey,{mode:0o600,flag:"wx"})}
  if(!/^[a-f0-9]{64}$/.test(mailKey))throw Error("Neplatný lokální klíč e-mailového modulu.");
  if(process.platform!=="win32")await chmod(keyPath,0o600);
  baseOptions.bindings.ROADATLAS_MAIL_KEY=mailKey;
  // Private Miniflare-to-host service, never an HTTP endpoint on the LAN.
  // workerd cannot reliably reach private addresses. Only the host makes
  // a fixed-URL request; credentials never enter the worker or browser.
  const aiUrl=process.env.ROADATLAS_AI_URL,aiModel=process.env.ROADATLAS_AI_MODEL,aiKey=process.env.ROADATLAS_AI_API_KEY;
  if(aiUrl&&aiModel){
    let target;try{const u=new URL(aiUrl);if(!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.endsWith("/chat/completions")&&(u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname))&&aiModel.length<=200)target=u.href}catch{}
    if(target){
      Object.assign(baseOptions.bindings,{ROADATLAS_AI_URL:target,ROADATLAS_AI_MODEL:aiModel});
      baseOptions.serviceBindings={ROADATLAS_AI_FETCH:{node:async(req,res)=>{
        const fail=(status)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"}).end('{"error":"AI provider unavailable"}')};
        if(req.method!=="POST"||req.url!=="/chat/completions")return fail(403);
        try{
          let n=0;const chunks=[];for await(const chunk of req){n+=chunk.length;if(n>150000)return fail(413);chunks.push(chunk)}
          const body=Buffer.concat(chunks).toString("utf8"),payload=JSON.parse(body);
          if(payload.model!==aiModel||payload.stream!==false)return fail(400);
          const r=await fetch(target,{method:"POST",headers:{"Content-Type":"application/json",...(aiKey?{Authorization:"Bearer "+aiKey}:{})},body,redirect:"error",signal:AbortSignal.timeout(90000)});
          if(!r.ok||!r.body||Number(r.headers.get("content-length"))>256000)return fail(502);
          let size=0;const received=[],reader=r.body.getReader();
          try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>256000){await reader.cancel();return fail(502)}received.push(Buffer.from(value))}}finally{reader.releaseLock()}
          res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"}).end(Buffer.concat(received));
        }catch{return fail(502)}
      }}};
    }else console.warn("AI: neplatná konfigurace, přímé volání vypnuté.");
  }
  await initialize();
  if (!initOnly) {
    const priorSignals=new Map(["SIGINT","SIGTERM"].map(signal=>[signal,new Set(process.listeners(signal))]));
    const mf = new Miniflare({...baseOptions,port:lan?0:port,bindings:{...baseOptions.bindings,...(lan?{ROADATLAS_LAN_ORIGIN:lanOrigin,ROADATLAS_PROXY_TOKEN:proxyToken}:{})}});
    let ingress;
    let closing = false;
    let stopMail=async()=>{};
    const close = async () => {
      if (closing) return;
      closing = true;
      console.log("\nUkončuji RoadAtlas; ukládám lokální data…");
      await closeLan(ingress);
      await stopMail();
      await mf.dispose();
      await unlock();
    };

    try {
      const addr = await mf.ready;
      if (!lan&&Number(addr.port)!==port) throw Error("Požadovaný port "+port+" není dostupný.");
      const url = lan?lanOrigin+"/":"http://127.0.0.1:"+port+"/";
      const internal = "http://127.0.0.1:"+addr.port+"/";
      const r = await fetch(internal+"api/local-auth/status",lan?{headers:{"x-roadatlas-proxy-token":proxyToken}}:{});
      if (!r.ok) throw Error("Kontrola aplikace selhala (HTTP "+r.status+").");
      // Miniflare registers a signal hook that exits immediately. This dedicated
      // local runner must close the worker before releasing the backup lock.
      for(const [signal,prior] of priorSignals){
        for(const listener of process.listeners(signal))if(!prior.has(listener))process.removeListener(signal,listener);
        process.on(signal,()=>{void close().then(()=>process.exit(0),()=>process.exit(1));});
      }
      const mailDb=await mf.getD1Database("DB");
      await recoverQueue(mailDb);
      // A restored snapshot may contain old invitations or messages. Pause until administrator enables SMTP again.
      try{await readFile(resolve(dataDir,".mail-restored"));const c=await loadSettings(mailDb,mailKey);await mailDb.prepare("INSERT INTO roadatlas_mail_settings(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").bind(await seal({...c,enabled:false},mailKey)).run();await mailDb.prepare("UPDATE roadatlas_mail_queue SET status='cancelled',payload='',error='Obnoveno ze zálohy' WHERE status IN ('queued','failed','uncertain')").run();await mailDb.prepare("DELETE FROM roadatlas_mail_resets").run();await unlink(resolve(dataDir,".mail-restored"))}catch(e){if(e.code!=="ENOENT")throw e}
      stopMail=startMailRunner(mailDb,mailKey);
      if(lan){
        ingress=createLanServer({origin:lanOrigin,backendPort:Number(addr.port),proxyToken,authorizePeer:peer=>peerAllowed(peer,lan),tls});
        await listenLan(ingress,lan.address,port);
        console.log("Režim LAN: "+lan.address+" ("+lan.name+", maska "+lan.netmask+").");
        if(!tls)console.warn("POZOR: HTTP nešifruje heslo, relaci ani fotografie. Pouze dočasně v důvěryhodné soukromé síti; nevystavujte Internetu.");
        console.log("Na telefonu ve stejné síti otevřete: "+url+"\nPřípadně povolte TCP "+port+" ve firewallu pouze pro místní podsíť / profil Private.");
      }
      console.log("\nRoadAtlas V21.2 LOCAL je spuštěn.\n"+url+"\nOtevřete tuto adresu v prohlížeči. Ukončení: Ctrl+C.\nFotografie a databáze: "+dataDir);
      keepLock=true;
      if (openBrowser) {
        const [program,params] = process.platform==="win32"?["cmd.exe",["/d","/c","start","",url]]:process.platform==="darwin"?["open",[url]]:["xdg-open",[url]];
        const opener=spawn(program,params,{stdio:"ignore",windowsHide:true,detached:true});
        opener.on("error",()=>console.log("Prohlížeč otevřete ručně pomocí adresy "+url));
        opener.unref();
      }
    } catch (e) { await close(); throw e; }
  }
} catch (e) {
  console.error("RoadAtlas se nepodařilo spustit:", e instanceof Error?e.message:e);
  process.exitCode = 1;
} finally {if(!keepLock)await unlock()}
