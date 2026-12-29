// Integration of the real local Worker, proxy and SQLite/R2 over HTTP and TLS.
// Loopback transports here only, because CI may have no LAN interface.
// Production configuration never permits a loopback LAN listener.
import assert from "node:assert/strict";
import {Miniflare,Log,LogLevel} from "miniflare";
import {mkdtemp,readdir,readFile,rm} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {randomBytes} from "node:crypto";
import {createServer} from "node:net";
import {once} from "node:events";
import {spawnSync} from "node:child_process";
import https from "node:https";
import http from "node:http";
import {parseArgs,pickLan,lanCandidates,peerAllowed,isPrivateIPv4,readTls} from "./lan-config.mjs";
import {createLanServer,listenLan,closeLan,MAX_INGRESS_BYTES} from "./lan-proxy.mjs";

const interfaces={Ethernet:[{family:"IPv4",address:"192.168.10.22",netmask:"255.255.255.0",internal:false}],Loopback:[{family:"IPv4",address:"127.0.0.1",netmask:"255.0.0.0",internal:true}],Public:[{family:"IPv4",address:"8.8.8.8",netmask:"255.255.255.0",internal:false}]};
assert.equal(lanCandidates(interfaces).length,1);const n=pickLan(undefined,interfaces);assert.equal(n.address,"192.168.10.22");
assert.ok(peerAllowed("192.168.10.77",n));assert.ok(peerAllowed("::ffff:192.168.10.77",n));assert.ok(!peerAllowed("192.168.11.77",n));assert.ok(!peerAllowed("8.8.8.8",n));assert.ok(!peerAllowed("127.0.0.1",n));
assert.ok(isPrivateIPv4("172.31.0.1"));assert.ok(!isPrivateIPv4("172.32.0.1"));assert.ok(!isPrivateIPv4("0.0.0.0"));
assert.throws(()=>pickLan("0.0.0.0",interfaces));assert.throws(()=>pickLan("192.168.10.23",interfaces));assert.throws(()=>pickLan(undefined,{...interfaces,VPN:[{family:"IPv4",address:"10.0.0.3",netmask:"255.255.255.0",internal:false}]}));
assert.equal(parseArgs([]).lan,false);assert.equal(parseArgs(["--lan","--allow-http-lan"]).lan,true);assert.throws(()=>parseArgs(["--lan"]));assert.throws(()=>parseArgs(["--bind","192.168.10.22"]));assert.throws(()=>parseArgs(["--lan","--tls-key","x"]));assert.throws(()=>parseArgs(["--lan","--allow-http-lan","--tls-key","x","--tls-cert","y"]));
console.log("OK — explicit opt-in, private interface selection, same-subnet authorization, TLS config.");

const root=dirname(fileURLToPath(import.meta.url)),dir=await mkdtemp(resolve(tmpdir(),"roadatlas-lan-test-")),serverDir=resolve(root,"dist/server"),entry=resolve(serverDir,"local-entry.js"),proxyToken=randomBytes(32).toString("hex");
async function files(d){const out=[];for(const e of await readdir(d,{withFileTypes:true})){const p=resolve(d,e.name);if(e.isDirectory())out.push(...await files(p));else if(/\.m?js$/.test(p))out.push(p)}return out}
const modules=[entry,...(await files(serverDir)).filter(p=>p!==entry).sort()].map(path=>({type:"ESModule",path}));
const password="QA-only-synthetic-password-V19!";
let mf,proxy,origin,cert;
const binding={ROADATLAS_OWNER_EMAIL:"local-owner@roadatlas.invalid",ROADATLAS_LOCAL_AUTH:"1",ROADATLAS_MAIL_KEY:randomBytes(32).toString("hex")};
async function worker(publicOrigin){
 mf=new Miniflare({host:"127.0.0.1",port:0,name:"roadatlas-v11-local",modules,modulesRoot:serverDir,cf:false,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],bindings:{...binding,...(publicOrigin?{ROADATLAS_LAN_ORIGIN:publicOrigin,ROADATLAS_PROXY_TOKEN:proxyToken}:{})},d1Databases:{DB:"roadatlas-local-d1-v11"},r2Buckets:{BUCKET:"roadatlas-local-files"},d1Persist:resolve(dir,"db"),r2Persist:resolve(dir,"files"),assets:{directory:resolve(root,"dist/client"),binding:"ASSETS",routerConfig:{has_user_worker:true}},log:new Log(LogLevel.WARN)});
 return "http://127.0.0.1:"+(await mf.ready).port;
}
async function availablePort(){const s=createServer();s.listen(0,"127.0.0.1");await once(s,"listening");const {port}=s.address();s.close();await once(s,"close");return port}
const cookie=r=>r.headers.get("set-cookie")?.split(";")[0]||"";
const json=(body,base,session="")=>({method:"POST",headers:{"Content-Type":"application/json",Origin:base,...(session?{Cookie:session}:{})},body:JSON.stringify(body)});
async function networkFetch(path,init={}){
 if(!cert)return fetch(origin+path,init);
 // Trust only this generated test certificate; no TLS verification bypass.
 const req=new Request(origin+path,init),body=req.body?Buffer.from(await req.arrayBuffer()):undefined;
 return new Promise((resolve,reject)=>{
  const headers=Object.fromEntries(req.headers);if(body)headers["content-length"]=body.length;
  const r=https.request(req.url,{method:req.method,headers,ca:cert},res=>{
   const chunks=[];res.on("data",b=>chunks.push(b));res.on("error",reject);res.on("end",()=>resolve(new Response([204,205,304].includes(res.statusCode)?null:Buffer.concat(chunks),{status:res.statusCode,headers:Object.fromEntries(Object.entries(res.headers).map(([k,v])=>[k,Array.isArray(v)?v.join(", "):v]))})));
  });r.on("error",reject);r.end(body);
 });
}
async function launch(tls){
 const port=await availablePort();origin=(tls?"https":"http")+"://127.0.0.1:"+port;cert=tls?.cert;
 const backend=await worker(origin);
 proxy=createLanServer({origin,backendPort:Number(new URL(backend).port),proxyToken,authorizePeer:peer=>peer==="127.0.0.1",tls});
 await listenLan(proxy,"127.0.0.1",port);return backend;
}
async function halt(){await closeLan(proxy);proxy=null;if(mf){await mf.dispose();mf=null}}
try{
 const original=await worker();
 const db=await mf.getD1Database("DB");
 for(const name of (await readdir(resolve(root,"migrations"))).filter(n=>/^\d{4}_.+\.sql$/.test(n)).sort()){
  const sql=(await readFile(resolve(root,"migrations",name),"utf8")).replace(/^\s*--.*$/gm,"");
  await db.batch(sql.split(";").map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
 }
 const setup=await fetch(original+"/api/local-auth/setup",json({password},original));assert.equal(setup.status,200,await setup.clone().text());
 await halt();

 const backend=await launch();
 assert.equal((await fetch(backend+"/api/local-auth/status")).status,403);
 assert.equal((await networkFetch("/api/state")).status,401);
 assert.equal((await fetch(origin+"/",{redirect:"manual"})).status,303);
 const loginPage=await networkFetch("/local-account");assert.match(await loginPage.text(),/Dočasný LAN režim HTTP/);assert.equal(loginPage.headers.get("referrer-policy"),"no-referrer");
 assert.equal((await networkFetch("/api/local-auth/setup",json({password},origin))).status,403);
 assert.equal(await new Promise((resolve,reject)=>{const r=http.request(origin+"/api/local-auth/status",{headers:{Host:"evil.invalid"}},res=>{res.resume();resolve(res.statusCode)});r.on("error",reject);r.end()}),403);
 assert.equal((await networkFetch("/api/local-auth/status",{headers:{Origin:"https://evil.invalid"}})).status,403);
 assert.equal((await networkFetch("/api/local-auth/status",{headers:{"sec-fetch-site":"cross-site"}})).status,403);
 const r=await networkFetch("/api/local-auth/login",json({email:"spravce",password},origin));assert.equal(r.status,200,await r.clone().text());const first=cookie(r);assert.ok(first);assert.doesNotMatch(r.headers.get("set-cookie"),/; Secure/);
 const secondResponse=await networkFetch("/api/local-auth/login",json({email:"spravce",password},origin));assert.equal(secondResponse.status,200);const second=cookie(secondResponse);assert.notEqual(first,second);
 const data=await (await networkFetch("/api/state",{headers:{Cookie:first,"oai-authenticated-user-id":"forged","x-forwarded-host":"evil.invalid","x-forwarded-proto":"https","x-roadatlas-proxy-token":"forged"}})).json();
 assert.equal(data.identity.email,"local-owner@roadatlas.invalid");assert.equal(data.revision,0);
 assert.equal((await networkFetch("/api/state",{headers:{Cookie:first,"X-RoadAtlas-Account":"another-account"}})).status,409);
 const page=await networkFetch("/",{headers:{Cookie:first}});assert.equal(page.status,200);assert.match(await page.text(),/RoadAtlas/i);
 assert.equal(page.headers.get("referrer-policy"),"strict-origin-when-cross-origin");
 assert.equal((await networkFetch("/?map=qa",{headers:{Cookie:first}})).headers.get("referrer-policy"),"strict-origin-when-cross-origin");
 assert.equal((await networkFetch("/api/state",{headers:{Cookie:first}})).headers.get("referrer-policy"),"no-referrer");
 const vendor=await networkFetch("/vendor/exifr.js",{headers:{Cookie:first}});assert.equal(vendor.status,200);assert.ok((await vendor.arrayBuffer()).byteLength>1000);

 const trip={id:"lan-qa-trip",name:"LAN QA",start:"2027-01-01",end:"2027-01-02",status:"planned",description:"",stops:[],costs:[],consumption:7,fuelPrice:36,manualKm:0,checklist:[],notes:""};
 const put=await networkFetch("/api/state",{method:"PUT",headers:{Cookie:first,Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({state:{...data.state,trips:[trip]},revision:0})});assert.equal(put.status,200,await put.clone().text());
 assert.equal((await (await networkFetch("/api/state",{headers:{Cookie:second}})).json()).state.trips[0].id,trip.id);
 // Real JPEG fixture already used by the local regression suite.
 const src=await readFile(resolve(root,"verify-local.mjs"),"utf8");
 const jpeg=Buffer.from(src.match(/const jpeg=Buffer.from\("([^"]+)","base64"\)/)[1],"base64");
 const form=new FormData();form.append("file",new Blob([jpeg],{type:"image/jpeg"}),"phone-qa.jpg");form.append("tripId",trip.id);form.append("lat","49.51");form.append("lng","18.02");form.append("capturedAt","2027-01-01T10:00:00");
 const upload=await networkFetch("/api/photos",{method:"POST",headers:{Cookie:second,Origin:origin},body:form});assert.equal(upload.status,201,await upload.clone().text());
 const photo=(await upload.json()).photo;assert.equal(photo.lat,49.51);
 const list=await networkFetch("/api/photos",{headers:{Cookie:first}});assert.equal(list.status,200);assert.equal((await list.json()).photos[0].id,photo.id);
 const originalPhoto=await networkFetch("/api/photos/"+photo.id+"?download=1",{headers:{Cookie:first}});assert.equal(originalPhoto.status,200);assert.equal(originalPhoto.headers.get("referrer-policy"),"no-referrer");assert.deepEqual(Buffer.from(await originalPhoto.arrayBuffer()),jpeg);
 assert.equal((await networkFetch("/api/photos/"+photo.id)).status,401);
 assert.equal((await networkFetch("/api/photos/"+photo.id,{method:"DELETE",headers:{Cookie:first,Origin:"http://evil.invalid"}})).status,403);
 // Test 300 independent originals through the actual LAN proxy, not a single 6GB request.
 const account={"X-RoadAtlas-Account":data.identity.userId,Cookie:first,Origin:origin};
 const ids=[photo.id];for(let i=1;i<300;i++){
  const item=new FormData();item.append("file",new Blob([jpeg],{type:"image/jpeg"}),"batch-"+i+".jpg");item.append("tripId",trip.id);
  if(i%2===0){item.append("lat","49.51");item.append("lng","18.02");item.append("capturedAt","2027-01-02T11:00:00")}
  const response=await networkFetch("/api/photos",{method:"POST",headers:account,body:item});assert.equal(response.status,201,await response.clone().text());ids.push((await response.json()).photo.id);
 }
 const batch=(await (await networkFetch("/api/photos",{headers:account})).json()).photos;
 assert.equal(batch.length,300);assert.equal(new Set(ids).size,300);assert.ok(batch.every(p=>ids.includes(p.id)));
 const patch={method:"PATCH",headers:{...account,"Content-Type":"application/json"},body:JSON.stringify({tripId:trip.id,lat:50,lng:14,capturedAt:"2027-01-02T11:00:00",place:"QA location",caption:"Booking screenshot test"})};
 assert.equal((await networkFetch("/api/photos/"+ids[1],{...patch,headers:{...patch.headers,"X-RoadAtlas-Account":"wrong"}})).status,404);
 const changed=await networkFetch("/api/photos/"+ids[1],patch);assert.equal(changed.status,200);assert.equal((await changed.json()).photo.lat,50);
 assert.equal((await networkFetch("/api/photos/"+ids[2],{method:"DELETE",headers:{...account,"X-RoadAtlas-Account":"wrong"}})).status,404);
 assert.equal((await networkFetch("/api/photos/"+ids[2],{method:"DELETE",headers:account})).status,200);
 assert.equal((await networkFetch("/api/photos/"+ids[2],{headers:account})).status,404);
 assert.equal((await (await networkFetch("/api/photos",{headers:account})).json()).photos.length,299);
 console.log("OK — 300 independent JPEG uploads, unique IDs, GPS correction, account guard and deletion.");
 // Video binary upload over actual LAN, using two parts, range playback and authorization.
 const videoHeaders={...account,"Content-Type":"application/json"};
 const startVideo=async (bytes,mime="video/mp4")=>networkFetch("/api/photos/video",{method:"POST",headers:videoHeaders,body:JSON.stringify({action:"start",tripId:trip.id,name:"QA.mp4",bytes,mime,capturedAt:"2027-01-02T10:12:34",lat:49.51,lng:18.02})});
 const partBytes=8*1024*1024,video=Buffer.alloc(partBytes+57);
 // Synthetic transport fixture (ftyp header + padding, not a playable video).
 video.writeUInt32BE(24);video.write("ftypisom",4,"ascii");video.write("isommp42",16,"ascii");video.writeUInt32BE(video.length-24,24);video.write("free",28,"ascii");
 const started=await startVideo(video.length);assert.equal(started.status,201,await started.clone().text());const staged=await started.json();assert.equal(staged.partBytes,partBytes);
 const path="/api/photos/video?id="+staged.id;
 assert.equal((await networkFetch(path+"&part=1",{method:"PUT",body:Buffer.alloc(1)})).status,401);
 assert.equal((await networkFetch(path+"&part=1&workspace=missing",{method:"PUT",headers:account,body:Buffer.alloc(1)})).status,403);
 assert.equal((await networkFetch(path+"&part=1",{method:"PUT",headers:account,body:Buffer.alloc(1)})).status,400);
 const parts=[];for(let i=0;i<2;i++){const r=await networkFetch(path+"&part="+(i+1),{method:"PUT",headers:account,body:video.subarray(i*partBytes,(i+1)*partBytes)});assert.equal(r.status,200,await r.clone().text());parts.push(await r.json())}
 const completion=await networkFetch("/api/photos/video",{method:"POST",headers:videoHeaders,body:JSON.stringify({action:"complete",id:staged.id,parts})});assert.equal(completion.status,201,await completion.clone().text());const movie=(await completion.json()).photo;
 assert.equal(movie.bytes,video.length);assert.equal(movie.mime,"video/mp4");assert.equal(movie.lat,49.51);
 const moviePath="/api/photos/"+movie.id;
 const range=await networkFetch(moviePath,{headers:{...account,Range:"bytes=0-1"}});assert.equal(range.status,206,await range.clone().text());assert.equal(range.headers.get("content-range"),"bytes 0-1/"+video.length);assert.deepEqual(Buffer.from(await range.arrayBuffer()),video.subarray(0,2));
 const suffix=await networkFetch(moviePath,{headers:{...account,Range:"bytes=-57"}});assert.equal(suffix.status,206);assert.deepEqual(Buffer.from(await suffix.arrayBuffer()),video.subarray(-57));
 assert.equal((await networkFetch(moviePath,{headers:{...account,Range:"bytes="+video.length+"-"}})).status,416);
 assert.equal((await networkFetch(moviePath+"?thumb=1",{headers:account})).status,404);
 assert.equal((await networkFetch(moviePath,{headers:{...account,"X-RoadAtlas-Account":"wrong"}})).status,404);
 const fullVideo=await networkFetch(moviePath+"?download=1",{headers:account});assert.equal(fullVideo.status,200);assert.deepEqual(Buffer.from(await fullVideo.arrayBuffer()),video);
 assert.equal((await networkFetch(moviePath,{method:"DELETE",headers:account})).status,200);
 assert.equal((await networkFetch(moviePath,{headers:account})).status,404);
 const invalidStart=await startVideo(24);assert.equal(invalidStart.status,201);const invalidPath="/api/photos/video?id="+(await invalidStart.json()).id;
 assert.equal((await networkFetch(invalidPath+"&part=1",{method:"PUT",headers:account,body:Buffer.alloc(24)})).status,415);
 assert.equal((await networkFetch(invalidPath,{method:"DELETE",headers:account})).status,200);
 assert.equal((await networkFetch(invalidPath+"&part=1",{method:"PUT",headers:account,body:Buffer.alloc(24)})).status,404);
 console.log("OK — video multipart 8 MiB + tail, exact original, Range 206/416, private access, invalid signature, abort and delete.");
 const oversized=await new Promise((resolve,reject)=>{const u=new URL(origin);const req=http.request(u,{method:"POST",headers:{"Content-Length":MAX_INGRESS_BYTES+1,Cookie:first}},r=>{r.resume();resolve(r.statusCode)});req.on("error",reject);req.end()});assert.equal(oversized,413);
 assert.equal((await networkFetch("/api/local-auth/logout",json({},origin,second))).status,200);
 assert.equal((await networkFetch("/api/state",{headers:{Cookie:second}})).status,401);
 assert.equal((await networkFetch("/api/state",{headers:{Cookie:first}})).status,200);
 await halt();
 console.log("OK — two independent sessions, actual JPEG multipart upload, GPS metadata, original byte equality, same DB, unauthorized access, spoofing, origin/size checks, map document Referrer-Policy and private downloads.");

 const certPath=resolve(dir,"test.crt"),keyPath=resolve(dir,"test.key");
 const gen=spawnSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",keyPath,"-out",certPath,"-days","2","-subj","/CN=RoadAtlas test","-addext","subjectAltName=IP:127.0.0.1"],{stdio:"ignore",windowsHide:true});
 if(gen.error?.code==="ENOENT"){console.log("SKIP TLS — openssl není v PATH.");}
 else{
  assert.equal(gen.status,0);await assert.rejects(readTls({certPath,keyPath},"192.168.10.22"),/Subject Alternative Name/);
  const tls=await readTls({certPath,keyPath},"127.0.0.1");
  await launch(tls);
  assert.doesNotMatch(await (await networkFetch("/local-account")).text(),/Dočasný LAN režim HTTP/);
  const signIn=await networkFetch("/api/local-auth/login",json({email:"spravce",password},origin));assert.equal(signIn.status,200,await signIn.clone().text());assert.match(signIn.headers.get("set-cookie"),/HttpOnly; SameSite=Strict.*; Secure/);
  const session=cookie(signIn);const httpsPage=await networkFetch("/",{headers:{Cookie:session}});assert.equal(httpsPage.status,200);assert.equal(httpsPage.headers.get("referrer-policy"),"strict-origin-when-cross-origin");assert.equal((await networkFetch("/api/state",{headers:{Cookie:session}})).headers.get("referrer-policy"),"no-referrer");const p=await networkFetch("/api/photos/"+photo.id+"?download=1",{headers:{Cookie:session}});assert.equal(p.status,200);assert.deepEqual(Buffer.from(await p.arrayBuffer()),jpeg);
  const tlsForm=new FormData();tlsForm.append("file",new Blob([jpeg],{type:"image/jpeg"}),"phone-tls-qa.jpg");tlsForm.append("tripId",trip.id);
  const secureUpload=await networkFetch("/api/photos",{method:"POST",headers:{Cookie:session,Origin:origin},body:tlsForm});assert.equal(secureUpload.status,201,await secureUpload.clone().text());

  const logout=await networkFetch("/api/local-auth/logout",json({},origin,session));assert.equal(logout.status,200);assert.match(logout.headers.get("set-cookie"),/Max-Age=0; Secure/);
  await halt();console.log("OK — verified TLS certificate + IP SAN, Secure session and logout cookie, persisted photo over HTTPS, map Referrer-Policy.");
 }
}finally{await halt();await rm(dir,{recursive:true,force:true})}
