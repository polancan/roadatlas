import {access,reply} from "../../workspace-server";
import {parseCnbRates} from "../../exchange-model";
import {dateNumber} from "../../vignette-model";
export const dynamic="force-dynamic";
const memory=new Map<string,{expires:number;data:ReturnType<typeof parseCnbRates>}>();
const pending=new Map<string,Promise<ReturnType<typeof parseCnbRates>>>();
async function lookup(date:string){
 const hit=memory.get(date);if(hit&&hit.expires>Date.now())return hit.data;const active=pending.get(date);if(active)return active;
 const task=(async()=>{const parameter=date.split("-").reverse().join(".");const r=await fetch("https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/denni_kurz.txt?date="+encodeURIComponent(parameter),{signal:AbortSignal.timeout(10000),headers:{Accept:"text/plain"}});if(!r.ok)throw Error("Kurzy ČNB nejsou dostupné.");const data=parseCnbRates(await r.text(),date);if(memory.size>=60)memory.delete(memory.keys().next().value!);memory.set(date,{data,expires:Date.now()+3600000});return data})();pending.set(date,task);try{return await task}finally{pending.delete(date)}
}
export async function GET(req:Request){try{const a=await access(req);if("error" in a)return a.error;const u=new URL(req.url),date=u.searchParams.get("date")||"",currency=(u.searchParams.get("currency")||"").toUpperCase(),today=new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Europe/Prague"}).format(new Date());if(!Number.isFinite(dateNumber(date))||date<"1999-01-01"||date>today||!/^[A-Z]{3}$/.test(currency))return reply({error:"Vyberte skutečné datum výdaje a měnu."},400);if(currency==="CZK")return reply({currency,rate:1,date,source:"ČNB"});const data=await lookup(date);if(!data.rates[currency])return reply({error:"ČNB tuto měnu pro daný den nezveřejňuje. Zadejte kurz ručně."},404);return reply({currency,rate:data.rates[currency],date:data.date,source:"ČNB"})}catch(e){return reply({error:e instanceof Error&&/^(ČNB|Kurz pro zvolené datum)/.test(e.message)?e.message:"ČNB nedostupná. Zadejte kurz ručně."},503)}}
