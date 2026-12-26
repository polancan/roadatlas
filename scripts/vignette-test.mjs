import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import ts from "typescript";
const tmp=mkdtempSync(join(tmpdir(),"roadatlas-vignette-tests-"));
try {
 for(const name of ["model","vignette-model","trip-costs","split-model","exchange-model"]){
  const source=readFileSync(new URL("../app/"+name+".ts",import.meta.url),"utf8");
  writeFileSync(join(tmp,name+".js"),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)
 }
 const req=createRequire(join(tmp,"test.cjs"));
 const {blankTrip}=req("./model.js");
 const {allocation,inclusiveDays,annualEnd,validateVignette,validity,otherShortUse,overlapAnnualUse,vignetteCosts}=req("./vignette-model.js");
 const {splitSummary}=req("./split-model.js");
 const {parseCnbRates}=req("./exchange-model.js");
 const cnb="23.12.2026 #249\nzemě|měna|množství|kód|kurz\nEMU|euro|1|EUR|25,000\nJaponsko|jen|100|JPY|14,500\n";
 const quote=parseCnbRates(cnb,"2026-12-25");assert.equal(quote.date,"2026-12-23");assert.equal(quote.rates.EUR,25);assert.equal(quote.rates.JPY,.145);assert.throws(()=>parseCnbRates(cnb,"2026-12-22"));assert.throws(()=>parseCnbRates(cnb,"2027-01-03"));
 const short={id:"sk10",country:"SK",label:"10denní",kind:"short",validFrom:"2027-01-01",validUntil:"2027-01-10",price:10,currency:"EUR",rate:25};
 const u={id:"use-1",garageId:"auto-1",vehicleName:"Auto",slotId:"car-1",vignette:short,payerId:"p1"};
 const t={...blankTrip(),id:"trip1",start:"2027-01-03",end:"2027-01-03",people:[{id:"p1",name:"A",vehicleId:"car-1"},{id:"p2",name:"B",vehicleId:"car-2"},{id:"p3",name:"C",vehicleId:"car-2"}],vehicles:[{id:"car-1",name:"Auto",consumption:0,fuelPrice:0},{id:"car-2",name:"Auto 2",consumption:0,fuelPrice:0}],vignetteUses:[u]};
 assert.equal(inclusiveDays(short.validFrom,short.validUntil),10);
 assert.equal(allocation(t,u).planned,250);assert.equal(allocation(t,u).days,1);assert.equal(allocation(t,{...u,noCharge:true}).planned,0);
 assert.equal(allocation({...t,start:"2027-01-09",end:"2027-01-15"},u).planned,250);
 assert.ok(allocation({...t,start:"2027-01-11",end:"2027-01-15"},u).error);
 assert.equal(validity(short,"2027-01-10"),"Platná");assert.equal(validity(short,"2027-01-11"),"Vypršela");
 assert.ok(validateVignette({...short,validUntil:"2027-02-30"}));assert.ok(validateVignette({...short,rate:0}));
 const annual={...short,id:"annual",kind:"annual",label:"Roční",validFrom:"2027-01-01",validUntil:"2027-12-31",price:3650,currency:"CZK",rate:1};
 const y={...u,id:"use-year",vignette:annual};const week={...t,start:"2027-02-01",end:"2027-02-07",vignetteUses:[y]};
 assert.equal(allocation(week,y).planned,70);assert.equal(allocation(week,{...y,daysUsed:3}).planned,30);assert.ok(allocation(week,{...y,daysUsed:8}).error);
 assert.equal(allocation(week,{...y,useFrom:"2027-02-02",useUntil:"2027-02-04"}).planned,30);
 assert.equal(allocation({...week,start:"2026-12-30",end:"2027-01-03"},y).planned,30);
 assert.equal(inclusiveDays("2028-01-01","2028-12-31"),366);assert.equal(annualEnd("2028-01-01"),"2028-12-31");
 assert.equal(allocation({...week,start:"2028-02-01",end:"2028-02-07"},{...y,vignette:{...annual,validFrom:"2028-01-01",validUntil:"2028-12-31",price:3660}}).planned,70);
 assert.equal(otherShortUse([t],"trip2","auto-1","sk10")?.id,t.id);
 assert.equal(otherShortUse([{...t,vignetteUses:[{...u,noCharge:true}]}],"trip2","auto-1","sk10"),undefined);
 assert.ok(overlapAnnualUse([week],{...week,id:"trip2"},y));
 const settled={...t,vignetteUses:[{...u,actualCzk:250,actualDays:1}]};const s=splitSummary(settled,0);
 assert.equal(s.planned,25000);assert.equal(s.actual,25000);assert.deepEqual(s.rows.map(r=>r.planned),[8334,8333,8333]);assert.equal(s.rows[1].share,8333);assert.equal(s.transfers.reduce((a,x)=>a+x.amount,0),16666);
 assert.equal(vignetteCosts({...settled,start:"2027-01-20",end:"2027-01-20"})[0].actual,250);
 console.log("Vignettes: whole short-term charge, inclusive annual proration, leap year, validity, reuse, all-participant split, frozen settlement passed.");
} finally{rmSync(tmp,{recursive:true,force:true})}
