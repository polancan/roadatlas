import type {Cost,Trip,Vignette,VignetteUse} from "./model";
import {countryName} from "./model";
const DAY=86400000;
export function dateNumber(s:string){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const n=Date.parse(s+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n/DAY:NaN;}
export function inclusiveDays(from:string,until:string){const a=dateNumber(from),b=dateNumber(until);return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?b-a+1:0;}
export function addDays(from:string,days:number){const a=dateNumber(from);return Number.isFinite(a)&&Number.isInteger(days)?new Date((a+days)*DAY).toISOString().slice(0,10):"";}
export function annualEnd(from:string){const a=dateNumber(from);if(!Number.isFinite(a))return "";const d=new Date(a*DAY),year=d.getUTCFullYear()+1,month=d.getUTCMonth(),day=d.getUTCDate(),last=new Date(Date.UTC(year,month+1,0)).getUTCDate();return addDays(new Date(Date.UTC(year,month,Math.min(day,last))).toISOString().slice(0,10),-1);}
export const todayDate=()=>new Date().toLocaleDateString("sv-SE");
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export function validateVignette(v:Vignette){if(!/^[A-Z]{2}$/.test(v.country)||!v.label.trim())return "Vyberte zemi a zadejte název známky.";if(!inclusiveDays(v.validFrom,v.validUntil))return "Zadejte platnost od–do včetně posledního dne.";if(!["short","annual"].includes(v.kind))return "Zvolte způsob rozúčtování.";if(!Number.isFinite(v.price)||v.price<0||!Number.isFinite(v.rate)||v.rate<=0||v.currency==="CZK"&&v.rate!==1||!/^[A-Z]{3}$/.test(v.currency)||!Number.isFinite(v.price*v.rate)||v.price*v.rate>1e9)return "Zkontrolujte cenu, měnu a použitý kurz.";return "";}
export function validity(v:Vignette,now=todayDate()){const d=dateNumber(now),a=dateNumber(v.validFrom),b=dateNumber(v.validUntil);return !Number.isFinite(d)||!Number.isFinite(a)||!Number.isFinite(b)||b<a?"Neplatné datum":d<a?"Budoucí platnost":d>b?"Vypršela":"Platná";}
export function vignetteTitle(v:Vignette){return countryName(v.country)+" – "+v.label;}
export function allocation(t:Pick<Trip,"start"|"end">,u:VignetteUse){
 const v=u.vignette,validDays=inclusiveDays(v.validFrom,v.validUntil),total=Number.isFinite(v.price*v.rate)?round(v.price*v.rate):0,from=t.start,until=t.end||t.start;
 const base={total,validDays,days:0,overlapDays:0,planned:0,foreignPlanned:0,from:"",until:"",error:""};
 const problem=validateVignette(v);if(problem)return {...base,error:problem};
 if(!inclusiveDays(from,until))return {...base,error:"Doplňte termín výletu."};
 const uFrom=u.useFrom||from,uUntil=u.useUntil||until;
 if(!inclusiveDays(uFrom,uUntil))return {...base,error:"Zkontrolujte dny využití známky."};
 const start=[from,uFrom,v.validFrom].sort().at(-1)!,end=[until,uUntil,v.validUntil].sort()[0],overlapDays=inclusiveDays(start,end);
 if(!overlapDays)return {...base,error:"Platnost známky se nepřekrývá s vybranými dny výletu."};
 const days=v.kind==="annual"&&u.daysUsed!==undefined?u.daysUsed:overlapDays;
 if(!Number.isInteger(days)||days<1||days>overlapDays)return {...base,from:start,until:end,overlapDays,error:"Počet dnů musí být od 1 do "+overlapDays+"."};
 const ratio=u.noCharge?0:v.kind==="annual"?days/validDays:1;
 return {...base,days,overlapDays,from:start,until:end,planned:round(v.price*v.rate*ratio),foreignPlanned:round(v.price*ratio)};
}
export function otherShortUse(trips:Trip[],tripId:string,garageId:string,vignetteId:string){return trips.find(t=>t.id!==tripId&&(t.vignetteUses||[]).some(u=>u.garageId===garageId&&u.vignette.id===vignetteId&&!u.noCharge&&(u.actualCzk!==undefined||allocation(t,u).planned>0)));}
export function overlapAnnualUse(trips:Trip[],trip:Trip,use:VignetteUse){const a=allocation(trip,use);if(a.error||use.noCharge)return undefined;return trips.find(t=>t.id!==trip.id&&(t.vignetteUses||[]).some(u=>{if(u.garageId!==use.garageId||u.vignette.id!==use.vignette.id||u.noCharge)return false;const b=allocation(t,u);return !b.error&&inclusiveDays(a.from>b.from?a.from:b.from,a.until<b.until?a.until:b.until)>0}));}
export function vignetteCosts(t:Trip):Cost[]{return (t.vignetteUses||[]).map(u=>{const a=allocation(t,u),v=u.vignette;return {id:"vignette:"+u.id,name:"Známka "+vignetteTitle(v)+" · "+u.vehicleName,category:"Mýto a známky",planned:a.planned,actual:Number.isFinite(u.actualCzk)&&!u.noCharge?Math.max(0,u.actualCzk!):0,payerId:u.payerId,currency:v.currency,exchangeRate:v.rate,rateDate:v.rateDate,foreignPlanned:a.foreignPlanned,foreignActual:Number.isFinite(u.actualCzk)&&v.rate>0?round(u.actualCzk!/v.rate):0,date:a.from||undefined};});}
export const allTripCosts=(t:Trip)=>[...t.costs,...vignetteCosts(t)];
