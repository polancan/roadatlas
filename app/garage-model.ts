import type {State,Trip,FuelLog,GarageVehicle} from "./model";
import {fuelSummary} from "./travel-tools-model";
export function vehicleSlots(trip:Trip){
 const v=trip.vehicles||[],ids=new Set([...(trip.fuelLogs||[]).map(l=>l.vehicleId),...v.map(x=>x.id),...Object.keys(trip.orphanGarageIds||{})]);
 if(!v.length||trip.defaultGarageId||ids.has("default"))ids.add("default");
 return [...ids].map(id=>({id,name:id==="default"?"Výchozí vozidlo":v.find(x=>x.id===id)?.name||"Dříve evidované vozidlo",garageId:id==="default"?trip.defaultGarageId:(v.find(x=>x.id===id)?.garageId||trip.orphanGarageIds?.[id]),logs:(trip.fuelLogs||[]).filter(l=>l.vehicleId===id)}));
}
export function vehicleHistory(state:State,vehicle:GarageVehicle){
 const trips=state.trips.flatMap(t=>vehicleSlots(t).filter(s=>s.garageId===vehicle.id).map(s=>({trip:t,slot:s,summary:fuelSummary(s.logs)})));
 const intervals=trips.filter(t=>t.summary.consumption!==null);
 const km=intervals.reduce((a,t)=>a+t.summary.km,0),litres=intervals.reduce((a,t)=>a+t.summary.consumedLitres,0);
 const purchased=trips.reduce((a,t)=>a+t.summary.litres,0),cost=trips.reduce((a,t)=>a+t.summary.cost,0);
 const entries=trips.flatMap(t=>t.slot.logs.map(l=>({trip:t.trip,log:l}))).sort((a,b)=>b.log.date.localeCompare(a.log.date)||b.log.odometer-a.log.odometer);
 return {trips,km,litres,consumption:km>0?100*litres/km:null,purchased,cost,entries};
}
export function linkVehicle(state:State,tripId:string,slotId:string,garageId:string){
 const garage=state.garage||[];
 if(garageId&&!garage.some(v=>v.id===garageId&&!v.archived))throw Error("Vozidlo není v aktivní garáži.");
 return {...state,trips:state.trips.map(t=>{if(t.id!==tripId)return t;
 if(garageId&&vehicleSlots(t).some(s=>s.id!==slotId&&s.garageId===garageId))throw Error("Toto vozidlo už je na stejném výletu přiřazeno.");
 if(slotId==="default")return {...t,defaultGarageId:garageId||undefined};if((t.vehicles||[]).some(v=>v.id===slotId))return {...t,vehicles:(t.vehicles||[]).map(v=>v.id===slotId?{...v,garageId:garageId||undefined}:v)};const orphan={...(t.orphanGarageIds||{})};if(garageId)orphan[slotId]=garageId;else delete orphan[slotId];return {...t,orphanGarageIds:orphan}
 })};
}
