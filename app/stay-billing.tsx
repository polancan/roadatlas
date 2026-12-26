"use client";
import type {Stay,StayBilling} from "./stay-model";
import type {Trip} from "./model";
import {costGroup,linkedStayCost,stayPlanned} from "./trip-costs";
import RateLookup from "./rate-lookup";
const format=(n:number)=>n.toLocaleString("cs-CZ",{style:"currency",currency:"CZK"});
export default function StayBillingFields({stay,trip,onChange,readOnly=false}:{stay:Stay;trip?:Trip;onChange:(b:StayBilling|undefined)=>void;readOnly?:boolean}){
 const b=stay.billing,mode=b?.mode||"review",people=trip?.people||[],eligible=trip?.costs.filter(c=>costGroup(c)==="stay")||[];
 const patch=(p:Partial<StayBilling>)=>onChange({...b,mode:b?.mode||"auto",...p});
 const chosen=b?.splitIds??people.map(p=>p.id),converted=stayPlanned(stay),linked=trip&&linkedStayCost(trip,stay);
 return <fieldset className="stay-billing-box" disabled={readOnly}><legend>Ubytování v rozpočtu a vyúčtování</legend>
 {!trip?<p className="muted small">Nejdříve přiřaďte pobyt k výletu. Platbu lze evidovat až u konkrétních účastníků.</p>:<>
 <label className="field"><span>Zahrnutí ubytování</span><select value={mode} onChange={e=>{const mode=e.target.value;if(mode==="review"){onChange(undefined);return}patch({mode:mode as StayBilling["mode"]})}}>
 {!b&&<option value="review">Starší pobyt – vyžaduje kontrolu</option>}<option value="auto">Automaticky z tohoto pobytu</option><option value="linked">Propojit s již zadaným výdajem</option><option value="excluded">Pouze evidence, bez nákladu</option></select></label>
 {mode==="review"&&<p className="split-note">Starý záznam se zatím automaticky nenačte, aby se ubytování nezapočítalo dvakrát. Vyberte, jak je účtováno.</p>}
 {mode==="linked"&&<><label className="field"><span>Existující výdaj za ubytování</span><select required value={linked?.id||""} onChange={e=>patch({linkedCostId:e.target.value||undefined})}><option value="">Vyberte položku</option>{eligible.map(c=><option key={c.id} value={c.id}>{c.name} · plán {format(c.planned)} / skutečnost {format(c.actual)}</option>)}</select></label><p className="muted small">Propojený výdaj zůstává jediným zdrojem částky, plátce a rozdělení; upravuje se v rozpočtu.</p></>}
 {mode==="auto"&&<>
 {eligible.length>0&&<p className="split-note">Ve výletu už existují ruční výdaje za ubytování. Pokud některý patří tomuto pobytu, zvolte propojení místo automatického zahrnutí.</p>}
 {stay.currency!=="CZK"&&stay.status!=="cancelled"&&<><label className="field"><span>Kurz Kč / {stay.currency} pro plán</span><input type="number" step="any" min="0.000001" value={b?.rate??""} onChange={e=>patch({rate:e.target.value?Number(e.target.value):undefined,rateDate:undefined})} placeholder="Zadejte kurz"/></label><RateLookup currency={stay.currency} date={stay.checkin} rate={b?.rate??0} disabled={readOnly} onRate={r=>patch({rate:r.rate,rateDate:r.date})}/></>}
 <div className="fuel-result"><span>Plán v CZK {stay.status==="cancelled"?"(zrušený pobyt)":""}</span><strong>{converted===null?"Chybí cena / kurz":format(converted)}</strong></div>
 <label className="field"><span>Skutečně zaplaceno celkem v Kč (po případné refundaci)</span><input type="number" min="0" max="1000000000" step=".01" value={b?.actualCzk??""} onChange={e=>patch({actualCzk:e.target.value===""?undefined:Number(e.target.value)})} placeholder="Prázdné = nepotvrzeno"/></label>
 {converted!==null&&stay.status!=="cancelled"&&<button type="button" className="btn secondary compact" onClick={()=>patch({actualCzk:converted})}>Převzít přepočtenou cenu jako zaplacenou</button>}
 <p className="muted small">Rezervováno ani absolvováno neznamená zaplaceno. Skutečná částka se uloží samostatně v Kč, takže změna kurzu ji zpětně nezmění. U storna zadejte jen skutečný nevrácený poplatek.</p>
 {people.length>0?<><label className="field"><span>Kdo zaplatil?</span><select value={b?.payerId||""} onChange={e=>patch({payerId:e.target.value||undefined})}><option value="">Zatím neurčeno</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div className="field"><span>Rozdělit rovným dílem mezi</span><div className="split-checks">{people.map(p=><label key={p.id}><input type="checkbox" checked={chosen.includes(p.id)} onChange={e=>patch({splitIds:e.target.checked?[...chosen,p.id]:chosen.filter(id=>id!==p.id)})}/>{p.name}</label>)}</div><button type="button" className="text-button" onClick={()=>patch({splitIds:undefined})}>Všichni cestující (automaticky)</button></div></>:<p className="muted small">Přidejte účastníky výletu pro rozúčtování.</p>}
 </>}
 </>}
 </fieldset>
}
