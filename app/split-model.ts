import type {Trip} from "./model";
import type {Stay} from "./stay-model";
import {allTripCosts,costGroup,COST_GROUPS,type CostGroup} from "./trip-costs";
export const cents=(n:number)=>Math.max(0,Math.round((Number.isFinite(n)?n:0)*100));
export const currency=(n:number)=>new Intl.NumberFormat("cs-CZ",{style:"currency",currency:"CZK",minimumFractionDigits:2}).format(n/100);
export function equalSplit(total:number,ids:string[]){const result:Record<string,number>=Object.create(null);if(!ids.length)return result;const n=Math.floor(total/ids.length),rest=total%ids.length;ids.forEach((id,i)=>result[id]=n+(i<rest?1:0));return result}
const groupAmounts=()=>Object.fromEntries(COST_GROUPS.map(g=>[g,0])) as Record<CostGroup,number>;
export function splitSummary(trip:Trip,km:number,stays:Stay[]=[]){
 const people=trip.people||[],vehicles=trip.vehicles||[],ids=people.map(p=>p.id),rows=people.map(p=>({...p,planned:0,paid:0,share:0,balance:0,shares:groupAmounts()}));
 const groups=Object.fromEntries(COST_GROUPS.map(g=>[g,{planned:0,actual:0,unallocatedPlanned:0,unallocatedActual:0}])) as Record<CostGroup,{planned:number;actual:number;unallocatedPlanned:number;unallocatedActual:number}>;
 const costs=allTripCosts(trip,stays);
 let planned=0,actual=0,unallocatedPlanned=0,unallocatedActual=0,fuel=0;
 const allocate=(amount:number,targets:string[],field:"planned"|"share",group:CostGroup)=>{const values=equalSplit(amount,targets);for(const r of rows){const portion=values[r.id]||0;r[field]+=portion;if(field==="share")r.shares[group]+=portion}};
 const fuelFor=(v:{manualKm?:number;consumption:number;fuelPrice:number})=>cents((v.manualKm||km)*v.consumption/100*v.fuelPrice);
 const manualFuel=costs.some(c=>costGroup(c)==="fuel"&&c.planned>0);
 const estimate=(amount:number,targets:string[])=>{fuel+=amount;if(manualFuel)return;planned+=amount;groups.fuel.planned+=amount;if(targets.length)allocate(amount,targets,"planned","fuel");else{unallocatedPlanned+=amount;groups.fuel.unallocatedPlanned+=amount}};
 if(vehicles.length){for(const v of vehicles)estimate(fuelFor(v),people.filter(p=>p.vehicleId===v.id).map(p=>p.id))}
 else estimate(cents(km*trip.consumption/100*trip.fuelPrice),ids);
 for(const c of costs){const g=costGroup(c),p=cents(c.planned),a=cents(c.actual),targets=c.splitIds===undefined?ids:ids.filter(id=>c.splitIds!.includes(id));planned+=p;actual+=a;groups[g].planned+=p;groups[g].actual+=a;if(targets.length)allocate(p,targets,"planned",g);else{unallocatedPlanned+=p;groups[g].unallocatedPlanned+=p}
 const payer=rows.find(r=>r.id===c.payerId);if(a&&payer&&targets.length){payer.paid+=a;allocate(a,targets,"share",g)}else{unallocatedActual+=a;groups[g].unallocatedActual+=a}
 }
 for(const r of rows)r.balance=r.paid-r.share;
 const creditors=rows.filter(r=>r.balance>0).map(r=>({name:r.name,id:r.id,amount:r.balance})),debtors=rows.filter(r=>r.balance<0).map(r=>({name:r.name,id:r.id,amount:-r.balance}));
 const transfers:{from:string;to:string;fromId:string;toId:string;amount:number}[]=[];let i=0,j=0;while(i<debtors.length&&j<creditors.length){const a=Math.min(debtors[i].amount,creditors[j].amount);if(a>0)transfers.push({from:debtors[i].name,to:creditors[j].name,fromId:debtors[i].id,toId:creditors[j].id,amount:a});debtors[i].amount-=a;creditors[j].amount-=a;if(!debtors[i].amount)i++;if(!creditors[j].amount)j++}
 return {rows,planned,actual,fuel,manualFuel,groups,unallocatedPlanned,unallocatedActual,transfers};
}
