import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const js=ts.transpileModule(readFileSync(new URL("../app/backup-model.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const contact={};new Function("exports",ts.transpileModule(readFileSync(new URL("../app/features/accounts/model.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(contact);
const model={};new Function("exports","require",js)(model,()=>contact);
const {parseBackup,MAX_STATE_LENGTH}=model;
const stop={id:"p1",name:"Bod ve Švédsku",lat:59.3,lng:18.1,day:1,time:"10:00",kind:"Zastávka",note:""};
const vignette={id:"v1",country:"SK",kind:"short",label:"10 dní",validFrom:"2026-12-25",validUntil:"2027-01-03",price:10,currency:"EUR",rate:25};
const t={id:"t1",name:"Testovací výlet",start:"2026-12-25",end:"2026-12-26",status:"planned",description:"",notes:"",stops:[stop],consumption:7,fuelPrice:37,manualKm:0,costs:[{id:"c1",name:"Doklad",category:"Palivo",planned:2000,actual:1500,currency:"EUR",foreignActual:60,exchangeRate:25,payerId:"person"}],checklist:[{id:"ch1",label:"Doklady",done:false}],people:[{id:"person",name:"Test",vehicleId:"car"}],vehicles:[{id:"car",name:"Test vozidlo",consumption:7,fuelPrice:37}],actualStops:[{...stop,id:"p2",source:"gpx"}],tracks:[{id:"gpx",name:"test.gpx",segments:[[[49,18],[49.1,18.1]]],km:13.3,pointCount:2}],fuelLogs:[{id:"start",vehicleId:"car",date:"2026-12-25",odometer:100000,litres:0,amount:0,currency:"CZK",rate:1,full:true,note:"",costId:"",phase:"start"}],routing:{defaults:{highways:"avoid",tolls:"avoid",ferries:"allow"}},vignetteUses:[{id:"use1",garageId:"garage",vehicleName:"Test vozidlo",slotId:"car",vignette}]};
const state={version:1,trips:[t],visited:[{code:"SE",date:"2026-12-25",note:""}],ideas:[{id:"i",name:"Sever",country:"SE",note:""}],garage:[{id:"garage",name:"Test",vignettes:[vignette]}],stays:[{id:"h",tripId:t.id,name:"Test hotel",city:"Stockholm",address:"",checkin:"2026-12-25",checkout:"2026-12-26",status:"booked",cost:85,currency:"EUR",provider:"Booking.com",url:"",rating:null,note:""}]};
assert.deepEqual(parseBackup(JSON.stringify(state,null,2)),state);
const withContacts=structuredClone(state);withContacts.trips[0].people[0].contact={phone:"+420123456789",address:"Testovací adresa",email:"qa@example.invalid",emergencyName:"",emergencyPhone:""};assert.deepEqual(parseBackup(JSON.stringify(withContacts)),withContacts);
assert.throws(()=>parseBackup(JSON.stringify({...withContacts,trips:[{...withContacts.trips[0],people:[{id:"p",name:"QA",contact:{phone:123}}]}]})));
assert.deepEqual(parseBackup("\uFEFF"+JSON.stringify(state)),state);
assert.deepEqual(parseBackup('{"version":1,"trips":[],"visited":[],"ideas":[]}'),{version:1,trips:[],visited:[],ideas:[]});
for(const broken of ["not json","{}","null",JSON.stringify({...state,version:2}),JSON.stringify({...state,trips:[{...t,notes:null}]}),JSON.stringify({...state,trips:[{...t,stops:[{...stop,lat:98}]}]}),JSON.stringify({...state,trips:[{...t,costs:[null]}]}),JSON.stringify({...state,trips:[{...t,tracks:[{...t.tracks[0],segments:[["invalid"]]}]}]}),JSON.stringify({...state,trips:[t,t]}),JSON.stringify({...state,garage:[{...state.garage[0],vignettes:null}]}),JSON.stringify({...state,trips:[{...t,description:"x".repeat(MAX_STATE_LENGTH)}]})]){
 assert.throws(()=>parseBackup(broken));
}
console.log("Full backup validation: UTF-8/BOM, v1 compatibility, all record types, nested malformed records, duplicate IDs, size limit passed.");
