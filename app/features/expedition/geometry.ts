import type {Coord,Route} from "../../model";
import {distanceKm} from "../../route-engine";
import type {Zone} from "./model";
type Segment={a:Coord;b:Coord;from:number;km:number;leg:number};
const eps=1e-10;
const cross=(a:Coord,b:Coord,c:Coord)=>(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
const between=(a:Coord,b:Coord,c:Coord)=>Math.abs(cross(a,b,c))<eps&&c[0]>=Math.min(a[0],b[0])-eps&&c[0]<=Math.max(a[0],b[0])+eps&&c[1]>=Math.min(a[1],b[1])-eps&&c[1]<=Math.max(a[1],b[1])+eps;
export function intersects(a:Coord,b:Coord,c:Coord,d:Coord){
 if(between(a,b,c)||between(a,b,d)||between(c,d,a)||between(c,d,b))return true;
 return (cross(a,b,c)>0)!==(cross(a,b,d)>0)&&(cross(c,d,a)>0)!==(cross(c,d,b)>0);
}
export function inRing(p:Coord,ring:Coord[]){let inside=false;for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i];if(between(a,b,p))return true;if((a[0]>p[0])!==(b[0]>p[0])&&p[1]<(b[1]-a[1])*(p[0]-a[0])/(b[0]-a[0])+a[1])inside=!inside}return inside}
export function inPolygon(p:Coord,rings:Coord[][]){return inRing(p,rings[0])&&!rings.slice(1).some(r=>inRing(p,r))}
function segmentHits(a:Coord,b:Coord,poly:Coord[][]){
 if(inPolygon(a,poly)||inPolygon(b,poly))return true;
 // Treat contact with any edge conservatively as a possible crossing.
 return poly.some(r=>r.slice(1).some((c,i)=>intersects(a,b,r[i],c)));
}
function validCoord(p:Coord){return Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=85&&Math.abs(p[1])<=180}
function validIndex(v:unknown,limit:number):v is number{return Number.isInteger(v)&&Number(v)>=0&&Number(v)<limit}
export type RoadPath={segments:Segment[];km:number};
// Calibrate the simplified, stored road geometry to the provider's road kilometres.
// Never silently treat ferry arcs as road distance or assume unavailable splits.
export function roadPath(route?:Route):RoadPath|null{
 if(!route||route.geometry.length<2||route.geometry.some(p=>!validCoord(p)))return null;
 const geometry=route.geometry,segments:Segment[]=[];let total=0;
 const parts=route.legs?.length?route.legs:[{km:route.km,roadKm:route.roadKm??(route.ferryKm?undefined:route.km),startIndex:0,endIndex:geometry.length-1,ferry:!!route.ferryKm,ferryRanges:[]}];
 for(let k=0;k<parts.length;k++){
  const l=parts[k],a=l.startIndex,b=l.endIndex,km=l.roadKm??(l.ferry===true?undefined:l.km);
  if(!validIndex(a,geometry.length)||!validIndex(b,geometry.length)||a>=b||km===undefined||!Number.isFinite(km)||km<0||l.ferry&&!(l.ferryRanges?.length))return null;
  const ferry=l.ferryRanges||[];
  if(ferry.some(f=>!validIndex(f.start,geometry.length)||!validIndex(f.end,geometry.length)||f.start<a||f.end>b||f.start>=f.end))return null;
  const items:{a:Coord;b:Coord;length:number}[]=[];
  for(let i=a;i<b;i++){if(ferry.some(f=>i>=f.start&&i<f.end))continue;const p=geometry[i],q=geometry[i+1];if(Math.abs(p[1]-q[1])>180)return null;const length=distanceKm(p,q);if(length>0)items.push({a:p,b:q,length})}
  const length=items.reduce((s,i)=>s+i.length,0);
  if(km>0&&!length||length>0&&km===0)return null;
  let from=total;
  for(const item of items){const d=km*item.length/length;segments.push({a:item.a,b:item.b,from,km:d,leg:k});from+=d}
  total+=km;
 }
 return {segments,km:total};
}
export function zoneCrossings(path:RoadPath|null,zone:Zone):number[]|null{
 if(!path)return null;
 const boxes=zone.polygons.map(poly=>{const p=poly[0];return {poly,south:Math.min(...p.map(v=>v[0])),north:Math.max(...p.map(v=>v[0])),west:Math.min(...p.map(v=>v[1])),east:Math.max(...p.map(v=>v[1]))}});
 return [...new Set(path.segments.filter(({a,b})=>boxes.some(z=>Math.max(a[0],b[0])>=z.south&&Math.min(a[0],b[0])<=z.north&&Math.max(a[1],b[1])>=z.west&&Math.min(a[1],b[1])<=z.east&&segmentHits(a,b,z.poly))).map(s=>s.leg))];
}
export type Projected={km:number;offsetKm:number;leg:number};
// Local tangent plane projection only for short offsets; distance is straight-line
// distance to sampled route, not a detour on the road network.
export function projectPoint(path:RoadPath|null,p:Coord):Projected|null{
 if(!path||!validCoord(p)||!path.segments.length)return null;
 let best:Projected|null=null;
 for(const s of path.segments){const scale=Math.cos(p[0]*Math.PI/180);if(Math.abs(s.a[1]-p[1])>180||Math.abs(s.b[1]-p[1])>180)continue;const ax=(s.a[1]-p[1])*scale,ay=s.a[0]-p[0],bx=(s.b[1]-p[1])*scale,by=s.b[0]-p[0],dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/d)):0;
  const q:Coord=[s.a[0]+(s.b[0]-s.a[0])*t,s.a[1]+(s.b[1]-s.a[1])*t],offset=distanceKm(p,q);
  if(!best||offset<best.offsetKm)best={km:s.from+s.km*t,offsetKm:offset,leg:s.leg};
 }
 return best;
}
// Pick a public search centre at an explicitly chosen kilometre on the route.
export function positionAtKm(path:RoadPath|null,km:number):Coord|null{
 if(!path||!path.segments.length||!Number.isFinite(km)||km<0||km>path.km+1e-8)return null;
 const s=path.segments.find(s=>km<=s.from+s.km+1e-8)||path.segments.at(-1)!;
 const t=s.km>0?Math.max(0,Math.min(1,(km-s.from)/s.km)):0;
 return [s.a[0]+(s.b[0]-s.a[0])*t,s.a[1]+(s.b[1]-s.a[1])*t];
}
