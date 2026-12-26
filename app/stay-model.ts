import {uid,type Trip} from "./model";
// Optional for backward compatibility. Old reservations deliberately require review.
export type StayBilling={mode:"auto"|"linked"|"excluded";rate?:number;rateDate?:string;actualCzk?:number;payerId?:string;splitIds?:string[];linkedCostId?:string};
export type Stay={id:string;tripId:string;name:string;city:string;address:string;checkin:string;checkout:string;status:"planned"|"booked"|"done"|"cancelled";cost:number|null;currency:string;provider:string;url:string;rating:number|null;note:string;billing?:StayBilling};
export const stayStatuses={planned:"Plánováno",booked:"Rezervováno",done:"Absolvováno",cancelled:"Zrušeno"};
export const blankStay=(trip?:Trip):Stay=>({id:uid(),tripId:trip?.id||"",name:"",city:"",address:"",checkin:trip?.start||"",checkout:trip?.end||"",status:"booked",cost:null,currency:"CZK",provider:"Booking.com",url:"",rating:null,note:"",billing:{mode:"auto"}});
export const nights=(s:Stay)=>Math.max(0,Math.round((Date.parse(s.checkout)-Date.parse(s.checkin))/86400000)||0);
export const stayCost=(s:Stay)=>s.cost===null?"—":new Intl.NumberFormat("cs-CZ",{maximumFractionDigits:2}).format(s.cost)+" "+s.currency;
export function bookingSearch(city:string,checkin:string,checkout:string,adults:number,rooms:number){const q=new URLSearchParams({ss:city,group_adults:String(adults),no_rooms:String(rooms),group_children:"0"});if(checkin&&checkout&&checkout>checkin){q.set("checkin",checkin);q.set("checkout",checkout)}return "https://www.booking.com/searchresults.cs.html?"+q.toString()}
export function cleanHotelLink(link:string){try{const u=new URL(link);if(u.protocol!=="https:"||u.username||u.password)return "";if(u.hostname==="booking.com"||u.hostname.endsWith(".booking.com")){if(!u.pathname.includes("/hotel/"))return "";u.search="";u.hash=""}return u.toString();}catch{return ""}}
const monthMap:Record<string,number>={leden:1,ledna:1,led:1,jan:1,january:1,unor:2,unora:2,uno:2,feb:2,february:2,brezen:3,brezna:3,bre:3,mar:3,march:3,duben:4,dubna:4,dub:4,apr:4,april:4,kveten:5,kvetna:5,kve:5,may:5,cerven:6,cervna:6,cvn:6,jun:6,june:6,cervenec:7,cervence:7,cvc:7,jul:7,july:7,srpen:8,srpna:8,srp:8,aug:8,august:8,zari:9,zar:9,sep:9,september:9,rijen:10,rijna:10,rij:10,oct:10,october:10,listopad:11,listopadu:11,lis:11,nov:11,november:11,prosinec:12,prosince:12,pro:12,dec:12,december:12};
const iso=(y:number,m:number,d:number)=>{const a=new Date(Date.UTC(y,m-1,d));return a.getUTCFullYear()===y&&a.getUTCMonth()===m-1&&a.getUTCDate()===d?String(y)+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"):""};
export function parseDate(s:string){let m=s.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/);if(m)return iso(+m[1],+m[2],+m[3]);m=s.match(/\b(\d{1,2})[./]\s*(\d{1,2})[./]\s*(20\d\d)\b/);if(m)return iso(+m[3],+m[2],+m[1]);const t=s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();m=t.match(/\b(\d{1,2})\.?\s+([a-z]+)\.?\s*,?\s*(20\d\d)\b/);if(m&&monthMap[m[2]])return iso(+m[3],monthMap[m[2]],+m[1]);m=t.match(/\b([a-z]+)\.?\s+(\d{1,2}),?\s+(20\d\d)\b/);if(m&&monthMap[m[1]])return iso(+m[3],monthMap[m[1]],+m[2]);return ""}
export function parseConfirmation(text:string):Partial<Stay>{
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 function field(re:RegExp){const i=lines.findIndex(x=>re.test(x));if(i<0)return "";const v=lines[i].replace(re,"").replace(/^\s*[:–-]\s*/,"").trim();return v||lines[i+1]||""}
 const name=field(/^(?:název ubytování|název hotelu|ubytovací zařízení|property name|hotel name|accommodation|property|hotel|ubytování)\s*[:–-]/i);
 const address=field(/^(?:adresa ubytování|adresa|property address|address)\s*[:–-]?\s*/i);
 const city=field(/^(?:město|destinace|city|destination)\s*[:–-]/i);
 const checkin=parseDate(field(/^(?:check[ -]?in|datum příjezdu|příjezd|přihlášení|od)\b\s*[:–-]?\s*/i));
 const checkout=parseDate(field(/^(?:check[ -]?out|datum odjezdu|odjezd|odhlášení|do)\b\s*[:–-]?\s*/i));
 const rawPrice=field(/^(?:celková cena|cena celkem|celkem|total price|total amount|total)\s*[:–-]?\s*/i);
 const priceMatch=rawPrice.match(/(?:\b(CZK|EUR|SEK|NOK|DKK|PLN|GBP|USD|CHF)\b|([€£$])|(?:Kč))?\s*(\d[\d\s.,]*)(?:\s*(CZK|EUR|SEK|NOK|DKK|PLN|GBP|USD|CHF|Kč|€|£|\$))?/i);
 let cost:number|null=null,currency="";if(priceMatch){const token=(priceMatch[1]||priceMatch[2]||priceMatch[4]||(/Kč/i.test(rawPrice)?"Kč":"")).toUpperCase();const c:Record<string,string>={"KČ":"CZK","€":"EUR","£":"GBP","$":"USD"};currency=c[token]||token;let n=priceMatch[3].trim().replace(/\s/g,"");const lastComma=n.lastIndexOf(","),lastDot=n.lastIndexOf(".");if(lastComma>lastDot&&n.length-lastComma<=3)n=n.replace(/\./g,"").replace(",",".");else if(lastDot>lastComma&&n.length-lastDot<=3)n=n.replace(/,/g,"");else n=n.replace(/[.,]/g,"");const amount=Number(n);if(currency&&Number.isFinite(amount)&&amount>=0)cost=amount;}
 const result:Partial<Stay>={provider:"Booking.com"};
 if(name&&name.length<160)result.name=name;if(address&&address.length<250)result.address=address;if(city&&city.length<160)result.city=city;if(checkin)result.checkin=checkin;if(checkout)result.checkout=checkout;if(cost!==null){result.cost=cost;result.currency=currency;}
 // Accept only a public accommodation detail link, never a private reservation management URL or PIN.
 const link=text.match(/https:\/\/(?:www\.)?booking\.com\/hotel\/[^\s<>"\]]+/i)?.[0];if(link){const clean=cleanHotelLink(link);if(clean)result.url=clean}
 return result;
}
