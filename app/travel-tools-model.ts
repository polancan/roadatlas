import {allTripCosts} from "./trip-costs";
import {uid,type Coord,type GpxTrack,type Trip,type Stop,type FuelLog,getRoute} from "./model";
import {hasGPS,type Photo} from "./photo-model";
import {nights,type Stay} from "./stay-model";
export const currencies=["CZK","EUR","PLN","SEK","NOK","DKK","CHF","GBP","USD","HUF","RON","CAD","JPY","AUD","ISK","TRY","BAM","RSD","BGN","ALL","MKD","UAH"];
export const czk=(amount:number,rate:number)=>Math.round(amount*rate*100)/100;
export const validCoord=(lat:number,lng:number)=>Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;
export function distance(a:Coord,b:Coord){const r=Math.PI/180,h=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))))}
const rounded=(x:number)=>Number(x.toFixed(5));
const dayOf=(t:Trip,d:string)=>{const a=Date.parse(t.start),b=Date.parse(d.slice(0,10));return Math.min(365,Math.max(1,Number.isFinite(a)&&Number.isFinite(b)?Math.round((b-a)/86400000)+1:1))};
const safeDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))?s:"";
export function parseGpx(text:string,fileName:string,trip:Trip){
 if(text.length>20_000_000||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("Soubor je příliš velký nebo obsahuje nepovolenou XML deklaraci.");
 const xml=new DOMParser().parseFromString(text,"application/xml");
 if(xml.querySelector("parsererror")||xml.documentElement.localName!=="gpx")throw Error("Neplatné GPX.");
 const get=(e:Element,k:string)=>Array.from(e.children).find(c=>c.localName===k)?.textContent?.trim()||"";
 const points=(e:Element,k:string)=>Array.from(e.getElementsByTagNameNS("*",k));
 const xy=(e:Element):Coord|null=>{const a=e.getAttribute("lat"),b=e.getAttribute("lon");if(a===null||b===null||!a.trim()||!b.trim())return null;const lat=Number(a),lng=Number(b);return validCoord(lat,lng)?[lat,lng]:null};
 let km=0,pointCount=0;const times:string[]=[],raw:Coord[][]=[];
 const segments=points(xml.documentElement,"trkseg").map(x=>points(x,"trkpt"));
 // Route files contain a planned route, not necessarily a traversed track.
 if(!segments.length&&points(xml.documentElement,"rte").length)throw Error("GPX obsahuje pouze naplánovanou trasu (rte), nikoli zaznamenanou GPS stopu (trk).");
 if(segments.length>250)throw Error("Příliš mnoho samostatných GPS úseků (max. 250).");
 for(const seg of segments){const line:Coord[]=[];for(const e of seg){const p=xy(e);if(!p)throw Error("GPX obsahuje neplatný bod.");if(line.length)km+=distance(line[line.length-1],p);line.push(p);const time=get(e,"time");if(time&&Number.isFinite(Date.parse(time)))times.push(time)}pointCount+=line.length;if(line.length>1)raw.push(line)}
 const step=Math.max(1,Math.ceil(pointCount/1800));
 const reduced=raw.map(line=>line.filter((_,i)=>i===0||i===line.length-1||i%step===0).map(([a,b])=>[rounded(a),rounded(b)] as Coord));
 const waypoints:Stop[]=points(xml.documentElement,"wpt").slice(0,100).flatMap(e=>{const p=xy(e);if(!p)return [];const time=get(e,"time"),d=safeDate(time.slice(0,10));return [{id:uid(),name:(get(e,"name")||"Bod GPX").slice(0,150),lat:rounded(p[0]),lng:rounded(p[1]),day:dayOf(trip,d),time:d?time.slice(11,16):"",visitedOn:d,kind:"Zastávka",note:(get(e,"desc")||"Import GPX").slice(0,500),source:"gpx"}]});
 if(!reduced.length&&!waypoints.length)throw Error("GPX nemá použitelné stopy ani body.");
 times.sort((a,b)=>Date.parse(a)-Date.parse(b));
 const track:GpxTrack|undefined=reduced.length?{id:uid(),name:fileName.slice(0,140),segments:reduced,km:Math.round(km*100)/100,pointCount,start:times[0],end:times[times.length-1]}:undefined;
 return {track,waypoints};
}
export function photoSuggestions(trip:Trip,photos:Photo[]):Stop[]{
 const used=new Set((trip.actualStops||[]).flatMap(s=>s.photoIds||[]));
 const sorted=photos.filter(hasGPS).filter(p=>p.tripId===trip.id&&!used.has(p.id)&&!(trip.actualStops||[]).some(s=>s.note==="Místo z fotografie."&&distance([s.lat,s.lng],[p.lat,p.lng])<.15&&s.visitedOn===p.capturedAt.slice(0,10))).sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt));
 const out:Stop[]=[];
 for(const p of sorted){const d=safeDate(p.capturedAt.slice(0,10)),last=out[out.length-1];if(last&&d&&last.visitedOn===d&&distance([last.lat,last.lng],[p.lat,p.lng])<=.5){last.photoIds!.push(p.id);continue;}
 out.push({id:uid(),name:(p.place||p.caption||p.name).slice(0,150),lat:p.lat,lng:p.lng,day:dayOf(trip,d),time:d?p.capturedAt.slice(11,16):"",kind:"Zastávka",visitedOn:d,note:"Místo z fotodeníku",photoIds:[p.id],source:"photo"})
 }return out;
}
export function fuelSummary(logs:FuelLog[]){
 const sorted=[...logs].sort((a,b)=>a.odometer-b.odometer||(a.date||"").localeCompare(b.date||"")||(a.phase==="start"?-1:b.phase==="start"?1:a.phase==="end"?1:b.phase==="end"?-1:0));
 const explicit=sorted.findIndex(x=>x.phase==="start");
 const first=explicit>=0?explicit:sorted.findIndex(x=>x.full);
 const final=sorted.findLastIndex(x=>x.phase==="end"&&x.full);
 const last=final>=0?final:sorted.findLastIndex(x=>x.full);
 const km=first>=0&&last>first?sorted[last].odometer-sorted[first].odometer:0;
 const consumedLitres=km>0?sorted.slice(first+1,last+1).reduce((a,x)=>a+x.litres,0):0;
 const complete=km>0&&explicit>=0&&final>first&&last===sorted.length-1;
 return {litres:logs.reduce((a,x)=>a+x.litres,0),cost:logs.reduce((a,x)=>a+czk(x.amount,x.rate),0),km,consumedLitres,consumption:km>0?consumedLitres*100/km:null,complete,startOdometer:first>=0?sorted[first].odometer:null,endOdometer:last>first&&first>=0?sorted[last].odometer:null};
}
export function validateFuelLog(entry:FuelLog,logs:FuelLog[]){
 const phase=entry.phase||"fill",others=logs.filter(l=>l.id!==entry.id&&l.vehicleId===entry.vehicleId);
 if(!entry.vehicleId||!safeDate(entry.date)||!Number.isSafeInteger(entry.odometer)||entry.odometer<0||entry.odometer>10000000)return "Zadejte platné datum a stav tachometru (celé km).";
 if(!currencies.includes(entry.currency)||!Number.isFinite(entry.rate)||entry.rate<=0||entry.currency==="CZK"&&entry.rate!==1)return "Zkontrolujte měnu a kurz.";
 if(phase==="start"){
  if(others.some(l=>l.phase==="start"))return "Toto vozidlo už má zadaný odjezd.";
  if(others.some(l=>l.odometer<entry.odometer||l.date<entry.date))return "Odjezd musí být před všemi tankováními.";
  if(others.some(l=>l.phase==="end"&&l.odometer<=entry.odometer))return "Tachometr odjezdu musí být nižší než při návratu.";
  if(entry.litres!==0||entry.amount!==0||!entry.full)return "Odjezd zaznamenejte bez nákupu paliva.";
 }else{
  if(!Number.isFinite(entry.litres)||entry.litres<=0||entry.litres>2000||!Number.isFinite(entry.amount)||entry.amount<0||entry.amount>100000000)return "Zadejte platné množství paliva a částku.";
  const start=others.find(l=>l.phase==="start"),end=others.find(l=>l.phase==="end");
  if(start&&(entry.odometer<start.odometer||entry.date<start.date))return "Tankování nesmí být před odjezdem.";
  if(phase==="end"){
   if(end)return "Návrat už je zadaný. Upravte původní záznam.";
   const baseline=start||others.filter(l=>l.full).sort((a,b)=>a.odometer-b.odometer)[0];
   if(!entry.full||!baseline||entry.odometer<=baseline.odometer||entry.date<baseline.date)return "Pro návrat dotankujte do plna a zadejte vyšší tachometr než při první plné nádrži.";
   if(others.some(l=>l.odometer>entry.odometer||l.date>entry.date))return "Návrat musí být po všech tankováních.";
  }else if(end&&(entry.odometer>end.odometer||entry.date>end.date))return "Tankování je později než zaznamenaný návrat. Nejdříve upravte návrat.";
  if(others.some(l=>l.phase!=="start"&&l.odometer===entry.odometer&&l.date===entry.date&&l.litres===entry.litres&&l.amount===entry.amount))return "Stejné tankování už existuje.";
 }
 return "";
}
export function actualDistance(t:Trip){
 if(t.actualKm&&t.actualKm>0)return {km:t.actualKm,source:"Tachometr"};
 const logs=t.fuelLogs||[],ids=new Set(logs.map(l=>l.vehicleId));
 if(ids.size===1&&(t.vehicles?.length||0)<=1){const s=fuelSummary(logs);if(s.complete)return {km:s.km,source:"Tachometr (tankování)"};}
 if(t.tracks?.length)return {km:t.tracks.reduce((a,x)=>a+x.km,0),source:"GPS (GPX)"};
 return {km:0,source:"Bez měření"};
}
export function stats(trips:Trip[],stays:Stay[],photos:Photo[]){return {count:trips.length,done:trips.filter(t=>t.status==="done").length,planned:trips.reduce((a,t)=>a+(getRoute(t)?.km||t.manualKm||0),0),measured:trips.reduce((a,t)=>a+actualDistance(t).km,0),estimated:trips.filter(t=>!actualDistance(t).km).reduce((a,t)=>a+(t.actualRoute?.km||0),0),stops:trips.reduce((a,t)=>a+(t.actualStops?.length||0),0),nights:stays.filter(s=>s.status==="done").reduce((a,s)=>a+nights(s),0),paid:trips.reduce((a,t)=>a+allTripCosts(t,stays).reduce((p,c)=>p+c.actual,0),0),photos:photos.length,litres:trips.reduce((a,t)=>a+(t.fuelLogs||[]).reduce((s,l)=>s+l.litres,0),0)}}
