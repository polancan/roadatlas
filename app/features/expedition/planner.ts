import {getRoute,routePolicy,plannedRouteKey,type Route,type RoutePolicy,type Trip} from "../../model";
import type {Stay} from "../../stay-model";
import {splitSummary} from "../../split-model";
import {projectPoint,type RoadPath} from "./geometry";
import type {FuelPlan,Place,Variant,VariantExtra,Journey} from "./model";

export function variantTrip(t:Trip,variant:Variant):Trip{
 if(variant==="current")return {...t};
 const alter=(p:Partial<RoutePolicy>|undefined):RoutePolicy=>({...routePolicy(p),...(variant==="fast"?{highways:"prefer" as const}:variant==="avoid-tolls"?{tolls:"avoid" as const}:variant==="avoid-highways-tolls"?{highways:"avoid" as const,tolls:"avoid" as const}:variant==="avoid-ferries"?{ferries:"avoid" as const}:{highways:"avoid" as const})});
 const defaults=alter(t.routing?.defaults),legs=Object.fromEntries(Object.entries(t.routing?.legs||{}).map(([key,l])=>[key,{...l,...(!l.ferry&&l.policy?{policy:alter(l.policy)}:{})}]));
 return {...t,route:undefined,routing:{defaults,legs}};
}
export function validVariant(t:Trip,r:Route){return r.signature===plannedRouteKey(t)}
export function comparison(t:Trip,r:Route,extra?:VariantExtra,stays:Stay[]=[]){
 const roadKm=r.roadKm??(r.legs?.some(l=>l.ferry)||r.ferryKm?undefined:r.km);
 // Use the existing budget logic, including per-vehicle manually overridden km
 // and prorated vignettes. Other planned costs are kept fixed. Extras are
 // incremental, not a second copy of already recorded tolls or ferry costs.
 const summary=splitSummary(t,roadKm??0,stays);
 const fixed=(summary.planned-summary.groups.fuel.planned)/100;
 const fuel=roadKm===undefined&&!summary.manualFuel?null:summary.groups.fuel.planned/100;
 const total=fuel===null?null:fixed+fuel+(extra?.tolls||0)+(extra?.other||0);
 return {roadKm,km:r.km,hours:r.hours,fuel,fixed,total,tolls:extra?.tolls,other:extra?.other,manualKm:t.vehicles?.some(v=>!!v.manualKm)||false,unpricedFerry:r.legs?.some(l=>l.ferry)||false,unknownToll:r.legs?.some(l=>l.toll!==false)??true};
}
export function candidatePlaces(path:RoadPath|null,places:Place[]){return places.map(place=>({place,projection:projectPoint(path,place.coord)})).sort((a,b)=>(a.projection?.offsetKm??Infinity)-(b.projection?.offsetKm??Infinity))}
type Node={place?:Place;km:number;offset:number;price:number;known:boolean};
export type FuelStep={place?:Place;km:number;offset:number;segmentKm:number;purchase:number;unitPrice:number;cost:number;priceKnown:boolean;rangeRemaining:number};
export type FuelResult={status:"ok"|"gap"|"no-route";steps:FuelStep[];totalCost:number|null;quantity:number|null;maxReachKm:number;usableRangeKm:number;candidateCount:number;unknownCount:number};
// Dynamic programming on stations in trip order. Only explicitly tagged/saved
// compatible stations are candidates; unknown fuel availability isn't assumed.
// Detour offsets are straight-line estimates and must be checked before departure.
export function planFuel(path:RoadPath|null,places:Place[],p:FuelPlan):FuelResult{
 const base={steps:[] as FuelStep[],totalCost:null,quantity:null,maxReachKm:0,usableRangeKm:p.fullRangeKm-p.reserveKm,candidateCount:0,unknownCount:0};
 if(!path)return {...base,status:"no-route"};
 if(path.km===0)return {...base,status:"ok",totalCost:0,quantity:0};
 if(!path.segments.length)return {...base,status:"no-route"};
 const candidates=candidatePlaces(path,places.filter(x=>x.kind==="fuel"||x.kind==="charging")).filter(x=>x.projection&&x.projection.offsetKm<=p.maxOffsetKm&&x.projection.km>0.01&&x.projection.km<path.km-.01);
 const nodes:Node[]=[{km:0,offset:0,price:p.fallbackPrice,known:false},...candidates.filter(x=>x.place.energies.includes(p.energy)).map(({place,projection})=>{const price=place.prices[p.energy];return {place,km:projection!.km,offset:projection!.offsetKm,price:price?price.amount*price.rate:p.fallbackPrice,known:!!price}}).sort((a,b)=>a.km-b.km),{km:path.km,offset:0,price:p.fallbackPrice,known:false}];
 const n=nodes.length,cost=Array(n).fill(Infinity),prev=Array(n).fill(-1),counts=Array(n).fill(Infinity);cost[0]=0;counts[0]=0;let maxReach=0;
 const edge=(a:Node,b:Node)=>Math.max(0,b.km-a.km)+a.offset+b.offset;
 for(let i=0;i<n-1;i++){if(!Number.isFinite(cost[i]))continue;const allowed=(i===0?p.startingRangeKm:p.fullRangeKm)-p.reserveKm;maxReach=Math.max(maxReach,Math.min(path.km,nodes[i].km+Math.max(0,allowed-nodes[i].offset)));
  for(let j=i+1;j<n;j++){const km=edge(nodes[i],nodes[j]);if(km>allowed+1e-8)continue;const c=cost[i]+km*p.consumption/100*nodes[j].price,ct=counts[i]+1;if(c<cost[j]-1e-7||Math.abs(c-cost[j])<=1e-7&&ct<counts[j]){cost[j]=c;counts[j]=ct;prev[j]=i}}
 }
 const stats={...base,maxReachKm:maxReach,candidateCount:n-2,unknownCount:candidates.length-(n-2)};
 if(!Number.isFinite(cost[n-1]))return {...stats,status:"gap"};
 const steps:FuelStep[]=[];let total=0,qty=0;
 for(let j=n-1;j>0;){const i=prev[j],node=nodes[j],km=edge(nodes[i],node),purchase=km*p.consumption/100,amount=purchase*node.price;steps.unshift({place:node.place,km:node.km,offset:node.offset,segmentKm:km,purchase,unitPrice:node.price,cost:amount,priceKnown:node.known,rangeRemaining:(i===0?p.startingRangeKm:p.fullRangeKm)-km});total+=amount;qty+=purchase;j=i}
 return {...stats,status:"ok",steps,totalCost:total,quantity:qty,maxReachKm:path.km};
}
