import {legKey,legPlan,uid,type Stop,type Trip} from "../../model";
import {poiSchema,type Poi} from "./poi";
/** Atomic planned-only insertion. All candidates refer to original leg indices,
 * same-leg points are ordered by distance. Existing routing overrides are split
 * across the new legs, manual ferries cannot be interrupted. */
export function insertPoints(t:Trip,points:Poi[],makeId=uid):Trip{
 if(!points.length||points.length>12||t.stops.length+points.length>100)throw Error("Stop limit");
 const ids=new Set<string>();
 for(const p of points){poiSchema.parse(p);if(ids.has(p.id)||t.stops.some(s=>s.source==="advisor:"+p.id)||!t.stops[p.leg+1]||legPlan(t,t.stops[p.leg],t.stops[p.leg+1]).ferry)throw Error("Duplicate point or protected leg");ids.add(p.id)}
 const legs={...t.routing?.legs},stops:Stop[]=[];
 for(let i=0;i<t.stops.length;i++){const a=t.stops[i],b=t.stops[i+1];stops.push(a);
  const added=points.filter(p=>p.leg===i).sort((a,b)=>a.km-b.km).map(p=>({id:makeId(),name:p.name,lat:p.coord[0],lng:p.coord[1],day:a.day,time:"",kind:p.kind==="nature"?"Příroda":"Památka",note:"OpenStreetMap – ověřte dostupnost. https://www.openstreetmap.org/"+p.id.split("-").slice(1).join("/"),source:"advisor:"+p.id}));
  if(!added.length)continue;
  const previous=legs[legKey(a,b)];if(previous?.policy){delete legs[legKey(a,b)];const chain=[a,...added,b];for(let j=1;j<chain.length;j++)legs[legKey(chain[j-1],chain[j])]={policy:previous.policy}}
  stops.push(...added);
 }
 return {...t,stops,routing:{...t.routing,legs},route:undefined,demo:false};
}
