import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import ts from "typescript";
const tmp=mkdtempSync(join(tmpdir(),"roadatlas-tests-"));
try {
 for(const name of ["model","photo-model","stay-model","travel-tools-model","document-tools","offline-pack","split-model"]){
  const source=readFileSync(new URL("../app/"+name+".ts",import.meta.url),"utf8");
  writeFileSync(join(tmp,name+".js"),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)
 }
 const req=createRequire(join(tmp,"test.cjs"));
 const {blankTrip}=req("./model.js");
 const {czk,distance,fuelSummary,photoSuggestions,actualDistance,stats}=req("./travel-tools-model.js");
 const {receiptFields,decodeDocument}=req("./document-tools.js");
 const {packHtml,readOffline}=req("./offline-pack.js");
 const {splitSummary}=req("./split-model.js");
 const t={...blankTrip(),id:"test-trip",name:"Test <script>alert(1)</script>",start:"2027-01-01"};
 assert.equal(czk(12.5,25),312.5);
 assert.ok(Math.abs(distance([59.3,18.1],[59.4,18.1])-11.1195)<.001);
 const fuel=[{id:"l1",full:true,odometer:100000,litres:40,amount:60,rate:25},{id:"l2",full:false,odometer:100200,litres:10,amount:400,rate:1},{id:"l3",full:true,odometer:100500,litres:25,amount:1000,rate:1}];
 assert.equal(fuelSummary(fuel).consumption,7);
 assert.equal(fuelSummary(fuel).cost,2900);
 const receipt=receiptFields("Test obchod\n24. 12. 2026\nTotal: 12.50 EUR");
 assert.deepEqual([receipt.name,receipt.date,receipt.amount,receipt.currency],["Test obchod","2026-12-24",12.5,"EUR"]);
 assert.equal(decodeDocument("Content-Type: text/plain\r\nContent-Transfer-Encoding: base64\r\n\r\nSGVsbG8=","mail.eml"),"Hello");
 const photo={id:"p1",tripId:t.id,name:"Test",capturedAt:"2027-01-01T10:00:00",lat:50,lng:15};
 const suggestions=photoSuggestions(t,[photo,{...photo,id:"p2",lng:15.001}]);
 assert.equal(suggestions.length,1);assert.deepEqual(suggestions[0].photoIds,["p1","p2"]);
 assert.equal(photoSuggestions({...t,actualStops:suggestions},[photo]).length,0);
 assert.equal(actualDistance({...t,actualKm:90,tracks:[{km:100}]}).km,90);
 const raw=JSON.stringify({format:"roadatlas-offline-v1",tripId:t.id,workspace:"mine",stops:[{id:"offline-test",name:"Test",lat:50,lng:15,day:1,kind:"Zastávka"}]});
 const out=readOffline(raw,t,"mine");assert.equal(out.length,1);
 assert.equal(readOffline(raw,{...t,actualStops:out},"mine").length,0);
 assert.throws(()=>readOffline(raw,t,"another-workspace"));
 assert.throws(()=>readOffline(raw.replace('"lat":50','"lat":100'),t,"mine"));
 const html=packHtml(t,[],"mine",true);
 assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));assert.ok(!html.includes("<script>alert(1)</script>"));assert.ok(html.includes("roadatlas-offline-v1"));
 const report=stats([{...t,actualKm:80,actualStops:out,costs:[{actual:312.5}]}],[],[]);assert.equal(report.measured,80);assert.equal(report.paid,312.5);
 const result=splitSummary({...t,people:[{id:"a",name:"A"},{id:"b",name:"B"}],costs:[{id:"x",name:"X",category:"Palivo",planned:0,actual:312.50,payerId:"a"}]},0);
 assert.equal(result.transfers[0].amount,15625);
 console.log("RoadAtlas: currency, distance, fuel, receipt, EML, photo grouping, offline import, export escaping, statistics and settlement tests passed.");
} finally {rmSync(tmp,{recursive:true,force:true})}
