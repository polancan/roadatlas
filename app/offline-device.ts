/** Device-local opt-in copy. No API responses are put into the SW cache. */
import type {State} from "./model";
import {validateFuelLog} from "./travel-tools-model";
import type {Workspace,Identity} from "./workspace-model";
export type DeviceCopy={key:"active";account:string;workspace:Workspace;revision:number;base:State;current:State;generation:number;updatedAt:number;dirty:boolean};
export type DeviceFile={id:string;blob:Blob;tripId:string;kind:"receipt"};
const DB="roadatlas-device-v1",VERSION=1;
function database():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,VERSION);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains("copy"))db.createObjectStore("copy",{keyPath:"key"});if(!db.objectStoreNames.contains("files"))db.createObjectStore("files",{keyPath:"id"})};r.onerror=()=>reject(r.error);r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)}})}
function request<T>(r:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function readDevice():Promise<DeviceCopy|undefined>{const db=await database();try{return await request(db.transaction("copy").objectStore("copy").get("active"))}finally{db.close()}}
export async function readFiles():Promise<DeviceFile[]>{const db=await database();try{return await request(db.transaction("files").objectStore("files").getAll())}finally{db.close()}}
export function accountKey(identity:Identity){return String(identity.email||"").trim().toLowerCase()}
export function matches(copy:DeviceCopy|undefined,workspace:Workspace,identity:Identity){return !!copy&&!!accountKey(identity)&&copy.account===accountKey(identity)&&copy.workspace.id===workspace.id}
const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
const eq=(a:any,b:any):boolean=>{
 if(a===b)return true;if(a===null||b===null||typeof a!==typeof b||typeof a!=="object")return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>eq(v,b[i]));
 // Cloud JSON omits optional undefined properties. Treat omission and undefined consistently.
 const ka=Object.keys(a).filter(k=>a[k]!==undefined).sort(),kb=Object.keys(b).filter(k=>b[k]!==undefined).sort();return ka.length===kb.length&&ka.every((k,i)=>k===kb[i]&&eq(a[k],b[k]));
};
const isObj=(x:any)=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const keyOf=(x:any)=>isObj(x)?(typeof x.id==="string"?"id:"+x.id:typeof x.code==="string"?"code:"+x.code:null):null;
export class MergeConflict extends Error{constructor(public path:string){super("Současná změna ve stejné položce: "+path)}}
/** Merge by record ID. A divergent edit of one scalar or conflicting reorder is never overwritten. */
export function mergeDevice<T>(base:T,local:T,remote:T,path="data"):T{
 function go(b:any,l:any,r:any,p:string):any{
  if(eq(l,b))return r;if(eq(r,b)||eq(l,r))return l;
  if(Array.isArray(b)&&Array.isArray(l)&&Array.isArray(r)){
   const arrays=[b,l,r];if(arrays.some(a=>a.some(x=>keyOf(x)===null)||new Set(a.map(keyOf)).size!==a.length))throw new MergeConflict(p);
   const bm=new Map(b.map(x=>[keyOf(x)!,x])),lm=new Map(l.map(x=>[keyOf(x)!,x])),rm=new Map(r.map(x=>[keyOf(x)!,x]));
   const common=(a:any[])=>a.map(keyOf).filter(x=>bm.has(x!)&&lm.has(x!)&&rm.has(x!));
   const orderB=common(b),orderL=common(l),orderR=common(r);
   if(!eq(orderL,orderB)&&!eq(orderR,orderB)&&!eq(orderL,orderR))throw new MergeConflict(p+" (pořadí)");
   const preferred=!eq(orderL,orderB)?l:r;const extra=preferred===l?r:l;
   const keys=[...new Set([...preferred.map(keyOf),...extra.map(keyOf),...b.map(keyOf)])] as string[];
   return keys.flatMap(k=>{const v=go(bm.get(k),lm.get(k),rm.get(k),p+"/"+k);return v===undefined?[]:[v]});
  }
  // Optional arrays/objects independently created offline and online can merge against empty base.
  if(b===undefined&&Array.isArray(l)&&Array.isArray(r))return go([],l,r,p);
  if(b===undefined&&isObj(l)&&isObj(r))throw new MergeConflict(p);
  if(isObj(b)&&isObj(l)&&isObj(r)){
   const out:Record<string,unknown>=Object.create(null);for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){
    if(k==="__proto__"||k==="constructor"||k==="prototype")throw new MergeConflict(p);
    const v=go(b[k],l[k],r[k],p+"/"+k);if(v!==undefined)out[k]=v;
   }return out;
  }
  throw new MergeConflict(p);
 }
 return clone(go(base,local,remote,path));
}
/** Validate merged additions/edits without rejecting unrelated, already saved legacy history. */
export function validateMergedFuel(base:State,merged:State){
 for(const t of merged.trips){const before=base.trips.find(x=>x.id===t.id)?.fuelLogs||[],logs=t.fuelLogs||[];
 for(const l of logs){if(before.some(b=>b.id===l.id&&eq(b,l)))continue;const error=validateFuelLog(l,logs);if(error)throw new MergeConflict(t.name+" / tankování: "+error)}}
}
async function mutate(fn:(old:DeviceCopy|undefined)=>DeviceCopy|undefined,files:DeviceFile[]=[],removeIds:string[]=[]){
 const db=await database();try{return await new Promise<DeviceCopy|undefined>((resolve,reject)=>{
  const tx=db.transaction(["copy","files"],"readwrite"),store=tx.objectStore("copy"),r=store.get("active");let next:DeviceCopy|undefined,reason:unknown;
  tx.oncomplete=()=>resolve(next);tx.onabort=()=>reject(reason||tx.error||Error("Zápis do zařízení přerušen."));tx.onerror=()=>reject(reason||tx.error);
  // All writes run synchronously inside the IDB request callback, avoiding
  // transaction inactivity on mobile Safari after Promise/microtask suspension.
  r.onsuccess=()=>{try{next=fn(r.result as DeviceCopy|undefined);if(next)store.put(next);else store.delete("active");for(const f of files)tx.objectStore("files").put(f);for(const id of removeIds)tx.objectStore("files").delete(id)}catch(e){reason=e;try{tx.abort()}catch{reject(e)}}};
  r.onerror=()=>{reason=r.error;};
 })}finally{db.close()}
}
export async function enableDevice(state:State,revision:number,workspace:Workspace,identity:Identity){
 if(!accountKey(identity))throw Error("Nejdříve se přihlaste.");
 if(workspace.role==="viewer")throw Error("Pro offline zápis je potřeba oprávnění k úpravám.");
 const out=await mutate(old=>{if(old&&!matches(old,workspace,identity))throw Error("Na zařízení je kopie jiného prostoru. Nejdříve ji synchronizujte nebo bezpečně odstraňte.");if(old?.dirty)return old;
 return {key:"active",account:accountKey(identity),workspace,revision,base:clone(state),current:clone(state),generation:(old?.generation||0)+1,dirty:false,updatedAt:Date.now()}});
 try{await navigator.storage?.persist?.()}catch{}return out!;
}
export async function clearDevice(expectedGeneration:number){const db=await database();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(["copy","files"],"readwrite"),store=tx.objectStore("copy"),r=store.get("active");let reason:unknown;tx.oncomplete=()=>resolve();tx.onabort=()=>reject(reason||tx.error);tx.onerror=()=>reject(reason||tx.error);r.onsuccess=()=>{if(r.result?.generation!==expectedGeneration){reason=Error("Offline kopie se mezitím změnila. Obnovte přehled.");tx.abort();return}store.clear();tx.objectStore("files").clear();};r.onerror=()=>{reason=r.error}})}finally{db.close()}}
export async function editDevice(account:string,workspaceId:string,fn:(state:State)=>State,files:DeviceFile[]=[]){
 return await mutate(old=>{if(!old||old.account!==account||old.workspace.id!==workspaceId)throw Error("Offline kopie už není dostupná.");if(old.workspace.role==="viewer")throw Error("Prostor je pouze ke čtení.");
 const current=clone(fn(clone(old.current)));if(JSON.stringify(current).length>850000)throw Error("Offline data jsou příliš velká. Synchronizujte a zkraťte GPS stopy.");
 return {...old,current,dirty:!eq(current,old.base),generation:old.generation+1,updatedAt:Date.now()};
 },files);
}
/** Keep edits of the already-open main UI recoverable, without overwriting an offline journal. */
export async function stageMain(base:State,local:State,workspace:Workspace,identity:Identity){
 return await mutate(old=>{if(!matches(old,workspace,identity))return old;if(!old)return old;
 const current=mergeDevice(base,local,old.current);
 if(eq(current,old.current))return old;
 return {...old,current,dirty:!eq(current,old.base),generation:old.generation+1,updatedAt:Date.now()};
 });
}
export async function noteCloud(state:State,revision:number,workspace:Workspace,identity:Identity,prior?:State){
 return await mutate(old=>{
  if(!old||!matches(old,workspace,identity)||revision<old.revision)return old;
  const current=old.dirty?mergeDevice(prior||old.base,old.current,state):clone(state);
  return {...old,base:clone(state),current,revision,workspace,generation:old.generation+1,dirty:!eq(current,state),updatedAt:Date.now()}
 });
}
function receiptRefs(state:State){return new Set(state.trips.flatMap(t=>(t.fuelLogs||[]).flatMap(l=>l.receiptId?[l.receiptId]:[])))}
const query=(x:string)=>"?workspace="+encodeURIComponent(x);
export async function syncDevice(onStatus:(s:string)=>void=()=>{},expected?:{workspace:Workspace;identity:Identity}){
 const copy=await readDevice();if(!copy)return null;
 if(expected&&!matches(copy,expected.workspace,expected.identity))return null;
 if(!navigator.onLine)throw Error("Připojení není dostupné.");
 onStatus("Ověřuji účet a prostor…");
 const load=await fetch("/api/state"+query(copy.workspace.id),{cache:"no-store",signal:AbortSignal.timeout(12000)});if(!load.ok)throw Error("Nejdříve otevřete RoadAtlas a přihlaste se do původního prostoru.");
 const cloud=await load.json() as {state:State;revision:number;workspace:Workspace;identity:Identity};
 if(!cloud.identity||!cloud.workspace||!matches(copy,cloud.workspace,cloud.identity)||cloud.workspace.role==="viewer"||!Number.isSafeInteger(cloud.revision)||cloud.state?.version!==1||!Array.isArray(cloud.state.trips))throw Error("Přihlášený účet nebo oprávnění neodpovídá offline kopii. Nic nebylo odesláno.");
 const merged=copy.dirty?mergeDevice(copy.base,copy.current,cloud.state):cloud.state;validateMergedFuel(cloud.state,merged);
 if(JSON.stringify(merged).length>850000)throw Error("Sloučená data jsou příliš velká. Stáhněte offline zálohu.");
 const files=await readFiles(),refs=receiptRefs(merged),uploaded:string[]=[];
 for(const file of files){if(!refs.has(file.id))continue;onStatus("Nahrávám uložené účtenky…");
 const r=await fetch("/api/receipts/"+encodeURIComponent(file.id)+query(copy.workspace.id),{method:"PUT",body:file.blob,headers:{"Content-Type":"image/jpeg"},signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error("Účtenku se nepodařilo nahrát. Zůstává v telefonu.");uploaded.push(file.id)}
 let revision=cloud.revision;
 if(!eq(merged,cloud.state)){onStatus("Synchronizuji záznamy…");const res=await fetch("/api/state"+query(copy.workspace.id),{method:"PUT",headers:{"Content-Type":"application/json",...(cloud.identity.userId?{"X-RoadAtlas-Account":cloud.identity.userId}:{})},body:JSON.stringify({state:merged,revision}),signal:AbortSignal.timeout(18000)});
 if(res.status===409)throw Error("Prostor byl mezitím upraven. Zkuste synchronizovat znovu.");if(!res.ok)throw Error("Synchronizace se nezdařila. Vše zůstává v telefonu.");const j=await res.json() as {revision:number};if(!Number.isSafeInteger(j.revision))throw Error("Neplatná odpověď úložiště.");revision=j.revision;}
 // Clear attachments in a guarded transaction only when no newer edit arrived.
 let clean=false;
 await mutate(old=>{if(!old||old.account!==copy.account||old.workspace.id!==copy.workspace.id)return old;if(old.generation!==copy.generation)return old;
 clean=true;return {...old,workspace:cloud.workspace,base:clone(merged),current:clone(merged),revision,dirty:false,generation:old.generation+1,updatedAt:Date.now()}
 },[],[]); // remove successful files below, only if still the same device copy
 if(clean&&uploaded.length){await mutate(old=>{if(!old||old.account!==copy.account||old.workspace.id!==copy.workspace.id||old.generation!==copy.generation+1)throw Error("Mezitím přibyly nové záznamy. Synchronizujte znovu.");return old},[],uploaded).catch(()=>{})}
 onStatus(clean?"Synchronizováno.":"Nové místní změny čekají na další synchronizaci.");
 return {state:merged,revision,workspace:cloud.workspace,identity:cloud.identity,clean};
}
export function backupDevice(copy:DeviceCopy){const blob=new Blob([JSON.stringify(copy.current,null,2)],{type:"application/json"}),u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="roadatlas-offline-zaloha.json";a.style.display="none";document.body.appendChild(a);try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}}
