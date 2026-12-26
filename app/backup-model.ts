import {cleanContact} from "./features/accounts/model";
import type {State} from "./model";

// Validate imported JSON before replacing a workspace. Preserve extra fields and the
// existing version-1 format; reject malformed nested records that would crash UI.
export const MAX_STATE_LENGTH=900000;
export const MAX_BACKUP_FILE_BYTES=3000000;
type Rec=Record<string,unknown>;
type Rule=(value:unknown,path:string)=>void;
const fail=(p:string):never=>{throw Error("Neplatná záloha RoadAtlas: "+p+".")};
const string:Rule=(v,p)=>{if(typeof v!=="string")fail(p)};
const number:Rule=(v,p)=>{if(typeof v!=="number"||!Number.isFinite(v))fail(p)};
const bool:Rule=(v,p)=>{if(typeof v!=="boolean")fail(p)};
const id:Rule=(v,p)=>{string(v,p);if(!(v as string).length||String(v).length>255)fail(p)};
const whole:Rule=(v,p)=>{number(v,p);if(!Number.isSafeInteger(v))fail(p)};
const nonnegative:Rule=(v,p)=>{number(v,p);if((v as number)<0)fail(p)};
const oneOf=(...options:string[]):Rule=>(v,p)=>{if(typeof v!=="string"||!options.includes(v))fail(p)};
const optional=(r:Rule):Rule=>(v,p)=>{if(v!==undefined)r(v,p)};
const nullable=(r:Rule):Rule=>(v,p)=>{if(v!==null)r(v,p)};
const record=(v:unknown,p:string):Rec=>{if(!v||typeof v!=="object"||Array.isArray(v))fail(p);return v as Rec};
const shape=(rules:Record<string,Rule>):Rule=>(v,p)=>{const a=record(v,p);for(const [key,r] of Object.entries(rules))r(a[key],p+"."+key)};
const list=(r:Rule,uniqueIds=false):Rule=>(v,p)=>{if(!Array.isArray(v))fail(p);const a=v as unknown[],ids=new Set<unknown>();a.forEach((item,i)=>{r(item,p+"["+i+"]");if(uniqueIds){const key=record(item,p).id;if(ids.has(key))fail(p+" (duplicitní identifikátor)");ids.add(key)}})};
const dictionary=(r:Rule):Rule=>(v,p)=>{for(const [key,value] of Object.entries(record(v,p))){if(["__proto__","constructor","prototype"].includes(key))fail(p);r(value,p+"."+key)}};
const lat:Rule=(v,p)=>{number(v,p);if(Math.abs(v as number)>90)fail(p)};
const lng:Rule=(v,p)=>{number(v,p);if(Math.abs(v as number)>180)fail(p)};
const day:Rule=(v,p)=>{whole(v,p);if((v as number)<1||(v as number)>365)fail(p)};
const coord:Rule=(v,p)=>{if(!Array.isArray(v)||v.length!==2)fail(p);const a=v as unknown[];lat(a[0],p+"[0]");lng(a[1],p+"[1]")};
const country:Rule=(v,p)=>{string(v,p);if(!/^[A-Z]{2}$/.test(v as string))fail(p)};
const textList=list(string);
const stop=shape({id,name:string,lat,lng,day,time:string,kind:string,note:string,visitedOn:optional(string),planStopId:optional(string),photoIds:optional(textList),source:optional(string)});
const cost=shape({id,name:string,category:string,planned:nonnegative,actual:nonnegative,payerId:optional(string),splitIds:optional(textList),currency:optional(string),foreignPlanned:optional(nonnegative),foreignActual:optional(nonnegative),exchangeRate:optional(nonnegative),rateDate:optional(string),date:optional(string),fuelId:optional(string)});
const policy=shape({highways:oneOf("allow","prefer","avoid"),tolls:oneOf("allow","avoid"),ferries:oneOf("allow","prefer","avoid")});
const ferry=shape({name:string,operator:optional(string),departure:optional(string),minutes:nonnegative,checkinMinutes:nonnegative,km:optional(nonnegative),priceCzk:optional(nonnegative),reservationUrl:optional(string),note:optional(string)});
const routeLeg=shape({km:nonnegative,hours:nonnegative,roadKm:optional(nonnegative),ferryKm:optional(nonnegative),ferryHours:optional(nonnegative),motorway:optional(bool),toll:optional(bool),ferry:optional(bool),ferryNames:optional(textList),provider:optional(string),startIndex:optional(whole),endIndex:optional(whole),ferryRanges:optional(list(shape({start:whole,end:whole}))),manual:optional(ferry),distanceEstimated:optional(bool),warnings:optional(textList)});
const route=shape({geometry:list(coord),km:nonnegative,hours:nonnegative,signature:string,legs:optional(list(routeLeg)),roadKm:optional(nonnegative),ferryKm:optional(nonnegative),calculatedAt:optional(string)});
const vignette=shape({id,country,label:string,kind:oneOf("short","annual"),validFrom:string,validUntil:string,price:nonnegative,currency:string,rate:nonnegative,purchaseDate:optional(string),rateDate:optional(string),note:optional(string),archived:optional(bool)});
const trip=shape({id,name:string,start:string,end:string,status:oneOf("planned","done","idea"),description:string,notes:string,stops:list(stop,true),route:optional(route),routing:optional(shape({defaults:optional(policy),legs:optional(dictionary(shape({policy:optional(policy),ferry:optional(ferry)})))})),consumption:nonnegative,fuelPrice:nonnegative,manualKm:nonnegative,costs:list(cost,true),checklist:list(shape({id,label:string,done:bool}),true),demo:optional(bool),actualStops:optional(list(stop,true)),actualRoute:optional(route),actualKm:optional(nonnegative),people:optional(list(shape({id,name:string,vehicleId:optional(string),contact:optional((v,p)=>{try{cleanContact(v)}catch{fail(p)}}),accountId:optional(id)}),true)),vehicles:optional(list(shape({id,name:string,consumption:nonnegative,fuelPrice:nonnegative,manualKm:optional(nonnegative),garageId:optional(string)}),true)),tracks:optional(list(shape({id,name:string,segments:list(list(coord)),km:nonnegative,pointCount:whole,start:optional(string),end:optional(string)}),true)),fuelLogs:optional(list(shape({id,vehicleId:string,date:string,odometer:nonnegative,litres:nonnegative,amount:nonnegative,currency:string,rate:nonnegative,rateDate:optional(string),full:bool,note:string,costId:string,phase:optional(oneOf("start","fill","end")),receiptId:optional(string)}),true)),vignetteUses:optional(list(shape({id,garageId:string,vehicleName:string,slotId:string,vignette,useFrom:optional(string),useUntil:optional(string),daysUsed:optional(nonnegative),noCharge:optional(bool),payerId:optional(string),actualCzk:optional(nonnegative),actualDays:optional(nonnegative)}),true)),defaultGarageId:optional(string),orphanGarageIds:optional(dictionary(string))});
const stay=shape({id,tripId:string,name:string,city:string,address:string,checkin:string,checkout:string,status:oneOf("planned","booked","done","cancelled"),cost:nullable(nonnegative),currency:string,provider:string,url:string,rating:nullable(number),note:string,billing:optional(shape({mode:oneOf("auto","linked","excluded"),rate:optional(nonnegative),rateDate:optional(string),actualCzk:optional(nonnegative),payerId:optional(string),splitIds:optional(textList),linkedCostId:optional(id)}))});
const state=shape({version:(v,p)=>{if(v!==1)fail(p)},trips:list(trip,true),visited:list(shape({code:country,date:string,note:string})),ideas:list(shape({id,name:string,country:string,note:string}),true),stays:optional(list(stay,true)),garage:optional(list(shape({id,name:string,note:optional(string),archived:optional(bool),vignettes:optional(list(vignette,true))}),true))});
export function parseBackup(text:string):State{
 if(text.length>MAX_BACKUP_FILE_BYTES)throw Error("Záloha je příliš velká (max. 3 MB).");
 let value:unknown;try{value=JSON.parse(text.replace(/^\uFEFF/,""))}catch{throw Error("Soubor není platný JSON.")}
 state(value,"data");
 if(JSON.stringify(value).length>MAX_STATE_LENGTH)throw Error("Záloha překračuje kapacitu jednoho prostoru (900 000 znaků). Data nebyla změněna.");
 return value as State;
}
