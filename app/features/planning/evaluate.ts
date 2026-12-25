import {EURO, type TravelRule,type VehicleProfile,type TripProfile,type Combination} from "./model";
export type Match="possible"|"excluded"|"unknown";
export type Evaluation={match:Match;reasons:string[];sourceUnverified:boolean};
type Context={vehicle?:VehicleProfile;trip?:TripProfile;combination?:Combination;country:string;from?:string;until?:string;today:string};
// This is a conservative filter of manually entered rules, NOT a legal database
// or routing permission decision. Area matching is manual; no rule means no knowledge.
export function evaluateRule(rule:TravelRule,ctx:Context):Evaluation{
 const sourceUnverified=!rule.sourceUrl||!rule.checkedOn||rule.checkedOn>ctx.today||(Date.parse(ctx.today)-Date.parse(rule.checkedOn))/86400000>90;
 const result=(match:Match,reasons:string[]):Evaluation=>({match,reasons,sourceUnverified});
 if(rule.archived||rule.country!==ctx.country)return result("excluded",["Jiná země nebo archivované pravidlo."]);
 if(ctx.from&&rule.validUntil&&ctx.from>rule.validUntil||ctx.until&&rule.validFrom&&ctx.until<rule.validFrom)return result("excluded",["Mimo zadanou platnost."]);
 const unknown:string[]=[],no:string[]=[],yes:string[]=[];
 const c=rule.conditions,v=ctx.vehicle,t=ctx.trip,combo=ctx.combination;
 function check(enabled:boolean,value:boolean|undefined,label:string){if(!enabled)return;if(value===undefined)unknown.push(label);else if(!value)no.push(label);else yes.push(label)}
 check(!!c.fuels.length,v?.fuels.length?c.fuels.some(f=>v.fuels.includes(f)):undefined,"Palivo");
 check(!!c.vehicleTypes.length,v?.kind?c.vehicleTypes.includes(v.kind):undefined,"Druh vozidla");
 check(!!c.euroBelow,v?.euro?EURO.indexOf(v.euro)<EURO.indexOf(c.euroBelow as typeof EURO[number]):undefined,"Emisní norma");
 // With a trailer, use declared combination values; never silently use the solo vehicle.
 const gross=combo?.trailer==="none"?v?.grossKg:combo?.combinedGrossKg;
 const height=combo?.trailer==="none"?v?.heightCm:combo?.combinedHeightCm;
 check(c.grossAboveKg!==undefined,gross===undefined?undefined:gross>Number(c.grossAboveKg),"Hmotnost soupravy");
 check(c.heightAboveCm!==undefined,height===undefined?undefined:height>Number(c.heightAboveCm),"Výška soupravy");
 check(!!c.trailers.length,combo?.trailer?c.trailers.includes(combo.trailer):undefined,"Přívěs");
 check(!!c.accommodation.length,t?.accommodation.length?c.accommodation.some(a=>t.accommodation.includes(a)):undefined,"Způsob nocování");
 if((rule.validFrom||rule.validUntil)&&(!ctx.from||!ctx.until))unknown.push("Termín výletu");
 if(no.length)return result("excluded",no.map(x=>x+": podmínka nesplněna."));
 if(unknown.length)return result("unknown",unknown.map(x=>x+": chybí údaje."));
 return result("possible",yes.length?yes.map(x=>x+": odpovídá zadané podmínce."):[ "Pravidlo nemá další podmínky." ]);
}
