import {z} from "zod";
import type {Coord} from "../../model";
import {distanceKm} from "../../route-engine";
import {projectPoint,type RoadPath} from "../expedition/geometry";

export const POI_TYPES=["culture","museum","nature","leisure"] as const;
export type PoiType=typeof POI_TYPES[number];
export const poiSchema=z.object({id:z.string().regex(/^osm-(node|way|relation)-[0-9]+$/),name:z.string().min(1).max(150),kind:z.enum(POI_TYPES),coord:z.tuple([z.number().finite().min(-85).max(85),z.number().finite().min(-180).max(180)]),km:z.number().finite().min(0),offsetKm:z.number().finite().min(0).max(20),leg:z.number().int().min(0).max(99)}).strict();
export type Poi=z.infer<typeof poiSchema>;
export const poiLink=(p:Poi)=>"https://www.openstreetmap.org/"+p.id.split("-").slice(1).join("/");
const tags:Record<PoiType,string[]>={culture:['["historic"~"castle|monument|archaeological_site|ruins|fort|memorial"]','["tourism"="attraction"]["historic"]'],museum:['["tourism"~"^(museum|gallery)$"]'],nature:['["tourism"="viewpoint"]','["natural"~"^(waterfall|peak|cave_entrance)$"]','["waterway"="waterfall"]'],leisure:['["tourism"~"^(theme_park|zoo|aquarium|attraction)$"]','["leisure"="water_park"]']};
export const CORRIDOR_KM=150;
export function corridor(path:RoadPath,from:number){
 if(!Number.isFinite(from)||from<0||from>=path.km)throw Error("Invalid route section");
 const to=Math.min(path.km,from+CORRIDOR_KM),segments:RoadPath["segments"]=[];
 for(const s of path.segments){const a=Math.max(s.from,from),b=Math.min(s.from+s.km,to);if(b<=a||s.km<=0)continue;const at=(k:number):Coord=>[s.a[0]+(s.b[0]-s.a[0])*(k-s.from)/s.km,s.a[1]+(s.b[1]-s.a[1])*(k-s.from)/s.km];segments.push({a:at(a),b:at(b),from:a,km:b-a,leg:s.leg})}
 if(!segments.length)throw Error("No road geometry");
 return {segments,km:path.km};
}
export function corridorQuery(path:RoadPath,radius:number,kind:PoiType){
 if(![2,5,10].includes(radius)||!POI_TYPES.includes(kind))throw Error("Invalid search options");
 const lines:Coord[][]=[];
 for(const s of path.segments){const line=lines.at(-1);if(!line||distanceKm(line.at(-1)!,s.a)>.05)lines.push([s.a,s.b]);else line.push(s.b)}
 if(lines.length>12)throw Error("Too many disconnected road segments; shorten the route section");
 const query=lines.flatMap(line=>{
  const step=Math.max(1,Math.ceil((line.length-1)/60)),points=line.filter((_,i)=>i%step===0||i===line.length-1);
  const around="(around:"+radius*1000+","+points.flatMap(p=>p.map(x=>x.toFixed(3))).join(",")+")";
  return tags[kind].map(tag=>"nwr"+tag+'["name"]'+around+";");
 }).join("");
 if(query.length>24000)throw Error("Search area too large");
 return "[out:json][timeout:25];("+query+");out center 121;";
}
export function parsePoi(body:unknown,path:RoadPath,radius:number,kind:PoiType){
 const j=body as any;if(!j||!Array.isArray(j.elements)||j.remark)throw Error("Incomplete map response");
 const seen=new Set<string>(),out:Poi[]=[];
 for(const e of j.elements.slice(0,121)){if(!["node","way","relation"].includes(e?.type)||!Number.isSafeInteger(e.id)||e.id<=0||typeof e.tags?.name!=="string")continue;
  const coord=e.type==="node"?[e.lat,e.lon]:[e.center?.lat,e.center?.lon];if(!coord.every(Number.isFinite)||Math.abs(coord[0])>85||Math.abs(coord[1])>180)continue;
  const p=projectPoint(path,coord as Coord);if(!p||p.offsetKm>radius)continue;
  const result=poiSchema.safeParse({id:"osm-"+e.type+"-"+e.id,name:e.tags.name.trim().slice(0,150),kind,coord,km:p.km,offsetKm:p.offsetKm,leg:p.leg});
  if(result.success&&!seen.has(result.data.id)){seen.add(result.data.id);out.push(result.data)}
 }
 return {places:out.sort((a,b)=>a.km-b.km||a.offsetKm-b.offsetKm).slice(0,120),truncated:j.elements.length>=121};
}
export async function boundedJSON(r:Response,max=2500000):Promise<any>{
 if(!r.ok||!r.body)throw Error("Service unavailable ("+r.status+")");
 if(Number(r.headers.get("content-length"))>max)throw Error("Response too large");
 const reader=r.body.getReader(),decoder=new TextDecoder();let size=0,raw="";
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error("Response too large")}raw+=decoder.decode(value,{stream:true})}return JSON.parse(raw+decoder.decode())}finally{reader.releaseLock()}
}
export async function findPoi(path:RoadPath,radius:number,kind:PoiType,fetcher:typeof fetch=fetch){
 const q=corridorQuery(path,radius,kind),r=await fetcher("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data:q}),signal:AbortSignal.timeout(35000),cache:"no-store"});
 return parsePoi(await boundedJSON(r),path,radius,kind);
}
