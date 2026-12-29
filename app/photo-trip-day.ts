import {photoDate,type Photo} from "./photo-model";
import type {Trip} from "./model";

type TripTerm=Pick<Trip,"id"|"name"|"start"|"end">;
export type PhotoTripDay={kind:"day";day:number;date:string}|{kind:"no-date"|"no-trip"|"no-term"|"before"|"after"|"too-long";date:string};
const DAY_MS=86400000;
/** Parse a calendar date, not the instant represented by a local EXIF timestamp.
 * UTC arithmetic is only used to count calendar days, never to shift the date. */
function calendarMs(date:string):number|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const ms=Date.parse(date+"T00:00:00Z");
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date?ms:null;
}
export function photoCalendarDate(capturedAt:string):string{
 if(!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/.test(capturedAt))return "";
 const d=capturedAt.slice(0,10);return calendarMs(d)!==null?d:"";
}
/** Require the explicit assigned trip and a valid closed term; don't guess
 * from upload dates, other trips, time zones, stop indices or clamp to day 1. */
export function photoTripDay(p:Pick<Photo,"tripId"|"capturedAt">,trip?:TripTerm):PhotoTripDay{
 const date=photoCalendarDate(p.capturedAt);
 if(!date)return {kind:"no-date",date};
 if(!trip||trip.id!==p.tripId)return {kind:"no-trip",date};
 const start=calendarMs(trip.start),end=calendarMs(trip.end);
 if(start===null||end===null||end<start)return {kind:"no-term",date};
 const d=calendarMs(date)!;
 if(d<start)return {kind:"before",date};
 if(d>end)return {kind:"after",date};
 const day=1+(d-start)/DAY_MS;
 if(day>365)return {kind:"too-long",date};
 return {kind:"day",day,date};
}
export function tripDayKey(d:PhotoTripDay){return d.kind==="day"?"day:"+d.day:d.kind}
export function tripDayLabel(d:PhotoTripDay){switch(d.kind){
 case "day":return "Den "+d.day;
 case "before":return "Před začátkem výletu";
 case "after":return "Po konci výletu";
 case "no-date":return "Bez data pořízení";
 case "no-trip":return "Bez přiřazeného výletu";
 case "no-term":return "Chybí platný termín výletu";
 case "too-long":return "Mimo limit 365 dní";
}}
const order=(d:PhotoTripDay)=>d.kind==="day"?d.day:d.kind==="before"?0:d.kind==="after"?366:d.kind==="too-long"?367:d.kind==="no-term"?368:d.kind==="no-date"?369:370;
export function tripPhotoGroups(photos:Photo[],trips:TripTerm[]){
 const byTrip=new Map(trips.map(t=>[t.id,t])),groups=new Map<string,{key:string;label:string;photos:Photo[];classification:PhotoTripDay;trip?:TripTerm}>();
 for(const p of photos){
  const trip=byTrip.get(p.tripId),d=photoTripDay(p,trip),key=JSON.stringify([trip?.id??null,tripDayKey(d)]);
  const old=groups.get(key);if(old){old.photos.push(p);continue}
  const label=(trip?.name??"Nepřiřazené fotografie")+" · "+tripDayLabel(d)+(d.kind==="day"?" · "+photoDate(d.date):"");
  groups.set(key,{key,label,photos:[p],classification:d,trip});
 }
 return [...groups.values()].sort((a,b)=>(b.trip?.start||"").localeCompare(a.trip?.start||"")||(a.trip?.name||"").localeCompare(b.trip?.name||"","cs")||(a.trip?.id||"").localeCompare(b.trip?.id||"")||order(a.classification)-order(b.classification));
}
export function tripPhotoDayOptions(photos:Photo[],days:ReadonlyMap<string,PhotoTripDay>){
 const options=new Map<string,PhotoTripDay>();
 for(const p of photos){const d=days.get(p.id);if(d)options.set(tripDayKey(d),d)}
 return [...options.values()].sort((a,b)=>order(a)-order(b)).map(d=>({key:tripDayKey(d),label:tripDayLabel(d)}));
}
