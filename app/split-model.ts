import type {Trip} from "./model";
import {allTripCosts} from "./vignette-model";
export const cents=(n:number)=>Math.max(0,Math.round((Number.isFinite(n)?n:0)*100));
export const currency=(n:number)=>new Intl.NumberFormat("cs-CZ",{style:"currency",currency:"CZK",minimumFractionDigits:2}).format(n/100);
export function equalSplit(total:number,ids:string[]){const result:Record<string,number>={};if(!ids.length)return result;const n=Math.floor(total/ids.length),rest=total%ids.length;ids.forEach((id,i)=>result[id]=n+(i<rest?1:0));return result}
export function splitSummary(trip:Trip,km:number){
 const people=trip.people||[],vehicles=trip.vehicles||[],ids=people.map(p=>p.id),rows=people.map(p=>({...p,planned:0,paid:0,share:0,balance:0}));
 let planned=0,actual=0,unallocatedPlanned=0,unallocatedActual=0,fuel=0;
 const allocate=(amount:number,targets:string[],field:"planned"|"share")=>{const values=equalSplit(amount,targets);for(const r of rows)r[field]+=values[r.id]||0};
 const fuelFor=(v:{manualKm?:number;consumption:number;fuelPrice:number})=>cents((v.manualKm||km)*v.consumption/100*v.fuelPrice);
 if(vehicles.length){for(const v of vehicles){const f=fuelFor(v);fuel+=f;const occupants=people.filter(p=>p.vehicleId===v.id).map(p=>p.id);if(occupants.length)allocate(f,occupants,"planned");else unallocatedPlanned+=f}}
 else{fuel=cents(km*trip.consumption/100*trip.fuelPrice);if(ids.length)allocate(fuel,ids,"planned");else unallocatedPlanned+=fuel}
 planned+=fuel;
 for(const c of allTripCosts(trip)){const p=cents(c.planned),a=cents(c.actual),targets=c.splitIds===undefined?ids:ids.filter(id=>c.splitIds!.includes(id));planned+=p;actual+=a;if(targets.length)allocate(p,targets,"planned");else unallocatedPlanned+=p;
 const payer=rows.find(r=>r.id===c.payerId);if(a&&payer&&targets.length){payer.paid+=a;allocate(a,targets,"share")}else unallocatedActual+=a;
 }
 for(const r of rows)r.balance=r.paid-r.share;
 const creditors=rows.filter(r=>r.balance>0).map(r=>({name:r.name,amount:r.balance})),debtors=rows.filter(r=>r.balance<0).map(r=>({name:r.name,amount:-r.balance}));
 const transfers:{from:string;to:string;amount:number}[]=[];let i=0,j=0;while(i<debtors.length&&j<creditors.length){const a=Math.min(debtors[i].amount,creditors[j].amount);if(a>0)transfers.push({from:debtors[i].name,to:creditors[j].name,amount:a});debtors[i].amount-=a;creditors[j].amount-=a;if(!debtors[i].amount)i++;if(!creditors[j].amount)j++}
 return {rows,planned,actual,fuel,unallocatedPlanned,unallocatedActual,transfers};
}
