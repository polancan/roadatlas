import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import ts from "typescript";
const tmp=mkdtempSync(join(tmpdir(),"roadatlas-route-tests-"));
try {
 for(const name of ["model","vignette-model","trip-costs","split-model","route-engine","travel-tools-model","offline-pack","photo-model","stay-model","garage-model"]){
  const source=readFileSync(new URL("../app/"+name+".ts",import.meta.url),"utf8");
  writeFileSync(join(tmp,name+".js"),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)
 }
 const req=createRequire(join(tmp,"test.cjs"));
 const {blankTrip,legKey,plannedRouteKey,routeKey,getRoute,roadDistance}=req("./model.js");
 const {calculatePlannedRoute,assertPolicy,decodePolyline6}=req("./route-engine.js");
 const {packHtml}=req("./offline-pack.js");
 const stops=[{id:"A",name:"Rostock",lat:54.1,lng:12.1},{id:"B",name:"Trelleborg",lat:55.3,lng:13.1},{id:"C",name:"Malmö",lat:55.6,lng:13.0}].map(s=>({...s,day:1,time:"",kind:"Zastávka",note:""}));
 const t={...blankTrip(),stops};
 const policy={highways:"avoid",tolls:"avoid",ferries:"avoid"};
 const calls=[];
 const reply=j=>new Response(JSON.stringify(j),{headers:{"Content-Type":"application/json"}});
 const step=(a,b,classes=[],mode="driving",distance=10000,duration=1200)=>({geometry:{coordinates:[[a.lng,a.lat],[b.lng,b.lat]]},mode,name:mode==="ferry"?"Test ferry":"Silnice",distance,duration,intersections:[{classes}]});
 const osrm=async(url)=>{calls.push(url);const ss=url.split("/driving/")[1].split("?")[0].split(";").map(c=>{const [lng,lat]=c.split(",").map(Number);return {lng,lat}});return reply({code:"Ok",routes:[{legs:ss.slice(1).map((b,i)=>({distance:10000,duration:1200,steps:[step(ss[i],b)]}))}]})};
 let r=await calculatePlannedRoute(t,false,osrm);
 assert.equal(calls.length,1);assert.ok(calls[0].includes("steps=true"));assert.equal(r.km,20);assert.equal(r.roadKm,20);assert.equal(r.legs.length,2);assert.equal(plannedRouteKey(t),routeKey(stops));
 const single={...t,routing:{defaults:{...policy,tolls:"allow",ferries:"allow"}}};
 r=await calculatePlannedRoute(single,false,osrm);assert.ok(calls.at(-1).includes("exclude=motorway"));assert.notEqual(r.signature,routeKey(stops));assert.equal(getRoute({...single,route:r}),r);assert.equal(getRoute({...t,route:r}),undefined);
 function encode(points){let a=0,b=0;const enc=n=>{let v=n<0?~(n<<1):n<<1,s="";while(v>=32){s+=String.fromCharCode((32|(v&31))+63);v>>=5}return s+String.fromCharCode(v+63)};return points.map(p=>{const x=Math.round(p.lat*1e6),y=Math.round(p.lng*1e6),s=enc(x-a)+enc(y-b);a=x;b=y;return s}).join("")}
 const valhalla=async(url)=>{const j=JSON.parse(new URL(url).searchParams.get("json"));assert.equal(j.costing_options.auto.use_highways,0);assert.equal(j.costing_options.auto.use_tolls,0);assert.equal(j.costing_options.auto.use_ferry,0);return reply({trip:{status:0,units:"kilometers",legs:stops.slice(1).map((b,i)=>({shape:encode([stops[i],b]),summary:{length:50,time:3600,has_toll:false,has_highway:false,has_ferry:false},maneuvers:[]}))}})};
 r=await calculatePlannedRoute({...t,routing:{defaults:policy}},false,valhalla);assert.equal(r.roadKm,100);assert.equal(r.legs[0].provider,"Valhalla");
 assert.throws(()=>assertPolicy({...r.legs[0],toll:true},policy),/placené/);assert.throws(()=>assertPolicy({...r.legs[0],toll:undefined},policy),/placené/);
 const ferry={name:"Zkušební spoj <script>",minutes:360,checkinMinutes:45,km:150,priceCzk:2400};
 const mixed={...t,routing:{legs:{[legKey(stops[0],stops[1])]:{ferry}}}};
 calls.length=0;r=await calculatePlannedRoute(mixed,false,osrm);assert.equal(calls.length,1);assert.equal(r.km,160);assert.equal(r.roadKm,10);assert.equal(r.ferryKm,150);assert.equal(r.legs[0].hours,6.75);assert.equal(r.legs[0].ferryRanges[0].start,0);assert.equal(r.legs[0].ferryRanges[0].end,1);assert.equal(roadDistance({...mixed,route:r}),10);
 assert.ok(packHtml({...mixed,route:r},[],"mine",true).includes("Zkušební spoj &lt;script&gt;"));assert.ok(packHtml({...mixed,route:r},[],"mine",true).includes("2\u00a0400 Kč"));
 assert.notEqual(plannedRouteKey({...mixed,routing:{legs:{[legKey(stops[0],stops[1])]:{ferry:{...ferry,minutes:400}}}}}),r.signature);
 const actual=await calculatePlannedRoute(mixed,true,osrm);assert.equal(actual.signature,routeKey(stops));assert.equal(actual.ferryKm,0);
 const ferryOnly={...t,stops:stops.slice(0,2),routing:mixed.routing};r=await calculatePlannedRoute(ferryOnly,false,()=>{throw Error("must not fetch")});assert.equal(r.roadKm,0);assert.equal(roadDistance({...ferryOnly,route:r}),0);
 const autoFerry=await calculatePlannedRoute({...t,stops:stops.slice(0,2)},false,async()=>reply({code:"Ok",routes:[{legs:[{distance:150000,duration:21600,steps:[step(stops[0],stops[1],["ferry","toll"],"ferry",150000,21600)]}]}]}));assert.equal(autoFerry.roadKm,0);assert.equal(autoFerry.legs[0].toll,true);assert.equal(autoFerry.legs[0].ferryNames[0],"Test ferry");
 assert.equal(decodePolyline6(encode(stops))[2][0],stops[2].lat);
 console.log("Route planning: all fixture tests passed (OSRM, Valhalla, constraints, manual and automatic ferries, fuel distance, offline export).");
} finally{rmSync(tmp,{recursive:true,force:true})}
