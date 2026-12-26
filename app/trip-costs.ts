// Canonical ledger for budgets, settlement, statistics and exports.
// Reservations, vignettes and ferry plans are projected rather than duplicated.
import {legPlan,type Cost,type Trip} from "./model";
import type {Stay} from "./stay-model";
import {vignetteCosts} from "./vignette-model";

export type CostGroup="fuel"|"stay"|"fees"|"other";
export const COST_GROUPS:CostGroup[]=["fuel","stay","fees","other"];
export const COST_LABELS:Record<CostGroup,string>={fuel:"Palivo a dobíjení",stay:"Ubytování",fees:"Cestovní poplatky",other:"Ostatní výdaje"};
const norm=(s:string)=>s.toLocaleLowerCase("cs").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
export function costGroup(c:Cost):CostGroup{
 const category=norm(c.category);
 if(c.fuelId||["palivo","dobijeni","tankovani","phm"].includes(category))return "fuel";
 if(category==="ubytovani")return "stay";
 if(c.id.startsWith("ferry-")||["myto a znamky","myto","dalnicni znamky","parkovani","doprava","trajekt","trajekty","tunely","tunely a mosty","tunel","mosty","most","cestovni poplatky"].includes(category))return "fees";
 return "other";
}
const amount=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
const round=(v:number)=>Math.round(v*100)/100;
export function stayPlanned(s:Stay):number|null{
 if(s.status==="cancelled")return 0;
 if(s.cost===null||!amount(s.cost))return null;
 const rate=s.currency==="CZK"?1:s.billing?.rate;
 return amount(rate)&&rate!>0&&Number.isFinite(s.cost*rate!)?round(s.cost*rate!):null;
}
export function linkedStayCost(t:Trip,s:Stay){return t.costs.find(c=>c.id===s.billing?.linkedCostId&&costGroup(c)==="stay")}
export function stayCostRow(t:Trip,s:Stay):Cost|undefined{
 if(s.tripId!==t.id||s.billing?.mode!=="auto")return;
 // A cancelled reservation has no planned cost. A real paid cancellation fee
 // or nonrefundable balance remains until the user expressly edits it.
 return {id:"stay:"+s.id,name:s.name,category:"Ubytování",planned:stayPlanned(s)??0,actual:s.billing.actualCzk??0,payerId:s.billing.payerId,splitIds:s.billing.splitIds,date:s.checkin,currency:s.currency,foreignPlanned:s.status==="cancelled"?0:s.cost??undefined,exchangeRate:s.currency==="CZK"?1:s.billing.rate,rateDate:s.billing.rateDate};
}
export function ferryCostRows(t:Trip):Cost[]{
 const used=new Set(t.costs.map(c=>c.id));
 return t.stops.slice(1).flatMap((b,i)=>{
  const a=t.stops[i],f=legPlan(t,a,b).ferry,id="ferry-"+a.id+"-"+b.id;
  // A manually booked expense with the historical stable id is authoritative.
  if(!f||!amount(f.priceCzk)||used.has(id))return [];
  used.add(id);
  return [{id,name:"Trajekt: "+f.name,category:"Trajekt",planned:f.priceCzk!,actual:0,date:f.departure?.slice(0,10)}];
 });
}
export type LedgerItem={cost:Cost;source:"expense"|"fuel"|"stay"|"vignette"|"ferry";ref:string};
export function tripLedger(t:Trip,stays:Stay[]=[]):LedgerItem[]{
 const stored:LedgerItem[]=t.costs.map(cost=>({cost,source:cost.fuelId?"fuel":"expense",ref:cost.id}));
 // FuelTracker writes a Cost with the same stable fuel/cost ID. Never add it again.
 // For an older/imported log without its expense, expose the amount as unresolved.
 const fallback:LedgerItem[]=(t.fuelLogs||[]).flatMap(l=>{
  if(l.phase==="start"||!(l.amount>0)||!(l.rate>0)||!Number.isFinite(l.amount*l.rate)||t.costs.some(c=>c.id===l.costId||c.fuelId===l.id))return [];
  const occupants=(t.people||[]).filter(p=>p.vehicleId===l.vehicleId).map(p=>p.id);
  return [{cost:{id:"fuel-log:"+l.id,name:"Tankování · "+l.date,category:"Palivo",planned:0,actual:round(l.amount*l.rate),fuelId:l.id,splitIds:t.vehicles?.length&&l.vehicleId!=="default"?occupants:undefined,date:l.date},source:"fuel" as const,ref:l.id}];
 });
 return [...stored,...fallback,...stays.flatMap(s=>{const cost=stayCostRow(t,s);return cost?[{cost,source:"stay" as const,ref:s.id}]:[]}),...vignetteCosts(t).map(cost=>({cost,source:"vignette" as const,ref:cost.id})),...ferryCostRows(t).map(cost=>({cost,source:"ferry" as const,ref:cost.id}))];
}
export const allTripCosts=(t:Trip,stays:Stay[]=[])=>tripLedger(t,stays).map(x=>x.cost);

export function stayWarnings(t:Trip,stays:Stay[]){
 return stays.filter(s=>s.tripId===t.id).flatMap(s=>{
  if(!s.billing&&s.status!=="cancelled"&&s.cost!==null)return [{id:s.id,message:"Starší pobyt – potvrďte zahrnutí nebo propojte existující výdaj."}];
  if(s.billing?.mode==="linked"&&!linkedStayCost(t,s))return [{id:s.id,message:"Propojený výdaj již není dostupný."}];
  if(s.billing?.mode==="auto"&&s.status!=="cancelled"&&stayPlanned(s)===null)return [{id:s.id,message:s.cost===null?"Chybí cena ubytování.":"Chybí platný kurz měny."}];
  if(s.billing?.mode==="auto"&&s.status==="done"&&s.billing.actualCzk===undefined)return [{id:s.id,message:"Pobyt absolvován, skutečná platba nepotvrzena."}];
  return [];
 });
}
