// A smoke test in a disposable copy of the bundled database, never in user data.
import assert from "node:assert/strict";
import { mkdtemp, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { createServer as createHttpServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
const root=dirname(fileURLToPath(import.meta.url)), dir=await mkdtemp(resolve(tmpdir(),"roadatlas-local-test-"));
let child,ownerCookie="";
const nativeFetch=globalThis.fetch;
const auth=(path,body,cookie="")=>nativeFetch(url+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:url,...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
const cookieOf=r=>r.headers.get("set-cookie")?.split(";")[0]||"";
globalThis.fetch=(input,init={})=>{const h=new Headers(init.headers);if(ownerCookie&&!h.has("cookie"))h.set("cookie",ownerCookie);return nativeFetch(input,{...init,headers:h})};
const qaPassword="QA-synthetic-password-2026!";

async function availablePort(){
 const server=createServer();server.listen(0,"127.0.0.1");await once(server,"listening");
 const {port}=server.address();server.close();await once(server,"close");return port;
}
const port=await availablePort(),url="http://127.0.0.1:"+port;
let providerCalls=0,providerBody=null;
const aiMock=createHttpServer(async (req,res)=>{
 if(req.method!=="POST"||req.url!=="/v1/chat/completions"||req.headers.authorization!=="Bearer qa-synthetic-key"){res.writeHead(403).end();return}
 try{let raw="";for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw),context=JSON.parse(body.messages[1].content);providerCalls++;providerBody=context;
 res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify({choices:[{message:{content:JSON.stringify({version:1,planToken:context.planToken,summary:"QA mock recommendation",additions:[],variant:null,dateStart:null,ideas:["QA"]})}}]}));
 }catch{res.writeHead(400).end()}
});
aiMock.listen(0,"127.0.0.1");await once(aiMock,"listening");
const aiEnv={...process.env,ROADATLAS_AI_URL:"http://127.0.0.1:"+aiMock.address().port+"/v1/chat/completions",ROADATLAS_AI_MODEL:"qa-mock",ROADATLAS_AI_API_KEY:"qa-synthetic-key"};

async function start(){
 child=spawn(process.execPath,[resolve(root,"local-server.mjs"),"--port",String(port),"--data-dir",dir],{cwd:root,stdio:["ignore","pipe","pipe"],windowsHide:true,env:aiEnv});
 let output="";
 child.stdout.on("data",b=>{output+=b;});child.stderr.on("data",b=>{output+=b;});
 const deadline=Date.now()+45000;
 while(Date.now()<deadline){
  if(child.exitCode!==null)throw Error(output);
  if(output.includes("LOCAL je spuštěn"))return;
  await sleep(250);
 }
 throw Error("Start vypršel: "+output);
}
async function stop(){
 if (!child||child.exitCode!==null)return;
 const proc=child;const exit=once(proc,"exit");proc.kill("SIGTERM");
 const timer=setTimeout(()=>{if(proc.exitCode===null)proc.kill("SIGKILL")},10000);
 await exit;clearTimeout(timer);child=null;
}
const jpeg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==","base64");
// Use a real JPEG fixture for the existing API's MIME/content signature checks.
const receiptId=randomUUID(),tripId=randomUUID();
try {
 if(process.argv.includes("--verify-seed")) await cp(resolve(root,"data"),dir,{recursive:true});
 await start();
 assert.equal((await nativeFetch(url+"/api/state")).status,401);
 assert.equal((await nativeFetch(url+"/",{redirect:"manual"})).status,303);
 const setup=await auth("/api/local-auth/setup",{password:qaPassword});assert.equal(setup.status,200,await setup.clone().text());ownerCookie=cookieOf(setup);assert.ok(ownerCookie);
 assert.match(setup.headers.get("set-cookie"),/HttpOnly; SameSite=Strict/);
 assert.equal((await auth("/api/local-auth/setup",{password:qaPassword})).status,409);
 let res=await fetch(url+"/api/state");assert.equal(res.status,200);let initial=await res.json();
 assert.equal(initial.workspace.role,"owner");assert.equal(initial.revision,0);assert.equal(initial.state.trips.length,0);
 assert.equal((await fetch(url+"/api/state",{headers:{Origin:"https://other.invalid"}})).status,403);
 assert.equal((await fetch(url+"/api/state",{headers:{"sec-fetch-site":"cross-site"}})).status,403);
 const spoof=await fetch(url+"/api/state",{headers:{"oai-authenticated-user-id":"spoof","oai-authenticated-user-email":"spoof@else.invalid"}});assert.equal((await spoof.json()).identity.email,"local-owner@roadatlas.invalid");
 const home=await fetch(url+"/");assert.equal(home.status,200);const html=await home.text();assert.match(html,/RoadAtlas/i);
 const js=html.match(/<script[^>]+src="([^"]+\.js[^"]*)"/)?.[1];
 if(js){assert.equal((await fetch(new URL(js,url))).status,200);}
 for(const file of ["/offline-journal.html","/offline/offline-screen.js","/ocr/tesseract.min.js","/ocr/ces.traineddata.gz","/data/world.json","/manifest.webmanifest"]){
  const r=await fetch(url+file);assert.equal(r.status,200,file);assert.ok((await r.arrayBuffer()).byteLength>100,file);
 }
 const state={...initial.state,garage:[{id:"garage-qa",name:"QA garage"}],trips:[{id:tripId,name:"QA – syntetický výlet",start:"2026-12-25",end:"2026-12-26",status:"planned",description:"Syntetická kontrola",stops:[{id:"s1",name:"QA místo",lat:49.51,lng:18.02,day:1,time:"10:00",kind:"Zastávka",note:""}],costs:[],people:[{id:"p1",name:"QA osoba",vehicleId:"c1",contact:{phone:"+420123456789",address:"Testovací adresa",email:"qa@example.invalid",emergencyName:"",emergencyPhone:""}}],vehicles:[{id:"c1",name:"QA auto",consumption:7,fuelPrice:37}],fuelLogs:[],actualStops:[],tracks:[],consumption:7,fuelPrice:37,manualKm:0,checklist:[],notes:""} ],visited:[{code:"SE",date:"2026-12-25",note:"QA"}]};
 const put=await fetch(url+"/api/state",{method:"PUT",headers:{"content-type":"application/json",Origin:url},body:JSON.stringify({state,revision:0})});assert.equal(put.status,200,await put.clone().text());const rev=(await put.json()).revision;assert.ok(rev>0);
 const adviserQ="/api/advisor?trip="+tripId;
 assert.equal((await nativeFetch(url+adviserQ)).status,401);
 assert.equal((await fetch(url+adviserQ,{headers:{"sec-fetch-site":"cross-site"}})).status,403);
 assert.equal((await fetch(url+adviserQ+"&workspace=not-allowed")).status,403);
 const advisorResponse=await fetch(url+adviserQ+"&lang=en");assert.equal(advisorResponse.status,200,await advisorResponse.clone().text());const advisor=await advisorResponse.json();assert.equal(advisor.providerEnabled,true);
 assert.equal(advisor.context.language,"en");assert.ok(!JSON.stringify(advisor.context).includes("+420123456789"));assert.ok(!JSON.stringify(advisor.context).includes("QA osoba"));
 const draft={version:1,planToken:advisor.context.planToken,summary:"QA",additions:[],variant:null,dateStart:null,ideas:[]};
 const apiPost=body=>fetch(url+"/api/advisor",{method:"POST",headers:{"Content-Type":"application/json",Origin:url},body:JSON.stringify(body)});
 assert.equal((await apiPost({action:"validate",trip:tripId,context:advisor.context,proposal:draft})).status,200);
 assert.equal((await apiPost({action:"validate",trip:tripId,context:advisor.context,proposal:{...draft,dateStart:"2027-01-01"}})).status,400);
 assert.equal((await apiPost({action:"validate",trip:tripId,context:{...advisor.context,planToken:"plan-00000000"},proposal:draft})).status,409);
 assert.equal((await apiPost({action:"analyze",trip:tripId,context:advisor.context})).status,400);assert.equal(providerCalls,0);
 const analyzed=await apiPost({action:"analyze",trip:tripId,context:advisor.context,consent:true});assert.equal(analyzed.status,200,await analyzed.clone().text());assert.equal((await analyzed.json()).proposal.summary,"QA mock recommendation");
 assert.equal(providerCalls,1);assert.equal(providerBody.planToken,advisor.context.planToken);assert.ok(!JSON.stringify(providerBody).includes("QA osoba"));
 assert.deepEqual((await (await fetch(url+"/api/state")).json()).state,state);
 console.log("OK — authenticated advisor API, minimal plan, stale/invalid rejection, explicit consent, actual HTTP mock model and no mutation.");
 const download=await fetch(url+"/api/state?workspace=mine&download=json");assert.equal(download.status,200);assert.equal(download.headers.get("content-disposition"),'attachment; filename="roadatlas-zaloha.json"');assert.match(download.headers.get("cache-control"),/private, no-store/);assert.deepEqual(await download.json(),state);
 assert.equal((await fetch(url+"/api/state?download=json&workspace=not-allowed")).status,403);
 assert.equal((await fetch(url+"/api/state?download=json",{headers:{"sec-fetch-site":"cross-site"}})).status,403);
 const stale=await fetch(url+"/api/state",{method:"PUT",headers:{"content-type":"application/json",Origin:url},body:JSON.stringify({state,revision:0})});assert.equal(stale.status,409);
 // Backup round-trip into a separate empty workspace, not over the original.
 const write=(path,body,method="POST")=>fetch(url+path,{method,headers:{"content-type":"application/json",Origin:url},body:method==="DELETE"?undefined:JSON.stringify(body)});
 const group=await write("/api/workspaces",{name:"QA backup restore"});
 assert.equal(group.status,201,await group.clone().text());const groupId=(await group.json()).workspace.id,groupQ="?workspace="+groupId;
 const before=await (await fetch(url+"/api/state"+groupQ)).json();assert.deepEqual(before.state.trips,[]);
 const restored=await write("/api/state"+groupQ,{state:await (await fetch(url+"/api/state?download=json")).json(),revision:before.revision},"PUT");assert.equal(restored.status,200,await restored.clone().text());
 assert.deepEqual(await (await fetch(url+"/api/state"+groupQ+"&download=json")).json(),state);
 const invalidState=await write("/api/state"+groupQ,{state:{version:2},revision:(await restored.json()).revision},"PUT");assert.equal(invalidState.status,400);
 assert.deepEqual(await (await fetch(url+"/api/state"+groupQ+"&download=json")).json(),state);
 const list=await (await fetch(url+"/api/workspaces")).json();assert.ok(list.workspaces.some(w=>w.id===groupId&&w.role==="owner"));
 const clone=await write("/api/workspaces",{name:"QA copy",source:"mine",copyTripId:tripId,revision:rev});assert.equal(clone.status,201,await clone.clone().text());
 const cloneQ="?workspace="+(await clone.json()).workspace.id;
 const cloneState=(await (await fetch(url+"/api/state"+cloneQ)).json()).state;
 assert.equal(cloneState.trips[0].name,state.trips[0].name);
 assert.equal(cloneState.trips[0].people[0].contact,undefined);
 // Actual second identity, invite reuse, membership and role tests.
 const ownerProfile={name:"QA vlastník",contact:{phone:"+420111222333",email:"qa@example.invalid",address:"PRIVATE HOME",emergencyName:"PRIVATE EMERGENCY",emergencyPhone:"1234567"},shareContact:true,revision:0};
 assert.equal((await write("/api/account",ownerProfile,"PUT")).status,200);
 assert.equal((await write("/api/account",ownerProfile,"PUT")).status,409);
 const invite=await auth("/api/local-auth/admin",{action:"invite",email:"traveller@example.invalid"},ownerCookie);
 assert.equal(invite.status,200,await invite.clone().text());const token=(await invite.json()).token;
 const reg=await auth("/api/local-auth/register",{token,password:qaPassword+"2"});
 assert.equal(reg.status,200,await reg.clone().text());const guestCookie=cookieOf(reg);assert.ok(guestCookie&&guestCookie!==ownerCookie);
 assert.equal((await auth("/api/local-auth/register",{token,password:qaPassword+"2"})).status,400);
 const guest=(path,init={})=>nativeFetch(url+path,{...init,headers:{Cookie:guestCookie,...(init.headers||{})}});
 const guestWrite=(path,body,method="POST")=>guest(path,{method,headers:{"Content-Type":"application/json",Origin:url},body:JSON.stringify(body)});
 const guestState=await (await guest("/api/state")).json();assert.deepEqual(guestState.state.trips,[]);assert.equal(guestState.identity.email,"traveller@example.invalid");
 assert.equal((await guest("/api/state"+groupQ)).status,403);
 assert.equal((await guest(adviserQ+"&workspace="+groupId)).status,403);
 assert.equal((await guest("/api/account")).status,200);assert.equal((await (await guest("/api/account")).json()).registered,false);
 assert.equal((await guestWrite("/api/account",{...ownerProfile,name:"QA guest",contact:{...ownerProfile.contact,address:"GUEST PRIVATE"},shareContact:false},"PUT")).status,200);
 assert.equal((await (await fetch(url+"/api/account")).json()).profile.name,"QA vlastník");
 assert.equal((await guest("/api/local-auth/admin")).status,403);
 assert.equal((await guestWrite("/api/local-auth/admin",{action:"invite",email:"other@example.invalid"})).status,403);
 assert.equal((await write("/api/workspaces/"+groupId,{email:"traveller@example.invalid",role:"viewer"})).status,200);
 const guestGroup=await (await guest("/api/state"+groupQ)).json();assert.equal(guestGroup.workspace.role,"viewer");assert.equal(guestGroup.state.trips[0].people[0].contact.phone,"+420123456789");
 assert.equal((await guestWrite("/api/state"+groupQ,{state:guestGroup.state,revision:guestGroup.revision},"PUT")).status,403);
 const viewerAdvisor=await (await guest(adviserQ+"&workspace="+groupId)).json();assert.equal(viewerAdvisor.providerEnabled,false);
 assert.equal((await guestWrite("/api/advisor"+groupQ,{action:"analyze",trip:tripId,context:viewerAdvisor.context,consent:true})).status,403);
 assert.equal(providerCalls,1);
 const directory=await (await guest("/api/account/directory"+groupQ)).json();assert.equal(directory.members.length,1);assert.equal(directory.members[0].contact.phone,"+420111222333");assert.equal(directory.members[0].contact.address,"");assert.equal(directory.members[0].contact.emergencyName,"");
 assert.equal((await (await fetch(url+"/api/account/directory"+groupQ)).json()).members.length,0);
 assert.equal((await write("/api/account",{...ownerProfile,revision:1,shareContact:false},"PUT")).status,200);
 assert.equal((await (await guest("/api/account/directory"+groupQ)).json()).members.length,0);
 assert.equal((await write("/api/workspaces/"+groupId,{email:"traveller@example.invalid",role:"editor"})).status,200);
 const updated=await (await guest("/api/state"+groupQ)).json();
 assert.equal(updated.workspace.role,"editor");
 assert.equal((await guestWrite("/api/state"+groupQ,{state:updated.state,revision:updated.revision},"PUT")).status,200);
 assert.equal((await guest("/api/state",{method:"PUT",headers:{"X-RoadAtlas-Account":"roadatlas-local-owner","Content-Type":"application/json",Origin:url},body:JSON.stringify({state:guestState.state,revision:guestState.revision})})).status,409);
 assert.equal((await guest("/api/account",{method:"PUT",headers:{"X-RoadAtlas-Account":"roadatlas-local-owner","Content-Type":"application/json",Origin:url},body:JSON.stringify(ownerProfile)})).status,409);
 assert.equal((await (await fetch(url+"/api/state")).json()).revision,rev);
 assert.equal((await write("/api/workspaces/"+groupId,{email:"traveller@example.invalid",action:"remove"})).status,200);
 assert.equal((await guest("/api/state"+groupQ)).status,403);
 const guestId=guestState.identity.userId;assert.ok(guestId);
 assert.equal((await auth("/api/local-auth/admin",{action:"disable",id:guestId},ownerCookie)).status,200);
 assert.equal((await guest("/api/state")).status,401);
 assert.equal((await auth("/api/local-auth/login",{email:"traveller@example.invalid",password:qaPassword+"2"})).status,401);
 assert.equal((await auth("/api/local-auth/admin",{action:"enable",id:guestId},ownerCookie)).status,200);
 const relog=await auth("/api/local-auth/login",{email:"traveller@example.invalid",password:qaPassword+"2"});assert.equal(relog.status,200);const relogCookie=cookieOf(relog);
 const changed=await auth("/api/local-auth/password",{oldPassword:qaPassword+"2",password:qaPassword+"3"},relogCookie);assert.equal(changed.status,200,await changed.clone().text());
 assert.equal((await nativeFetch(url+"/api/state",{headers:{Cookie:relogCookie}})).status,401);
 const changedCookie=cookieOf(changed);assert.equal((await auth("/api/local-auth/logout",{},changedCookie)).status,200);
 assert.equal((await nativeFetch(url+"/api/state",{headers:{Cookie:changedCookie}})).status,401);
 assert.equal((await auth("/api/local-auth/login",{email:"traveller@example.invalid",password:qaPassword+"3"})).status,200);
 assert.equal((await auth("/api/local-auth/admin",{action:"reset",id:guestId,password:qaPassword+"4"},ownerCookie)).status,200);
 assert.equal((await auth("/api/local-auth/login",{email:"traveller@example.invalid",password:qaPassword+"3"})).status,401);
 assert.equal((await auth("/api/local-auth/login",{email:"traveller@example.invalid",password:qaPassword+"4"})).status,200);
 console.log("OK — local registration, session, invitation replay, profiles, consent, viewer/editor, revocation, disable, password change and logout.");
 const vehicleProfile={kind:"vehicle",id:"garage-qa",revision:0,value:{version:1,kind:"car",fuels:["petrol","lpg"],euro:"6",registrationCountry:"CZ",grossKg:1800,note:"QA"}};
 const rule={kind:"rule",id:"qa-rule",revision:0,value:{version:1,name:"QA synthetic rule",country:"DE",area:"",kind:"entry",effect:"check",conditions:{fuels:["lpg"],vehicleTypes:[],euroBelow:"",trailers:[],accommodation:[]},validFrom:"",validUntil:"",sourceUrl:"https://example.invalid",checkedOn:"2026-12-25",note:"",archived:false}};
 const tripProfile={kind:"trip",id:tripId,revision:0,value:{version:1,countries:["DE","CZ"],accommodation:["wild","campsite"],amenities:["water"],combinations:{c1:{trailer:"caravan",combinedHeightCm:280,combinedGrossKg:3500}},note:"QA"}};
 for(const item of [vehicleProfile,rule,tripProfile]){const r=await write("/api/planning",item,"PUT");assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).record.revision,1)}
 assert.equal((await write("/api/planning",vehicleProfile,"PUT")).status,409);
 assert.equal((await write("/api/planning",{...vehicleProfile,id:"missing"},"PUT")).status,404);
 assert.equal((await write("/api/planning",{...vehicleProfile,value:{...vehicleProfile.value,fuels:["anything"]}},"PUT")).status,400);
 const saved=await write("/api/planning",{...vehicleProfile,revision:1,value:{...vehicleProfile.value,euro:"5"}},"PUT");assert.equal(saved.status,200,await saved.clone().text());assert.equal((await saved.json()).record.revision,2);
 const planningDownload=await fetch(url+"/api/planning?download=json");assert.equal(planningDownload.status,200);assert.match(planningDownload.headers.get("content-disposition"),/attachment/);
 const planningExport=await planningDownload.json();assert.equal(planningExport.records.length,3);
 assert.equal((await (await fetch(url+"/api/planning"+groupQ)).json()).records.length,0);
 assert.equal((await write("/api/planning"+groupQ,planningExport)).status,200);
 assert.equal((await write("/api/planning"+groupQ,planningExport)).status,409);
 assert.equal((await fetch(url+"/api/planning?workspace=not-allowed")).status,403);
 assert.equal((await fetch(url+"/api/planning",{headers:{"sec-fetch-site":"cross-site"}})).status,403);
 function docForm(name,content,type){const d=new FormData();d.append("file",new Blob([content],{type}),name);d.append("title","QA fixture");d.append("tripId",tripId);d.append("category","reservation");d.append("validUntil","2027-01-01");d.append("note","Synthetic");return d}
 const docUpload=await fetch(url+"/api/documents",{method:"POST",headers:{Origin:url},body:docForm("qa.txt","QA synthetic document","text/plain")});assert.equal(docUpload.status,201,await docUpload.clone().text());const doc=(await docUpload.json()).document;
 assert.equal((await fetch(url+"/api/documents/"+doc.id+groupQ)).status,404);
 assert.equal((await fetch(url+"/api/documents?workspace=not-allowed")).status,403);
 assert.equal((await fetch(url+"/api/documents",{method:"POST",headers:{Origin:url},body:docForm("bad.pdf","not pdf","application/pdf")})).status,415);
 const retrieved=await fetch(url+"/api/documents/"+doc.id);assert.equal(retrieved.status,200);assert.match(retrieved.headers.get("content-disposition"),/attachment/);assert.equal(await retrieved.text(),"QA synthetic document");
 assert.equal((await write("/api/documents/"+doc.id,null,"DELETE")).status,409);
 assert.equal((await write("/api/documents/"+doc.id,{action:"trash"},"PATCH")).status,200);
 assert.ok((await (await fetch(url+"/api/documents")).json()).documents[0].trashedAt);
 assert.equal((await write("/api/documents/"+doc.id,{action:"restore"},"PATCH")).status,200);
 // V15 record separation, links, legacy v1 backup, new v2 backup, optimistic writes.
 const zone={kind:"zone",id:"qa-rule",revision:0,value:{version:1,polygons:[[[[49,15],[50,15],[50,16],[49,16],[49,15]]]],sourceUrl:"https://example.invalid",checkedOn:"2026-12-25",note:"QA geometry",archived:false}};
 const expedition={kind:"journey",id:tripId,revision:0,value:{version:1,places:[{id:"camp-qa",kind:"camp",name:"QA camp",coord:[49.51,18.02],source:"manual",sourceUrl:"",checkedOn:"",note:"Synthetic",facilities:["water"],energies:[],prices:{},nightPriceCzk:500},{id:"fuel-qa",kind:"fuel",name:"QA fuel",coord:[49.6,18.1],source:"manual",sourceUrl:"",checkedOn:"",note:"Synthetic",facilities:[],energies:["diesel"],prices:{diesel:{amount:35,currency:"CZK",rate:1,date:"2026-12-25",source:"QA"}}}],fuelPlans:{c1:{energy:"diesel",fullRangeKm:700,startingRangeKm:650,consumption:7,fallbackPrice:37,maxOffsetKm:3,reserveKm:60}},extras:{"avoid-tolls":{tolls:100,other:0}}}};
 assert.equal((await write("/api/planning",{...zone,id:"missing-rule"},"PUT")).status,404);
 assert.equal((await write("/api/planning",{...expedition,id:"missing-trip"},"PUT")).status,404);
 assert.equal((await write("/api/planning",{...zone,value:{...zone.value,polygons:[[[[91,15],[50,15],[50,16],[91,15]]]]}},"PUT")).status,400);
 for(const x of [zone,expedition]){const r=await write("/api/planning",x,"PUT");assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).record.revision,1)}
 assert.equal((await write("/api/planning",expedition,"PUT")).status,409);
 const v2=await (await fetch(url+"/api/planning?download=json")).json();
 assert.equal(v2.format,"roadatlas-planning-v2");assert.equal(v2.records.length,5);
 assert.equal((await write("/api/planning"+groupQ,v2)).status,409); // no partial overwrite
 assert.equal((await (await fetch(url+"/api/planning"+groupQ)).json()).records.length,3);
 const newGroup=await write("/api/workspaces",{name:"QA V15 restore"});assert.equal(newGroup.status,201);
 const newQ="?workspace="+(await newGroup.json()).workspace.id;
 assert.equal((await write("/api/planning"+newQ,v2)).status,400);
 const newBefore=await (await fetch(url+"/api/state"+newQ)).json();assert.equal((await write("/api/state"+newQ,{state,revision:newBefore.revision},"PUT")).status,200);
 assert.equal((await write("/api/planning"+newQ,v2)).status,200);
 const newRecords=(await (await fetch(url+"/api/planning"+newQ)).json()).records;
 assert.equal(newRecords.length,5);assert.deepEqual(newRecords.find(r=>r.kind==="journey").value,expedition.value);
 assert.deepEqual(await (await fetch(url+"/api/state?download=json")).json(),state);
 assert.equal((await write("/api/planning?workspace=not-allowed",expedition,"PUT")).status,403);
 const liveQ="/api/live?trip="+tripId;
 assert.equal((await write(liveQ,{label:"QA posádka",hours:2,consent:false,vehicleId:"c1"})).status,400);
 const live=await write(liveQ,{label:"QA posádka",hours:2,consent:true,vehicleId:"c1"});assert.equal(live.status,201,await live.clone().text());const liveId=(await live.json()).id;
 assert.equal((await write(liveQ,{id:liveId,point:{lat:49.51,lng:18.02,accuracy:6,at:Date.now()}},"PUT")).status,200);
 assert.equal((await (await fetch(url+liveQ)).json()).sessions[0].points.length,1);
 assert.equal((await (await fetch(url+liveQ+"&workspace="+groupId)).json()).sessions.length,0);
 assert.equal((await write(liveQ+"&id="+liveId,null,"DELETE")).status,200);
 assert.equal((await (await fetch(url+liveQ)).json()).sessions.length,0);
 const czk=await fetch(url+"/api/exchange?date=2026-12-24&currency=CZK");assert.equal(czk.status,200);assert.equal((await czk.json()).rate,1);
 assert.equal((await fetch(url+"/api/exchange?date=invalid&currency=EUR")).status,400);
 const receipt=await fetch(url+"/api/receipts/"+receiptId,{method:"PUT",headers:{"content-type":"image/jpeg",Origin:url},body:jpeg});assert.equal(receipt.status,201,await receipt.clone().text());
 const form=new FormData();form.append("file",new Blob([jpeg],{type:"image/jpeg"}),"test.jpg");form.append("tripId",tripId);form.append("lat","49.51");form.append("lng","18.02");form.append("capturedAt","2026-12-25T10:00:00");
 const photo=await fetch(url+"/api/photos",{method:"POST",headers:{Origin:url},body:form});assert.equal(photo.status,201,await photo.clone().text());const p=(await photo.json()).photo,photoId=p.id;assert.equal(p.lat,49.51);assert.equal(p.lng,18.02);
 await stop();await start();
 assert.equal((await (await fetch(url+"/api/account")).json()).profile.contact.address,"PRIVATE HOME");
 assert.equal((await (await fetch(url+"/api/state")).json()).state.trips[0].people[0].contact.phone,"+420123456789");
 assert.equal((await auth("/api/local-auth/login",{email:"traveller@example.invalid",password:qaPassword+"4"})).status,200);
 const persistedPlanning=await (await fetch(url+"/api/planning")).json();assert.equal(persistedPlanning.records.length,5);assert.deepEqual(persistedPlanning.records.find(r=>r.kind==="journey").value,expedition.value);
 assert.equal(await (await fetch(url+"/api/documents/"+doc.id)).text(),"QA synthetic document");
 assert.equal((await write("/api/documents/"+doc.id,{action:"trash"},"PATCH")).status,200);
 assert.equal((await write("/api/documents/"+doc.id,null,"DELETE")).status,200);
 assert.equal((await fetch(url+"/api/documents/"+doc.id)).status,404);
 const persisted=await (await fetch(url+"/api/state")).json();assert.equal(persisted.state.trips[0].name,"QA – syntetický výlet");assert.equal(persisted.revision,rev);
 const rr=await fetch(url+"/api/receipts/"+receiptId);assert.equal(rr.status,200);assert.deepEqual(Buffer.from(await rr.arrayBuffer()),jpeg);
 const pp=await fetch(url+"/api/photos/"+photoId+"?download=1");assert.equal(pp.status,200);assert.match(pp.headers.get("content-disposition"),/attachment/);assert.deepEqual(Buffer.from(await pp.arrayBuffer()),jpeg);
 const badReceipt=await fetch(url+"/api/receipts/"+randomUUID(),{method:"PUT",headers:{"content-type":"image/jpeg",Origin:url},body:"not a jpeg"});assert.equal(badReceipt.status,415);
 const edited=await write("/api/photos/"+photoId,{...p,caption:"QA aktualizace",place:"QA místo"},"PATCH");assert.equal(edited.status,200);assert.equal((await edited.json()).photo.caption,"QA aktualizace");
 assert.equal((await write("/api/photos/"+photoId,null,"DELETE")).status,200);
 assert.equal((await fetch(url+"/api/photos/"+photoId)).status,404);
 assert.equal((await (await fetch(url+"/api/photos")).json()).photos.length,0);
 console.log("OK — local page/assets, identity, cross-site protection, JSON backup/restore in another workspace, invalid import rejection, revision conflict, workspace copy and isolation, live session consent/point/revocation, CZK rate validation, photo metadata/download/edit/delete, JPEG receipt validation and binary persistence after restart; V14 profiles/rules, CAS, export/import, workspace isolation, document MIME/download/trash/restore/delete and persistence; V15 zones/journeys, v1/v2 roundtrip, missing links, isolated atomic import, unchanged legacy state and persistence.");
}finally{await stop();aiMock.closeAllConnections();await new Promise(r=>aiMock.close(r));await rm(dir,{recursive:true,force:true});}
