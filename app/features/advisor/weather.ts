import {z} from "zod";
import type {Trip} from "../../model";
import {boundedJSON} from "./poi";
export const ISO_DATE=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s});
export function shiftDate(s:string,days:number){if(!ISO_DATE.safeParse(s).success||!Number.isInteger(days))return "";const d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export const WEATHER_LIMIT=8;
export function weatherStops(t:Trip){
 const byDay=new Map<number,number>();t.stops.forEach((s,i)=>{if(Number.isInteger(s.day)&&s.day>=1&&s.day<=365&&Number.isFinite(s.lat)&&Number.isFinite(s.lng)&&Math.abs(s.lat)<=85&&Math.abs(s.lng)<=180)byDay.set(s.day,i)});
 const order=[...byDay.values()].sort((a,b)=>a-b);
 // Representative last stop per day, spread through the trip if >8 days.
 const picked=order.length<=WEATHER_LIMIT?order:Array.from({length:WEATHER_LIMIT},(_,i)=>order[Math.round(i*(order.length-1)/(WEATHER_LIMIT-1))]);
 return picked.map(i=>({index:i,day:t.stops[i].day,name:t.stops[i].name,lat:t.stops[i].lat,lng:t.stops[i].lng}));
}
export const dailySchema=z.object({date:ISO_DATE,code:z.number().int().min(0).max(99),min:z.number().finite().min(-100).max(80),max:z.number().finite().min(-100).max(80),rain:z.number().finite().min(0).max(2000),prob:z.number().finite().min(0).max(100),gust:z.number().finite().min(0).max(500)}).strict().refine(d=>d.min<=d.max);
export type Daily=z.infer<typeof dailySchema>;
export const weatherEntrySchema=z.object({index:z.number().int().min(0).max(99),day:z.number().int().min(1).max(365),days:z.array(dailySchema).max(16)}).strict();
export type WeatherEntry=z.infer<typeof weatherEntrySchema>;
export const weatherDataSchema=z.object({fetchedAt:z.string().datetime(),entries:z.array(weatherEntrySchema).max(WEATHER_LIMIT)}).strict();
export type WeatherData=z.infer<typeof weatherDataSchema>;
const variables=["weather_code","temperature_2m_min","temperature_2m_max","precipitation_sum","precipitation_probability_max","wind_gusts_10m_max"];
export function parseWeather(body:unknown,stops:ReturnType<typeof weatherStops>,at=new Date()):WeatherData{
 const rows=Array.isArray(body)?body:[body];if(rows.length!==stops.length)throw Error("Incomplete weather response");
 const entries=rows.map((r:any,i)=>{const d=r?.daily;if(!d||!Array.isArray(d.time)||d.time.length>16)throw Error("Invalid weather response");
  const days:Daily[]=[];for(let j=0;j<d.time.length;j++){const v=dailySchema.safeParse({date:d.time[j],code:d[variables[0]]?.[j],min:d[variables[1]]?.[j],max:d[variables[2]]?.[j],rain:d[variables[3]]?.[j],prob:d[variables[4]]?.[j],gust:d[variables[5]]?.[j]});if(v.success)days.push(v.data)}
  return {index:stops[i].index,day:stops[i].day,days};
 });return weatherDataSchema.parse({fetchedAt:at.toISOString(),entries})
}
export async function forecast(t:Trip,fetcher:typeof fetch=fetch){
 const stops=weatherStops(t);if(!stops.length)throw Error("No valid stops");
 const p=new URLSearchParams({latitude:stops.map(s=>s.lat.toFixed(3)).join(","),longitude:stops.map(s=>s.lng.toFixed(3)).join(","),daily:variables.join(","),timezone:"auto",forecast_days:"16",wind_speed_unit:"kmh"});
 const r=await fetcher("https://api.open-meteo.com/v1/forecast?"+p,{signal:AbortSignal.timeout(25000),cache:"no-store"});return parseWeather(await boundedJSON(r,500000),stops);
}
export type DateOption={start:string;end:string;score:number;avgRain:number;maxGust:number;days:number};
export function weatherOptions(t:Trip,data:WeatherData,flex:number,today:string){
 if(!ISO_DATE.safeParse(t.start).success||!ISO_DATE.safeParse(t.end).success||t.end<t.start||![0,3,7].includes(flex))return [];
 const expected=weatherStops(t);if(!expected.length||expected.some(x=>x.day>Math.round((Date.parse(t.end)-Date.parse(t.start))/86400000)+1))return [];
 const entries=expected.map(x=>data.entries.find(e=>e.index===x.index&&e.day===x.day));if(entries.some(e=>!e))return [];
 const options:DateOption[]=[];
 for(let n=-flex;n<=flex;n++){const start=shiftDate(t.start,n),end=shiftDate(t.end,n);if(!start||start<today)continue;
  const rows=entries.map(e=>e!.days.find(d=>d.date===shiftDate(start,e!.day-1)));
  if(rows.some(r=>!r))continue;const days=rows as Daily[],avg=(fn:(d:Daily)=>number)=>days.reduce((a,d)=>a+fn(d),0)/days.length;
  // Transparent heuristic: less rain/probability and lower gusts are preferable.
  options.push({start,end,score:avg(d=>d.rain*2+d.prob/10+Math.max(0,d.gust-35)/10+(d.code>=95?10:0)),avgRain:avg(d=>d.rain),maxGust:Math.max(...days.map(d=>d.gust)),days:days.length});
 }
 return options.sort((a,b)=>a.score-b.score||Math.abs(Date.parse(a.start)-Date.parse(t.start))-Math.abs(Date.parse(b.start)-Date.parse(t.start)));
}
