import {z} from "zod";
import {journeySchema,zoneSchema,type Journey,type Zone} from "../expedition/model";

// Records are independently versioned and persisted. New modules add a schema
// and a repository operation, not a column to the legacy whole-workspace JSON.
export const FUELS=["petrol","diesel","lpg","cng","electric","hydrogen","other"] as const;
export const FUEL_LABEL:Record<typeof FUELS[number],string>={petrol:"Benzín",diesel:"Nafta",lpg:"LPG",cng:"CNG",electric:"Elektřina",hydrogen:"Vodík",other:"Jiné"};
export const EURO=["0","1","2","3","4","5","6","6b","6c","6d-temp","6d","6e","7"] as const;
export const VEHICLES=["car","van","motorhome","motorcycle","truck","other"] as const;
export const VEHICLE_LABEL:Record<typeof VEHICLES[number],string>={car:"Osobní auto",van:"Dodávka",motorhome:"Obytný automobil",motorcycle:"Motocykl",truck:"Nákladní vozidlo",other:"Jiné"};
export const ACCOMMODATION=["hotel","campsite","wild","parking","motorhome-site","caravan"] as const;
export const ACCOMMODATION_LABEL:Record<typeof ACCOMMODATION[number],string>={hotel:"Hotel / apartmán",campsite:"Kemp",wild:"Kempování na divoko",parking:"Přenocování v autě / parkoviště","motorhome-site":"Stání pro obytná auta",caravan:"Karavan"};
export const AMENITIES=["electricity","water","toilet","shower","waste","greywater","pets"] as const;
export const AMENITY_LABEL:Record<typeof AMENITIES[number],string>={electricity:"Elektřina",water:"Pitná voda",toilet:"WC",shower:"Sprchy",waste:"Odpad",greywater:"Výlevka odpadní vody",pets:"Zvířata"};
export const TRAILERS=["none","caravan","trailer","other"] as const;
export const TRAILER_LABEL:Record<typeof TRAILERS[number],string>={none:"Bez přívěsu",caravan:"Obytný přívěs / karavan",trailer:"Přívěs",other:"Jiný"};
export const RULE_TYPES=["entry","parking","camping","toll","ferry","other"] as const;
export const RULE_LABEL:Record<typeof RULE_TYPES[number],string>={entry:"Vjezd / emisní zóna",parking:"Parkování",camping:"Kempování / nocleh",toll:"Mýto / poplatek",ferry:"Trajekt",other:"Jiné"};
const bounded=(n:number)=>z.string().trim().max(n);
const code=z.string().regex(/^[A-Z]{2}$/);
export const recordId=z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).refine(v=>!["__proto__","prototype","constructor"].includes(v));
export const date=z.string().refine(v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v,"Neplatné datum");
const dateOrEmpty=z.union([date,z.literal("")]);
const number=(min:number,max:number)=>z.number().finite().min(min).max(max).optional();
const list=<T extends [string,...string[]]>(values:T)=>z.array(z.enum(values)).max(values.length).refine(a=>new Set(a).size===a.length,"Duplicitní hodnota");
const sourceUrl=z.union([z.literal(""),z.string().max(800).refine(v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password}catch{return false}},"Použijte bezpečný odkaz HTTPS")]);
export const vehicleSchema=z.object({version:z.literal(1),kind:z.union([z.enum(VEHICLES),z.literal("")]),fuels:list(FUELS as unknown as [typeof FUELS[number],...typeof FUELS[number][]]),euro:z.union([z.enum(EURO),z.literal("")]),registrationCountry:z.union([code,z.literal("")]),grossKg:number(100,100000),heightCm:number(50,600),widthCm:number(50,500),lengthCm:number(100,3000),axles:number(1,12),note:bounded(600)}).strict().refine(v=>v.axles===undefined||Number.isInteger(v.axles),"Počet náprav musí být celý");
export const combinationSchema=z.object({trailer:z.union([z.enum(TRAILERS),z.literal("")]),combinedGrossKg:number(100,150000),combinedHeightCm:number(50,650),combinedLengthCm:number(100,5000)}).strict();
export const tripSchema=z.object({version:z.literal(1),countries:z.array(code).max(60).refine(a=>new Set(a).size===a.length),accommodation:list(ACCOMMODATION as unknown as [typeof ACCOMMODATION[number],...typeof ACCOMMODATION[number][]]),amenities:list(AMENITIES as unknown as [typeof AMENITIES[number],...typeof AMENITIES[number][]]),maxDriveMinutes:number(15,1440),combinations:z.record(recordId,combinationSchema).refine(a=>Object.keys(a).length<=40),note:bounded(1000)}).strict();
export const conditionsSchema=z.object({fuels:list(FUELS as unknown as [typeof FUELS[number],...typeof FUELS[number][]]),vehicleTypes:list(VEHICLES as unknown as [typeof VEHICLES[number],...typeof VEHICLES[number][]]),euroBelow:z.union([z.enum(EURO),z.literal("")]),heightAboveCm:number(50,650),grossAboveKg:number(100,150000),trailers:list(TRAILERS as unknown as [typeof TRAILERS[number],...typeof TRAILERS[number][]]),accommodation:list(ACCOMMODATION as unknown as [typeof ACCOMMODATION[number],...typeof ACCOMMODATION[number][]])}).strict();
export const ruleSchema=z.object({version:z.literal(1),name:bounded(120).min(1),country:code,area:bounded(150),kind:z.enum(RULE_TYPES),effect:z.enum(["check","permit","prohibited"]),conditions:conditionsSchema,validFrom:dateOrEmpty,validUntil:dateOrEmpty,sourceUrl,checkedOn:dateOrEmpty,note:bounded(1200),archived:z.boolean()}).strict().refine(r=>!r.validFrom||!r.validUntil||r.validFrom<=r.validUntil,"Konec platnosti před začátkem");
export type VehicleProfile=z.infer<typeof vehicleSchema>;
export type TripProfile=z.infer<typeof tripSchema>;
export type Combination=z.infer<typeof combinationSchema>;
export type TravelRule=z.infer<typeof ruleSchema>;
export type Conditions=z.infer<typeof conditionsSchema>;
export const blankVehicle=():VehicleProfile=>({version:1,kind:"",fuels:[],euro:"",registrationCountry:"",note:""});
export const blankTripProfile=():TripProfile=>({version:1,countries:[],accommodation:[],amenities:[],combinations:{},note:""});
export const blankCombo=():Combination=>({trailer:""});
export const blankRule=():TravelRule=>({version:1,name:"",country:"CZ",area:"",kind:"entry",effect:"check",conditions:{fuels:[],vehicleTypes:[],euroBelow:"",trailers:[],accommodation:[]},validFrom:"",validUntil:"",sourceUrl:"",checkedOn:"",note:"",archived:false});
export const KINDS=["vehicle","trip","rule","journey","zone"] as const;
export type Kind=typeof KINDS[number];
export type ValueMap={vehicle:VehicleProfile;trip:TripProfile;rule:TravelRule;journey:Journey;zone:Zone};
export type PlanningRecord<K extends Kind=Kind>={kind:K;id:string;revision:number;updatedAt:number;value:ValueMap[K]};
const recordFields={id:recordId,revision:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER-1)};
export const writeSchema=z.discriminatedUnion("kind",[
 z.object({...recordFields,kind:z.literal("vehicle"),value:vehicleSchema}).strict(),
 z.object({...recordFields,kind:z.literal("trip"),value:tripSchema}).strict(),
 z.object({...recordFields,kind:z.literal("rule"),value:ruleSchema}).strict(),
 z.object({...recordFields,kind:z.literal("journey"),value:journeySchema}).strict(),
 z.object({...recordFields,kind:z.literal("zone"),value:zoneSchema}).strict()
]);
export function parseValue<K extends Kind>(kind:K,value:unknown):ValueMap[K]{
 const schemas={vehicle:vehicleSchema,trip:tripSchema,rule:ruleSchema,journey:journeySchema,zone:zoneSchema};
 return schemas[kind].parse(value) as ValueMap[K];
}
export const exportSchema=z.object({format:z.enum(["roadatlas-planning-v1","roadatlas-planning-v2"]),exportedAt:z.string(),records:z.array(writeSchema).max(500)}).strict().refine(v=>new Set(v.records.map(r=>r.kind+":"+r.id)).size===v.records.length,"Duplicitní záznam").refine(v=>v.format==="roadatlas-planning-v2"||v.records.every(r=>r.kind!=="journey"&&r.kind!=="zone"),"V15 vyžaduje formát v2");
export type PlanningExport=z.infer<typeof exportSchema>;
export const toExport=(records:PlanningRecord[]):PlanningExport=>({format:records.some(r=>r.kind==="journey"||r.kind==="zone")?"roadatlas-planning-v2":"roadatlas-planning-v1",exportedAt:new Date().toISOString(),records:records.map(r=>({kind:r.kind,id:r.id,revision:r.revision,value:r.value}) as PlanningExport["records"][number])});
