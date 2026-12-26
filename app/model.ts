import type {Contact} from "./features/accounts/model";
import type {Stay} from "./stay-model";
export type Coord=[number,number];
export type Stop={id:string;name:string;lat:number;lng:number;day:number;time:string;kind:string;note:string;visitedOn?:string;planStopId?:string;photoIds?:string[];source?:string};
export type Cost={id:string;name:string;category:string;planned:number;actual:number;payerId?:string;splitIds?:string[];currency?:string;foreignPlanned?:number;foreignActual?:number;exchangeRate?:number;rateDate?:string;date?:string;fuelId?:string};
export type Person={id:string;name:string;vehicleId?:string;contact?:Contact;accountId?:string};
export type Vehicle={id:string;name:string;consumption:number;fuelPrice:number;manualKm?:number;garageId?:string};
export type RoutePolicy={highways:"allow"|"prefer"|"avoid";tolls:"allow"|"avoid";ferries:"allow"|"prefer"|"avoid"};
export type FerryPlan={name:string;operator?:string;departure?:string;minutes:number;checkinMinutes:number;km?:number;priceCzk?:number;reservationUrl?:string;note?:string};
export type LegPlan={policy?:RoutePolicy;ferry?:FerryPlan};
export type RoutingPlan={defaults?:RoutePolicy;legs?:Record<string,LegPlan>};
export type RouteLeg={km:number;hours:number;roadKm?:number;ferryKm?:number;ferryHours?:number;motorway?:boolean;toll?:boolean;ferry?:boolean;ferryNames?:string[];provider?:"OSRM"|"Valhalla"|"manual";startIndex?:number;endIndex?:number;ferryRanges?:{start:number;end:number}[];manual?:FerryPlan;distanceEstimated?:boolean;warnings?:string[]};
export type Route={geometry:Coord[];km:number;hours:number;signature:string;legs?:RouteLeg[];roadKm?:number;ferryKm?:number;calculatedAt?:string};
export type GpxTrack={id:string;name:string;segments:Coord[][];km:number;pointCount:number;start?:string;end?:string};
export type FuelLog={id:string;vehicleId:string;date:string;odometer:number;litres:number;amount:number;currency:string;rate:number;rateDate?:string;full:boolean;note:string;costId:string;phase?:"start"|"fill"|"end";receiptId?:string};
export type Trip={id:string;name:string;start:string;end:string;status:"planned"|"done"|"idea";description:string;stops:Stop[];route?:Route;routing?:RoutingPlan;consumption:number;fuelPrice:number;manualKm:number;costs:Cost[];checklist:{id:string;label:string;done:boolean}[];notes:string;demo?:boolean;actualStops?:Stop[];actualRoute?:Route;actualKm?:number;people?:Person[];vehicles?:Vehicle[];tracks?:GpxTrack[];fuelLogs?:FuelLog[];vignetteUses?:VignetteUse[];defaultGarageId?:string;orphanGarageIds?:Record<string,string>};
export type Vignette={id:string;country:string;label:string;kind:"short"|"annual";validFrom:string;validUntil:string;price:number;currency:string;rate:number;purchaseDate?:string;rateDate?:string;note?:string;archived?:boolean};
export type VignetteUse={id:string;garageId:string;vehicleName:string;slotId:string;vignette:Vignette;useFrom?:string;useUntil?:string;daysUsed?:number;noCharge?:boolean;payerId?:string;actualCzk?:number;actualDays?:number};
export type GarageVehicle={id:string;name:string;note?:string;archived?:boolean;vignettes?:Vignette[]};
export type State={garage?:GarageVehicle[];stays?:Stay[];version:1;trips:Trip[];visited:{code:string;date:string;note:string}[];ideas:{id:string;name:string;country:string;note:string}[]};
export const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);
export const kinds=["Start","Zastávka","Průjezd","Památka","Ubytování","Jídlo","Příroda","Cíl"];
export const blankTrip=():Trip=>({id:uid(),name:"",start:"",end:"",status:"planned",description:"",stops:[],consumption:7,fuelPrice:37,manualKm:0,costs:[],checklist:["Doklady a pojištění","Dálniční známky a mýto","Ubytování","Kontrola vozidla","Offline mapy"].map(label=>({id:uid(),label,done:false})),notes:""});
export const initialState:State={version:1,trips:[],visited:[],ideas:[],stays:[]};
export const tripDays=(t:Trip)=>{const a=Date.parse(t.start),b=Date.parse(t.end);return Math.min(365,Math.max(1,...t.stops.map(s=>s.day),Number.isFinite(a)&&Number.isFinite(b)?Math.round((b-a)/86400000)+1:1))};
export const fmt=(n:number)=>new Intl.NumberFormat("cs-CZ",{maximumFractionDigits:0}).format(n);
export const money=(n:number)=>fmt(n)+" Kč";
export const routeKey=(ss:Stop[])=>ss.map(s=>s.id+":"+s.lat+","+s.lng).join("|");
export const duration=(n:number)=>{const m=Math.round(n*60);return Math.floor(m/60)+" h "+m%60+" min";};
export const countryName=(code:string)=>{try{return new Intl.DisplayNames(["cs"],{type:"region"}).of(code)||code}catch{return code}};
export const flag=(code:string)=>code.toUpperCase().replace(/./g,x=>String.fromCodePoint(127397+x.charCodeAt(0)));
export const dateLabel=(date:string)=>date ? new Date(date+"T12:00:00").toLocaleDateString("cs-CZ",{day:"numeric",month:"short",year:"numeric"}) : "Bez termínu";
export const dayLabel=(t:Trip,day:number)=>{if(!t.start)return "Den "+day;const d=new Date(t.start+"T12:00:00");d.setDate(d.getDate()+day-1);return d.toLocaleDateString("cs-CZ",{weekday:"short",day:"numeric",month:"numeric"})};
export const statusLabel={planned:"Naplánováno",done:"Navštíveno",idea:"Nápad"};
export const stopColor=(kind:string)=>kind==="Ubytování"?"#8169b5":kind==="Památka"?"#d07c3e":kind==="Příroda"?"#338b72":kind==="Jídlo"?"#ba6a5a":"#28796a";
export const mapUrl=(s:Stop)=>"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(s.lat+","+s.lng);
export function directionsUrl(stops:Stop[]){const c=(s:Stop)=>s.lat+","+s.lng;return "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin="+encodeURIComponent(c(stops[0]))+"&destination="+encodeURIComponent(c(stops[stops.length-1]))+(stops.length>2?"&waypoints="+encodeURIComponent(stops.slice(1,-1).map(c).join("|")):"")}
export const DEFAULT_POLICY:RoutePolicy={highways:"allow",tolls:"allow",ferries:"allow"};
export const legKey=(a:Stop,b:Stop)=>JSON.stringify([a.id,b.id]);
export function routePolicy(p?:Partial<RoutePolicy>):RoutePolicy{return {highways:p?.highways==="avoid"||p?.highways==="prefer"?p.highways:"allow",tolls:p?.tolls==="avoid"?"avoid":"allow",ferries:p?.ferries==="avoid"||p?.ferries==="prefer"?p.ferries:"allow"};}
export function legPlan(t:Pick<Trip,"routing">,a:Stop,b:Stop):LegPlan{return t.routing?.legs?.[legKey(a,b)]||{};}
export function effectivePolicy(t:Pick<Trip,"routing">,a:Stop,b:Stop):RoutePolicy{return routePolicy(legPlan(t,a,b).policy||t.routing?.defaults);}
export function plannedRouteKey(t:Pick<Trip,"stops"|"routing">){const base=routeKey(t.stops);const options=t.stops.slice(1).map((b,i)=>{const a=t.stops[i],p=legPlan(t,a,b),f=p.ferry;return f?["ferry",f.name,f.operator||"",f.departure||"",f.minutes,f.checkinMinutes,f.km??null,f.priceCzk??null,f.reservationUrl||"",f.note||""]:["road",effectivePolicy(t,a,b).highways,effectivePolicy(t,a,b).tolls,effectivePolicy(t,a,b).ferries];});return options.every(x=>x[0]==="road"&&x.slice(1).every(v=>v==="allow"))?base:base+"|policy:"+JSON.stringify(options);}
export const getRoute=(t:Trip)=>t.route?.signature===plannedRouteKey(t)?t.route:undefined;
export const roadDistance=(t:Trip)=>{const r=getRoute(t);return r?(r.roadKm??(r.legs?.some(l=>l.ferry)?t.manualKm||r.legs.reduce((s,l)=>s+(l.roadKm??0),0):r.km)):t.manualKm||0;};
