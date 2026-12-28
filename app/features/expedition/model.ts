import {z} from "zod";
// All V15 data remains in separately revisioned planning records.
export const PLACE_TYPES=["camp","motorhome","parking","wild-candidate","fuel","charging","zone"] as const;
export type PlaceType=typeof PLACE_TYPES[number];
export const PLACE_LABEL:Record<PlaceType,string>={camp:"Kemp",motorhome:"Stání pro obytná auta",parking:"Parkoviště", "wild-candidate":"Kandidát na nocleh (ověřit)",fuel:"Čerpací stanice",charging:"Nabíjecí stanice",zone:"Mapový kandidát – emisní zóna"};
export const ENERGY=["petrol","diesel","lpg","cng","electric","hydrogen"] as const;
export type Energy=typeof ENERGY[number];
export const ENERGY_LABEL:Record<Energy,string>={petrol:"Benzín",diesel:"Nafta",lpg:"LPG",cng:"CNG",electric:"Elektřina",hydrogen:"Vodík"};
export function unit(e:Energy){return e==="electric"?"kWh":e==="cng"||e==="hydrogen"?"kg":"l"}
export const FACILITIES=["electricity","water","toilet","shower","waste","greywater","pets"] as const;
export const VARIANTS=["current","fast","avoid-tolls","avoid-highways","avoid-highways-tolls","avoid-ferries"] as const;
export type Variant=typeof VARIANTS[number];
export const VARIANT_LABEL:Record<Variant,string>={current:"Stávající nastavení",fast:"Preferovat dálnice", "avoid-tolls":"Bez placených úseků", "avoid-highways":"Bez dálnic","avoid-highways-tolls":"Bez dálnic i mýta","avoid-ferries":"Bez automatických trajektů"};
const str=(n:number)=>z.string().trim().max(n);
const id=z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).refine(v=>!["__proto__","prototype","constructor"].includes(v));
const date=z.union([z.literal(""),z.string().refine(v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v)]);
const url=z.union([z.literal(""),str(800).refine(v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password}catch{return false}})]);
export const coordSchema=z.tuple([z.number().finite().min(-85).max(85),z.number().finite().min(-180).max(180)]);
export type Coordinate=z.infer<typeof coordSchema>;
const ring=z.array(coordSchema).min(4).max(600).refine(a=>a[0][0]===a.at(-1)![0]&&a[0][1]===a.at(-1)![1]&&a.slice(1).every((p,i)=>Math.abs(p[1]-a[i][1])<=180)&&Math.abs(a.slice(1).reduce((sum,p,i)=>sum+a[i][1]*p[0]-p[1]*a[i][0],0))>1e-10,"Neplatný uzavřený polygon (bez překročení datové hranice)");
export const zoneSchema=z.object({version:z.literal(1),polygons:z.array(z.array(ring).min(1).max(8)).min(1).max(8).refine(a=>a.flat().reduce((s,r)=>s+r.length,0)<=1200),sourceUrl:url,checkedOn:date,note:str(800),archived:z.boolean()}).strict();
export type Zone=z.infer<typeof zoneSchema>;
const priceSchema=z.object({amount:z.number().finite().min(0).max(100000),currency:z.string().regex(/^[A-Z]{3}$/),rate:z.number().finite().positive().max(100000),date,source:str(240)}).strict().refine(p=>p.currency!=="CZK"||p.rate===1,"CZK kurz 1");
export type Price=z.infer<typeof priceSchema>;
export const placeSchema=z.object({id,kind:z.enum(PLACE_TYPES),name:str(150).min(1),coord:coordSchema,source:z.enum(["manual","osm"]),sourceUrl:url,checkedOn:date,note:str(600),facilities:z.array(z.enum(FACILITIES)).max(7).refine(a=>new Set(a).size===a.length),energies:z.array(z.enum(ENERGY)).max(6).refine(a=>new Set(a).size===a.length),prices:z.object({petrol:priceSchema.optional(),diesel:priceSchema.optional(),lpg:priceSchema.optional(),cng:priceSchema.optional(),electric:priceSchema.optional(),hydrogen:priceSchema.optional()}).strict(),nightPriceCzk:z.number().finite().min(0).max(1000000).optional()}).strict();
export type Place=z.infer<typeof placeSchema>;
export const fuelPlanSchema=z.object({energy:z.enum(ENERGY),fullRangeKm:z.number().finite().min(10).max(3000),startingRangeKm:z.number().finite().min(0).max(3000),consumption:z.number().finite().positive().max(300),fallbackPrice:z.number().finite().min(0).max(100000),maxOffsetKm:z.number().finite().min(.1).max(25),reserveKm:z.number().finite().min(0).max(500)}).strict().refine(p=>p.startingRangeKm<=p.fullRangeKm&&p.reserveKm<p.fullRangeKm&&p.startingRangeKm>=p.reserveKm,"Dojed a rezerva nesouhlasí");
export type FuelPlan=z.infer<typeof fuelPlanSchema>;
const extra=z.object({tolls:z.number().finite().min(0).max(10000000),other:z.number().finite().min(0).max(10000000)}).strict();
export type VariantExtra=z.infer<typeof extra>;
export const journeySchema=z.object({version:z.literal(1),places:z.array(placeSchema).max(60).refine(a=>new Set(a.map(p=>p.id)).size===a.length),fuelPlans:z.record(id,fuelPlanSchema).refine(a=>Object.keys(a).length<=40),extras:z.object({current:extra.optional(),fast:extra.optional(),"avoid-tolls":extra.optional(),"avoid-highways":extra.optional(),"avoid-highways-tolls":extra.optional(),"avoid-ferries":extra.optional()}).strict()}).strict();
export type Journey=z.infer<typeof journeySchema>;
export const blankJourney=():Journey=>({version:1,places:[],fuelPlans:{},extras:{}});
export const blankPlace=(id:string,coord:Coordinate=[49,15]):Place=>({id,coord,kind:"camp",name:"",source:"manual",sourceUrl:"",checkedOn:"",note:"",facilities:[],energies:[],prices:{}});
export const blankFuel=(energy:Energy="diesel",consumption=7,price=36):FuelPlan=>({energy,fullRangeKm:700,startingRangeKm:700,consumption:consumption>0?consumption:7,fallbackPrice:price,maxOffsetKm:3,reserveKm:60});
function geoRing(input:unknown):Coordinate[]{
 if(!Array.isArray(input)||input.length>600)throw Error("Prstenec musí mít nejvýše 600 bodů.");
 return input.map(p=>{if(!Array.isArray(p)||p.length<2||typeof p[0]!=="number"||typeof p[1]!=="number")throw Error("Neplatná GeoJSON souřadnice.");return [Math.round(p[1]*1e6)/1e6,Math.round(p[0]*1e6)/1e6]});
}
// Deliberately only one Feature or geometry, not an implicit union of features.
export function parseGeoJSON(raw:string):Zone["polygons"]{
 if(raw.length>250000)throw Error("Soubor je příliš velký (250 kB).");
 const obj=JSON.parse(raw.replace(/^\uFEFF/,"")),g=obj?.type==="Feature"?obj.geometry:obj;
 if(!g||!["Polygon","MultiPolygon"].includes(g.type)||!Array.isArray(g.coordinates))throw Error("Použijte GeoJSON Polygon nebo MultiPolygon (případně jeden Feature).");
 const coords=g.type==="Polygon"?[g.coordinates]:g.coordinates;
 if(coords.length>8||coords.some((p:unknown)=>!Array.isArray(p)||p.length>8))throw Error("Příliš složité území.");
 const result=coords.map((p:any[])=>p.map(geoRing));
 return zoneSchema.parse({version:1,polygons:result,sourceUrl:"",checkedOn:"",note:"",archived:false}).polygons;
}
export function rectangle(a:Coordinate,b:Coordinate):Zone["polygons"]{
 const south=Math.min(a[0],b[0]),north=Math.max(a[0],b[0]),west=Math.min(a[1],b[1]),east=Math.max(a[1],b[1]);
 return zoneSchema.parse({version:1,polygons:[[[[south,west],[north,west],[north,east],[south,east],[south,west]]]],sourceUrl:"",checkedOn:"",note:"",archived:false}).polygons;
}
