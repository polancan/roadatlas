import {costGroup,allTripCosts} from "./trip-costs";
import {readDevice,readFiles,editDevice,clearDevice,backupDevice,syncDevice,matches,type DeviceCopy,type DeviceFile} from "./offline-device";
import {uid,fmt,money,type Trip,type Cost,type FuelLog,type Stop,type State} from "./model";
import {blankStay} from "./stay-model";
import {currencies,czk,validateFuelLog,fuelSummary,validCoord,actualDistance,parseGpx} from "./travel-tools-model";
import {localOCR,fuelReceiptFields,receiptJpeg,odometerFromPhoto} from "./document-tools";
const $=<T=HTMLElement>(id:string)=>document.getElementById(id) as unknown as T;
let copy:DeviceCopy|undefined,tripId="",mode="fuel",phase:FuelLog["phase"]="start",selectedVehicle="",pendingReceipt:File|null=null,syncing=false;
const today=()=>new Date().toLocaleDateString("sv-SE");
const esc=(x:unknown)=>String(x??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const status=(s:string,error=false)=>{$("status").textContent=s;$("status").classList.toggle("error",error)};
const selected=()=>copy?.current.trips.find(t=>t.id===tripId);
const id=()=>crypto.randomUUID();
const field=(label:string,name:string,type="text",value="",extra="")=>'<label>'+esc(label)+'<input name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
const str=(f:FormData,n:string)=>String(f.get(n)||"").trim();
const num=(f:FormData,n:string)=>{const s=str(f,n).replace(",",".");return s?Number(s):NaN};
const options=(a:string[])=>a.map(v=>'<option>'+esc(v)+'</option>').join("");
const dateField=()=>field("Datum","date","date",today(),"required");
const numberField=(label:string,name:string,integer=false)=>field(label,name,"text","",'inputmode="'+(integer?"numeric":"decimal")+'" required');
function tripPatch(state:State,fn:(t:Trip)=>Trip){if(!state.trips.some(t=>t.id===tripId))throw Error("Výlet už není dostupný.");return {...state,trips:state.trips.map(t=>t.id===tripId?fn(t):t)}}
async function commit(fn:(state:State)=>State,files:DeviceFile[]=[]){if(!copy)throw Error("Chybí offline kopie.");copy=await editDevice(copy.account,copy.workspace.id,fn,files);if(!copy)throw Error("Záznam nelze uložit.");status("Uloženo v telefonu. "+(navigator.onLine?"Synchronizace proběhne po ověření účtu.":"Čeká na signál."));pendingReceipt=null;render();if(navigator.onLine)void sync()}
function vehicleList(t:Trip){return [{id:"default",name:"Výchozí vozidlo"},...(t.vehicles||[]).map(v=>({id:v.id,name:v.name})),...Array.from(new Set((t.fuelLogs||[]).map(l=>l.vehicleId))).filter(v=>v!=="default"&&!(t.vehicles||[]).some(x=>x.id===v)).map(v=>({id:v,name:"Dříve evidované vozidlo"}))]}
function render(){
 $("empty").hidden=!!copy;$("content").hidden=!copy;if(!copy)return;const trips=copy.current.trips;
 if(!trips.some(t=>t.id===tripId))tripId=trips[0]?.id||"";
 $("trip").innerHTML=trips.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");($<HTMLSelectElement>("trip")).value=tripId;
 $("space").textContent=copy.workspace.name+" · "+(copy.dirty?"Čeká na synchronizaci":"Místní kopie připravena")+" · "+new Date(copy.updatedAt).toLocaleString("cs-CZ");
 const t=selected();$("main-link").setAttribute("href","/?mode=road"+(copy.workspace.id==="mine"?"":"&workspace="+encodeURIComponent(copy.workspace.id)));
 $("summary").innerHTML=t?'<div><small>Výdaje</small><strong>'+esc(money(allTripCosts(t,copy.current.stays||[]).reduce((a,c)=>a+c.actual,0)))+'</strong></div><div><small>Skutečná místa</small><strong>'+esc((t.actualStops||[]).length)+'</strong></div>':"<p>Žádný výlet v uložené kopii.</p>";
 document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===mode)));
 if(!t){$("editor").textContent="Výlet založte v hlavní aplikaci před odjezdem.";$("recent").textContent="";return}
 renderEditor(t);renderRecent(t);void showFiles();
}
async function showFiles(){try{const files=await readFiles();const area=$("pending-files");area.replaceChildren();if(!files.length)return;const p=document.createElement("small");p.textContent=files.length+" místních dokladů čeká na přenos. Záloha JSON neobsahuje jejich fotografie.";area.appendChild(p);for(const file of files){const b=document.createElement("button");b.type="button";b.className="secondary";b.textContent="Stáhnout místní doklad "+file.id.slice(0,8);b.onclick=()=>{const u=URL.createObjectURL(file.blob),a=document.createElement("a");a.href=u;a.download="roadatlas-doklad-"+file.id+".jpg";a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)};area.appendChild(b)}}catch{}}
function renderEditor(t:Trip){
 const v=vehicleList(t);if(!v.some(x=>x.id===selectedVehicle)){selectedVehicle=t.vehicles?.[0]?.id||"default";phase=(t.fuelLogs||[]).some(l=>l.vehicleId===selectedVehicle)?"fill":"start"}
 let html="";
 if(mode==="plan"){
 html="<h2>Plán a ubytování</h2><p>"+esc(t.start||"Bez termínu")+" – "+esc(t.end||"")+"</p><p>"+esc(t.description)+"</p>"+t.stops.map(s=>'<div class="entry"><strong>'+esc(s.name)+'</strong><small>Den '+esc(s.day)+' · '+esc(s.time)+' · '+esc(s.kind)+'</small><p>'+esc(s.note)+'</p><small>'+esc(s.lat)+', '+esc(s.lng)+'</small></div>').join("")+"<h3>Ubytování</h3>"+(copy?.current.stays||[]).filter(s=>s.tripId===t.id).map(s=>'<div class="entry"><strong>'+esc(s.name)+'</strong><small>'+esc(s.checkin)+" – "+esc(s.checkout)+'</small><p>'+esc([s.address,s.city].filter(Boolean).join(", "))+'</p></div>').join("")+"<h3>Kontakty posádky</h3>"+(t.people||[]).map(p=>'<div class="entry"><strong>'+esc(p.name)+'</strong><p>'+esc(p.contact?.phone||"")+' '+esc(p.contact?.email||"")+'</p>'+((p.contact?.emergencyName||p.contact?.emergencyPhone)?'<small>Nouzový kontakt: '+esc(p.contact?.emergencyName||"")+' '+esc(p.contact?.emergencyPhone||"")+'</small>':"")+'</div>').join("")+"<h3>Checklist</h3>"+t.checklist.map(c=>'<div class="entry">'+(c.done?"✓ ":"○ ")+esc(c.label)+'</div>').join("")+"<h3>Poznámky</h3><p>"+esc(t.notes)+"</p>";
 $("editor").innerHTML=html;return;
 }
 if(mode==="gps"){
 $("editor").innerHTML='<h2>Import skutečné GPS stopy</h2><p>V iOS použijte nativní záznamník RoadAtlas GPS nebo jinou aplikaci s exportem GPX. Web při uspání neudrží spolehlivě sledování na pozadí.</p><label>Vyberte soubor GPX<input type="file" id="gpx" accept=".gpx,application/gpx+xml,application/xml"></label><p class="muted" id="gps-feedback">GPX se uloží do telefonu a synchronizuje po připojení.</p>';
 $<HTMLInputElement>("gpx").onchange=async e=>{const f=(e.target as HTMLInputElement).files?.[0];if(!f)return;try{if(f.size>20_000_000)throw Error("GPX je příliš velký.");const parsed=parseGpx(await f.text(),f.name,t);if(!parsed.track)throw Error("GPX neobsahuje skutečnou GPS stopu.");const track=parsed.track;await commit(s=>tripPatch(s,x=>{if((x.tracks||[]).some(y=>y.name===track.name&&y.pointCount===track.pointCount&&y.km===track.km))throw Error("Tato stopa už existuje.");if((x.tracks||[]).length>=10)throw Error("Maximálně 10 stop na výlet.");return {...x,tracks:[...(x.tracks||[]),track]}}));status("GPS stopa uložena: "+track.km.toFixed(1)+" km.")}catch(err){status(String(err),true)}};return;
 }
 if(mode==="fuel"){
 const sum=fuelSummary((t.fuelLogs||[]).filter(l=>l.vehicleId===selectedVehicle));
 html='<h2>Tankování a tachometr</h2><label>Vozidlo<select id="vehicle">'+v.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===selectedVehicle?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label><div class="summary"><div><small>Spotřeba '+(sum.complete?"za výlet":"měřeného úseku")+'</small><strong>'+(sum.consumption===null?"—":sum.consumption.toFixed(2).replace(".",",")+" l/100 km")+'</strong></div><div><small>Tankování</small><strong>'+esc(money(sum.cost))+'</strong></div></div><div class="phase">'+([["start","Odjezd"],["fill","Tankování"],["end","Návrat"]] as const).map(([m,l])=>'<button type="button" data-phase="'+m+'" aria-pressed="'+(phase===m)+'">'+l+'</button>').join("")+'</div><p class="muted">'+(phase==="start"?"Před odjezdem plná nádrž. Zadává se pouze tachometr.":phase==="end"?"Návrat: dotankovat do plna.":"Každé tankování, včetně částečného.")+'</p>';
 }
 html+='<form id="form"><fieldset>'+dateField();
 if(mode==="fuel"){
 if(phase!=="start")html+='<div class="photo"><strong>Účtenka</strong><label>Vyfotit / zvolit snímek<input id="receipt" type="file" accept="image/*" capture="environment"></label><label>Jazyk OCR<select id="language"><option value="ces+eng">Čeština / angličtina</option><option value="eng">Angličtina</option><option value="deu+eng">Němčina / angličtina</option></select></label><button type="button" id="ocr" class="secondary">Načíst údaje z dokladu</button><label><input type="checkbox" name="attach" checked> Přiložit snímek účtenky</label><small>Fotografii uložíme lokálně, v cloudu až po připojení.</small></div>';
 html+=numberField("Stav tachometru (km)","odometer",true)+'<div class="photo"><label>Foto tachometru<input id="odometer-photo" type="file" accept="image/*" capture="environment"></label><button type="button" id="read-odo" class="secondary">Rozpoznat stav</button><small>Ověřte, že jde o celkový stav km, nikoli denní počítadlo.</small></div>';
 if(phase!=="start")html+='<div class="row">'+numberField("Natankováno (l)","litres")+numberField("Částka","amount")+'</div><div class="row"><label>Měna<select name="currency">'+options(currencies)+'</select></label>'+field("Kurz Kč za 1 jednotku","rate","text","1",'inputmode="decimal" required')+'</div><label>Plátce<select name="payer"><option value="">Neurčeno</option>'+(t.people||[]).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></label>'+(phase==="fill"?'<label><input type="checkbox" name="full"> Dotankováno do plna</label>':"");
 html+=field("Čerpací stanice / poznámka","note");
 }else if(mode==="place"){
 html+=field("Název místa","name","text","","required maxlength=150")+'<button type="button" id="loc" class="secondary full">Použít moji GPS polohu</button><div class="row">'+field("Šířka","lat","number","","step=any min=-90 max=90 required")+field("Délka","lng","number","","step=any min=-180 max=180 required")+'</div><label>Typ<select name="kind">'+options(["Zastávka","Průjezd","Památka","Ubytování","Jídlo","Příroda"])+'</select></label>'+field("Čas","time","time",new Date().toTimeString().slice(0,5))+'<label>Poznámka<textarea name="note" maxlength="1000"></textarea></label>';
 }else if(mode==="expense"){
 html+=field("Název výdaje","name","text","","required maxlength=150")+'<label>Kategorie<select name="category">'+options(["Mýto a známky","Jídlo","Parkování","Vstupné","Doprava","Ubytování","Ostatní"])+'</select></label>'+numberField("Částka","amount")+'<label>Měna<select name="currency">'+options(currencies)+'</select></label>'+field("Kurz Kč za jednotku","rate","text","1",'inputmode="decimal" required')+'<label>Plátce<select name="payer"><option value="">Neurčeno</option>'+(t.people||[]).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></label>';
 }else if(mode==="stay"){
 const end=new Date();end.setDate(end.getDate()+1);html+=field("Název ubytování","name","text","","required maxlength=150")+field("Město","city")+field("Adresa","address")+field("Odjezd","checkout","date",end.toLocaleDateString("sv-SE"),"required")+field("Cena (nepovinná)","amount","text","",'inputmode="decimal"')+'<label>Měna<select name="currency">'+options(currencies)+'</select></label>';
 }
 html+='<button type="submit" class="full">Uložit do telefonu</button></fieldset></form>';if(mode!=="fuel")html="<h2>"+({place:"Skutečné místo",expense:"Výdaj",stay:"Nocleh"} as any)[mode]+"</h2>"+html;
 $("editor").innerHTML=html;
 const form=$<HTMLFormElement>("form"),input=(name:string)=>form.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement;
 document.querySelectorAll<HTMLButtonElement>("[data-phase]").forEach(b=>b.onclick=()=>{phase=b.dataset.phase as FuelLog["phase"];pendingReceipt=null;renderEditor(t)});
 if(mode==="fuel"){
 $<HTMLSelectElement>("vehicle").onchange=e=>{selectedVehicle=(e.target as HTMLSelectElement).value;phase=(t.fuelLogs||[]).some(l=>l.vehicleId===selectedVehicle)?"fill":"start";pendingReceipt=null;renderEditor(t)};
 if(phase!=="start"){
 $<HTMLInputElement>("receipt").onchange=e=>{pendingReceipt=(e.target as HTMLInputElement).files?.[0]||null};
 $<HTMLButtonElement>("ocr").onclick=async()=>{if(!pendingReceipt){status("Nejdříve vyberte fotografii.",true);return}try{form.querySelector("fieldset")!.disabled=true;const x=fuelReceiptFields(await localOCR(pendingReceipt,$<HTMLSelectElement>("language").value,status));if(x.litres!==null)input("litres").value=String(x.litres);if(x.totalFound)input("amount").value=String(x.amount);if(x.currency){input("currency").value=x.currency;input("rate").value=x.currency==="CZK"?"1":""}if(x.date)input("date").value=x.date;if(x.odometer!==null)input("odometer").value=String(x.odometer);if(x.name)input("note").value=x.name;status((x.totalFound?"":"Částka nebyla jednoznačně nalezena. ")+(x.ambiguousLitres?"Množství není jednoznačné. ":"")+"Zkontrolujte rozpoznané množství, cenu, měnu a datum.")}catch(e){status(String(e)+" · Zadejte ručně.",true)}finally{form.querySelector("fieldset")!.disabled=false}};
 }
 $<HTMLButtonElement>("read-odo").onclick=async()=>{const f=$<HTMLInputElement>("odometer-photo").files?.[0];if(!f){status("Vyberte fotografii tachometru.",true);return}try{form.querySelector("fieldset")!.disabled=true;const r=await odometerFromPhoto(f,status);if(r.value!==null){input("odometer").value=String(r.value);status("Navržený stav: "+fmt(r.value)+" km. Ověřte celkový tachometr.")}else status("Nelze jednoznačně určit stav. Kandidáti: "+(r.candidates.join(", ")||"žádní")+". Zadejte ručně.",true)}catch(e){status(String(e),true)}finally{form.querySelector("fieldset")!.disabled=false}};
 }else if(mode==="place"){
 $("loc").onclick=()=>{if(!navigator.geolocation){status("GPS není dostupná.",true);return}status("Zjišťuji aktuální polohu…");navigator.geolocation.getCurrentPosition(p=>{input("lat").value=p.coords.latitude.toFixed(6);input("lng").value=p.coords.longitude.toFixed(6);status("Poloha zjištěna, přesnost "+Math.round(p.coords.accuracy)+" m.")},()=>status("Polohu nelze získat, zadejte souřadnice.",true),{enableHighAccuracy:true,timeout:15000,maximumAge:10000})};
 }
 form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form),date=str(f,"date");if(!date)return;const fs=form.querySelector("fieldset")!;fs.disabled=true;try{
 const txId=id(),amount=num(f,"amount"),currency=str(f,"currency")||"CZK",rate=currency==="CZK"?1:num(f,"rate");
 if(mode==="fuel"){
 const l:FuelLog={id:txId,vehicleId:selectedVehicle,date,phase,odometer:num(f,"odometer"),litres:phase==="start"?0:num(f,"litres"),amount:phase==="start"?0:amount,currency:phase==="start"?"CZK":currency,rate:phase==="start"?1:rate,full:phase!=="fill"||f.has("full"),note:str(f,"note"),costId:phase==="start"?"":id()};
 const err=validateFuelLog(l,t.fuelLogs||[]);if(err)throw Error(err);const files:DeviceFile[]=[];
 if(phase!=="start"&&pendingReceipt&&f.has("attach")){l.receiptId=id();files.push({id:l.receiptId,blob:await receiptJpeg(pendingReceipt),tripId:t.id,kind:"receipt"})}
 await commit(s=>tripPatch(s,x=>{const error=validateFuelLog(l,x.fuelLogs||[]);if(error)throw Error(error);const occup=(x.people||[]).filter(p=>p.vehicleId===l.vehicleId).map(p=>p.id),vehicle=x.vehicles?.find(v=>v.id===l.vehicleId);const cost:Cost={id:l.costId,fuelId:l.id,name:"Tankování"+(vehicle?" · "+vehicle.name:"")+" · "+date,category:"Palivo",planned:0,actual:czk(l.amount,l.rate),payerId:str(f,"payer")||undefined,splitIds:x.vehicles?.length&&l.vehicleId!=="default"?occup:undefined,currency:l.currency,exchangeRate:l.rate,foreignActual:l.currency==="CZK"?undefined:l.amount,date};return {...x,fuelLogs:[...(x.fuelLogs||[]),l],costs:l.phase==="start"?x.costs:[...x.costs,cost]}}),files);phase="fill";render();
 }else if(mode==="place"){const lat=num(f,"lat"),lng=num(f,"lng");if(!validCoord(lat,lng))throw Error("Neplatné GPS souřadnice.");const day=Math.max(1,Math.min(365,Math.floor((Date.parse(date)-Date.parse(t.start))/86400000)+1||1)),stop:Stop={id:txId,name:str(f,"name"),lat,lng,day,time:str(f,"time"),kind:str(f,"kind"),note:str(f,"note"),visitedOn:date,source:"offline"};if(!stop.name)throw Error("Vyplňte jméno místa.");await commit(s=>tripPatch(s,x=>({...x,actualStops:[...(x.actualStops||[]),stop],actualRoute:undefined})));
 }else if(mode==="expense"){if(!Number.isFinite(amount)||amount<0||!Number.isFinite(rate)||rate<=0||!currencies.includes(currency)||!str(f,"name"))throw Error("Zkontrolujte cenu, měnu a kurz.");const c:Cost={id:txId,name:str(f,"name"),category:str(f,"category"),planned:0,actual:czk(amount,rate),currency,exchangeRate:rate,foreignActual:currency==="CZK"?undefined:amount,date,payerId:str(f,"payer")||undefined};await commit(s=>tripPatch(s,x=>({...x,costs:[...x.costs,c]})));
 }else{const checkout=str(f,"checkout");if(!checkout||checkout<=date||!str(f,"name")||str(f,"amount")&&(!Number.isFinite(amount)||amount<0))throw Error("Zkontrolujte datum odjezdu a cenu.");const stay={...blankStay(t),id:txId,name:str(f,"name"),city:str(f,"city"),address:str(f,"address"),checkin:date,checkout,cost:Number.isFinite(amount)?amount:null,currency,status:"done" as const,billing:t.costs.some(c=>costGroup(c)==="stay")?undefined:{mode:"auto" as const}};await commit(s=>({...s,stays:[...(s.stays||[]),stay]}));}
 }catch(e){status(e instanceof Error?e.message:String(e),true)}finally{fs.disabled=false}};
}
function renderRecent(t:Trip){
 const stops=(t.actualStops||[]).slice(-5).reverse(),fuel=(t.fuelLogs||[]).slice(-5).reverse(),stays=(copy?.current.stays||[]).filter(s=>s.tripId===t.id).slice(-4).reverse();
 $("recent").innerHTML='<h2>Poslední skutečné záznamy</h2>'+(fuel.map(l=>'<div class="entry"><strong>'+esc(l.phase==="start"?"Odjezd":l.phase==="end"?"Návrat":"Tankování")+' · '+esc(fmt(l.odometer))+' km</strong><small>'+esc(l.date)+' · '+esc(l.litres)+' l · '+esc(l.amount)+' '+esc(l.currency)+'</small></div>').join(""))+stops.map(s=>'<div class="entry"><strong>'+esc(s.name)+'</strong><small>'+esc(s.visitedOn)+' · '+esc(s.kind)+'</small></div>').join("")+stays.map(s=>'<div class="entry"><strong>'+esc(s.name)+'</strong><small>'+esc(s.checkin)+' · nocleh</small></div>').join("")+'<div class="entry"><strong>Skutečná vzdálenost: '+esc(fmt(actualDistance(t).km))+' km</strong><small>'+esc(actualDistance(t).source)+'</small></div>';
}
async function sync(){if(syncing||!copy||!navigator.onLine)return;syncing=true;$<HTMLButtonElement>("sync").disabled=true;try{const result=await syncDevice(s=>status(s));copy=await readDevice();if(result){$("space").textContent=(copy?.workspace.name||"")+" · "+(copy?.dirty?"Čeká na synchronizaci":"Synchronizováno");if(!copy?.dirty)status("Všechny záznamy synchronizovány.");void showFiles()}}catch(e){status((e instanceof Error?e.message:String(e))+" · Místní data zůstala zachována.",true)}finally{syncing=false;$<HTMLButtonElement>("sync").disabled=false}}
$("sync").onclick=()=>void sync();$("backup").onclick=()=>{if(copy)try{backupDevice(copy);status("Záloha připravena ke stažení. Zkontrolujte stažené soubory.")}catch{status("Stažení zálohy se nezdařilo.",true)}};
$("clear").onclick=async()=>{if(!copy)return;if(!confirm(copy.dirty?"Kopie obsahuje nesynchronizované změny a účtenky. Opravdu je chcete z tohoto zařízení odstranit?":"Odstranit místní kopii? Cloudová data zůstanou zachována."))return;try{await clearDevice(copy.generation);copy=undefined;render();status("Offline kopie odstraněna.")}catch(e){status(String(e),true)}};
$<HTMLSelectElement>("trip").onchange=e=>{tripId=(e.target as HTMLSelectElement).value;selectedVehicle="";pendingReceipt=null;render()};
document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach(b=>b.onclick=()=>{if(b.dataset.mode){mode=b.dataset.mode;pendingReceipt=null;render()}});
window.addEventListener("online",async()=>{if(await checkOnlineOwner()){status("Připojení obnoveno, synchronizuji…");void sync()}});window.addEventListener("offline",()=>status("Bez připojení. Záznamy se ukládají do telefonu.",true));
async function checkOnlineOwner(){
 if(!copy||!navigator.onLine)return true;
 try{
  const r=await fetch("/api/state?workspace="+encodeURIComponent(copy.workspace.id),{cache:"no-store",signal:AbortSignal.timeout(6000),redirect:"manual"});
  if(r.status===401||r.status===403||r.type==="opaqueredirect"){copy=undefined;render();status("Offline kopie patří jinému nebo nepřihlášenému účtu. Přihlaste se ke správnému účtu.",true);return false}
  if(r.ok){const j:any=await r.json();if(!matches(copy,j.workspace,j.identity)){copy=undefined;render();status("Offline kopie patří jinému účtu. Její data nebyla zobrazena.",true);return false}}
 }catch{} // A connection failure is legitimate offline usage on a trusted device.
 return true;
}
async function start(){try{copy=await readDevice();if(!await checkOnlineOwner())return;render();if(copy){status(navigator.onLine?"Offline deník připraven.":"Bez internetu · ukládám přímo do telefonu.");if(navigator.onLine)void sync()}else status("Místní kopie zatím není povolena.")}catch(e){status("Offline úložiště není dostupné: "+String(e),true)}}
void start();
