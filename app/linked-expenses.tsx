"use client";
import {BedDouble,Ship,AlertCircle,Pencil,Wallet} from "lucide-react";
import type {Cost,Trip} from "./model";
import type {Stay} from "./stay-model";
import {tripLedger,stayWarnings,stayCostRow,linkedStayCost} from "./trip-costs";
const czk=(n:number)=>n.toLocaleString("cs-CZ",{style:"currency",currency:"CZK",minimumFractionDigits:2});
export default function LinkedExpenses({trip,stays,readOnly,onStay,onCost,onFuel,onStays}:{trip:Trip;stays:Stay[];readOnly:boolean;onStay:(s:Stay)=>void;onCost:(c:Cost)=>void;onFuel:()=>void;onStays:()=>void}){
 const linked=stays.filter(s=>s.tripId===trip.id),warnings=stayWarnings(trip,stays);
 const extras=tripLedger(trip,stays).filter(r=>r.source==="ferry"||r.source==="fuel"&&!trip.costs.some(c=>c.id===r.cost.id));
 return <section className="panel linked-expenses"><div className="panel-head"><div><h2><BedDouble size={20}/> Náklady z rezervací a trasy</h2><p>Navázané položky se promítají do rozpočtu i vyúčtování bez vytváření kopie.</p></div><button className="btn secondary" onClick={onStays}>Ubytování</button></div><div className="panel-body">{!linked.length&&!extras.length&&<p className="muted small">Přiřaďte výlet k rezervaci nebo zadejte cenu plánovaného trajektu.</p>}
 {linked.map(s=>{const c=stayCostRow(trip,s)||(s.billing?.mode==="linked"?linkedStayCost(trip,s):undefined),w=warnings.find(x=>x.id===s.id);return <div key={s.id} className="linked-expense-row"><div><strong>{s.name}</strong><small>{s.checkin} – {s.checkout} · {s.cost===null?"Cena nezadána":s.cost.toLocaleString("cs-CZ")+" "+s.currency} · {s.billing?.mode==="linked"?"Propojený výdaj (nezapočítává se znovu)":s.billing?.mode==="excluded"?"Pouze evidence":!s.billing?"Čeká na kontrolu":"Z pobytu"}</small>{w&&<small className="negative"><AlertCircle size={14}/> {w.message}</small>}</div><div><small>Plán / skutečnost</small><strong>{c?czk(c.planned)+" / "+czk(c.actual):"—"}</strong></div><button className="btn secondary compact" disabled={readOnly} onClick={()=>onStay(s)}><Pencil size={15}/> Upravit</button></div>})}
 {extras.map(x=><div className="linked-expense-row" key={x.cost.id}><div><strong>{x.source==="ferry"?<Ship size={16}/>:<Wallet size={16}/>} {x.cost.name}</strong><small>{x.source==="ferry"?"Cena z plánu; platbu potvrďte zvlášť.":"Importovaný záznam bez výdaje; doplňte plátce v evidenci tankování."}</small></div><div><small>Plán / skutečnost</small><strong>{czk(x.cost.planned)} / {czk(x.cost.actual)}</strong></div><button className="btn secondary compact" disabled={readOnly} onClick={()=>x.source==="ferry"?onCost(x.cost):onFuel()}>{x.source==="ferry"?"Zaúčtovat":"Tankování"}</button></div>)}
 </div></section>
}
