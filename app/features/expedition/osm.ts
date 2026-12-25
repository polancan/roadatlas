import type {Coordinate,Place,PlaceType,Energy} from "./model";
import {blankPlace,coordSchema,placeSchema} from "./model";
// User-triggered, bounded public OSM query. Never send trip/name/crew IDs,
// stored GPS tracks or personal details. Coordinates are rounded for search.
export type SearchMode="camp"|"fuel"|"zone";
export type MapSearchResult={places:Place[];truncated:boolean};
const energyTags:Record<Energy,string[]>={petrol:["fuel:octane_95","fuel:octane_98","fuel:octane_91","fuel:gasoline"],diesel:["fuel:diesel"],lpg:["fuel:lpg"],cng:["fuel:cng"],electric:[],hydrogen:["fuel:hydrogen"]};
const yes=(v:unknown)=>v==="yes"||v==="designated";
export function queryFor(center:Coordinate,radiusKm:number,mode:SearchMode){
 const p=coordSchema.parse(center);if(![2,5,10,20].includes(radiusKm))throw Error("Neplatný poloměr.");
 const r=radiusKm*1000,lat=p[0].toFixed(3),lon=p[1].toFixed(3),around="(around:"+r+","+lat+","+lon+")";
 const filters=mode==="camp"?['["tourism"="camp_site"]','["tourism"="caravan_site"]','["amenity"="parking"]["motorhome"~"yes|designated"]']:mode==="fuel"?['["amenity"="fuel"]','["amenity"="charging_station"]']:['["boundary"="low_emission_zone"]'];
 return '[out:json][timeout:20];('+filters.map(f=>"nwr"+around+f+";").join("")+');out center 101;';
}
export function parseOverpass(body:unknown,mode:SearchMode):MapSearchResult{
 const j=body as any;if(!j||!Array.isArray(j.elements)||j.remark)throw Error("Mapová služba nevrátila úplné výsledky.");
 const places:Place[]=[],seen=new Set<string>();
 for(const e of j.elements.slice(0,101)){
  if(!["node","way","relation"].includes(e?.type)||!Number.isSafeInteger(e.id)||e.id<=0||!e.tags||typeof e.tags!=="object")continue;
  const coord=coordSchema.safeParse([e.lat??e.center?.lat,e.lon??e.center?.lon]);if(!coord.success)continue;
  const t=e.tags,kind:PlaceType=mode==="zone"?"zone":mode==="fuel"?t.amenity==="charging_station"?"charging":"fuel":t.tourism==="caravan_site"?"motorhome":t.tourism==="camp_site"?"camp":"parking";
  if(mode==="zone"&&t.boundary!=="low_emission_zone"||mode==="fuel"&&!["fuel","charging_station"].includes(t.amenity)||mode==="camp"&&!(["camp_site","caravan_site"].includes(t.tourism)||t.amenity==="parking"&&yes(t.motorhome)))continue;
  const id="osm-"+e.type+"-"+e.id;if(seen.has(id))continue;seen.add(id);
  const title=typeof t.name==="string"&&t.name.trim()?t.name.trim().slice(0,150):kind==="zone"?"Emisní zóna (OSM)":kind==="fuel"?"Čerpací stanice":kind==="charging"?"Nabíjecí stanice":kind==="camp"?"Kemp":kind==="motorhome"?"Stání pro obytná auta":"Parkoviště";
  const facilities=(Object.entries({electricity:t.electricity,water:t.drinking_water,toilet:t.toilets,shower:t.shower,waste:t.waste_disposal,greywater:t.sanitary_dump_station,pets:t.dog}).filter(([,v])=>yes(v)).map(([k])=>k)) as Place["facilities"];
  const energies=(kind==="charging"?["electric"]:Object.entries(energyTags).filter(([,tags])=>tags.some(tag=>yes(t[tag]))).map(([key])=>key)) as Place["energies"];
  const result=placeSchema.safeParse({...blankPlace(id,coord.data),kind,name:title,source:"osm",sourceUrl:"https://www.openstreetmap.org/"+e.type+"/"+e.id,checkedOn:"",facilities,energies,note:"Mapová data OpenStreetMap; ověřte dostupnost a podmínky."});
  if(result.success)places.push(result.data);
 }
 return {places:places.slice(0,100),truncated:j.elements.length>100};
}
export async function searchOSM(center:Coordinate,radiusKm:number,mode:SearchMode,fetcher:typeof fetch=fetch):Promise<MapSearchResult>{
 const data=queryFor(center,radiusKm,mode);
 const r=await fetcher("https://overpass-api.de/api/interpreter?data="+encodeURIComponent(data),{signal:AbortSignal.timeout(25000),cache:"no-store"});
 if(!r.ok)throw Error("Veřejná mapová služba je nyní nedostupná ("+r.status+"). Zkuste menší oblast později, nebo zadejte místo ručně.");
 if(Number(r.headers.get("content-length"))>3_000_000)throw Error("Příliš velká odpověď mapové služby.");
 if(!r.body)throw Error("Prázdná odpověď mapové služby.");
 const reader=r.body.getReader(),decoder=new TextDecoder();let size=0,raw="";
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>3_000_000){await reader.cancel();throw Error("Příliš velká odpověď mapové služby.")}raw+=decoder.decode(value,{stream:true})}
 return parseOverpass(JSON.parse(raw+decoder.decode()),mode);
}
