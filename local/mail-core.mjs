// Shared by the loopback Worker and the Node SMTP runner. No network access here.
const encoder=new TextEncoder(),decoder=new TextDecoder();
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)||[],n=>parseInt(n,16));
export const DAY=86400000;
export const hash=async s=>hex(await crypto.subtle.digest("SHA-256",encoder.encode(s)));
export const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const emailOK=s=>typeof s==="string"&&s.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(s);
const keyOf=key=>crypto.subtle.importKey("raw",unhex(key),"AES-GCM",false,["encrypt","decrypt"]);
export async function seal(secret,key){const iv=crypto.getRandomValues(new Uint8Array(12));return hex(iv)+":"+hex(await crypto.subtle.encrypt({name:"AES-GCM",iv},await keyOf(key),encoder.encode(JSON.stringify(secret))))}
export async function unseal(value,key){const [iv,data]=value.split(":");return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unhex(iv)},await keyOf(key),unhex(data))))}
export const defaults=()=>({enabled:false,host:"smtp.gmail.com",port:587,security:"starttls",username:"",password:"",from:"",name:"RoadAtlas – moje cesty",dailyLimit:100,footer:"",templates:{},autoInvites:true});
const text=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
export function cleanSettings(b,old=defaults()){
 const c={enabled:b.enabled===true,host: String(b.host||"").trim(),port:Number(b.port),security:b.security,username:String(b.username||"").trim(),password:b.password===""||b.password===undefined?old.password:b.password,from:String(b.from||"").trim(),name:String(b.name||"").trim(),dailyLimit:Number(b.dailyLimit),footer:String(b.footer||"").trim(),autoInvites:b.autoInvites===true};
 if(!/^[a-z0-9.-]{1,253}$/i.test(c.host)||!Number.isInteger(c.port)||c.port<1||c.port>65535||!["starttls","tls"].includes(c.security)||!text(c.username,254)||!text(c.password,512)||!text(c.name,120)||!text(c.footer,500)||!Number.isInteger(c.dailyLimit)||c.dailyLimit<1||c.dailyLimit>500||c.from&&!emailOK(c.from)||c.enabled&&(!emailOK(c.from)||!c.username||!c.password))throw Error("Zkontrolujte SMTP údaje, šifrování a denní limit.");
 const templates=b.templates===undefined?old.templates||{}:b.templates;
 if(!templates||typeof templates!=="object"||Array.isArray(templates))throw Error("Zkontrolujte SMTP údaje, šifrování a denní limit.");
 c.templates={};
 for(const kind of ["invite","registration","reset","reminder","test"]){const t=templates[kind];if(t===undefined)continue;if(!t||!text(t.subject,120)||!text(t.intro,500))throw Error("Zkontrolujte SMTP údaje, šifrování a denní limit.");c.templates[kind]={subject:t.subject,intro:t.intro}}
 return c;
}
export async function loadSettings(db,key){const row=await db.prepare("SELECT payload FROM roadatlas_mail_settings WHERE id=1").first();return row?await unseal(row.payload,key):defaults()}
export function publicSettings(c){const {password,...rest}=c;return {...rest,hasPassword:!!password}}
export async function queueStatement(db,key,{kind,recipient,subject,body,eventKey,userId="",scope="",ref="",expiresAt=Date.now()+3*DAY,now=Date.now()}){
 if(!emailOK(recipient)||!text(subject,220)||typeof body!=="string"||body.length>4000)throw Error("Neplatná zpráva.");
 const id=crypto.randomUUID(),payload=await seal({subject,body},key);
 return db.prepare("INSERT INTO roadatlas_mail_queue(id,event_key,kind,recipient,payload,user_id,scope,ref,next_at,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(event_key) DO NOTHING").bind(id,eventKey,kind,recipient,payload,userId,scope,ref,now,now,expiresAt);
}
export const dayString=(ms=Date.now())=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Prague",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ms));
const dayNumber=s=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const n=Date.parse(s+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n/DAY:NaN};
const safe=v=>String(v||"").replace(/[\x00-\x1f\x7f]/g," ").slice(0,140);
export function reminderCandidates(state,scope,user,owner,today=dayString()){
 const result=[],d=dayNumber(today);
 const emit=(kind,id,date,title,days)=>{
  const left=dayNumber(date)-d;if(!(left>=0&&left<=days)||typeof id!=="string"||!id)return;
  // Stable by date; changing names alone never causes duplicate mail.
  result.push({kind:"reminder",ref:JSON.stringify([kind,id,date]),subject:"RoadAtlas: "+title,body:title+"\nTermín: "+date+"\nOtevřete svůj RoadAtlas; zkontrolujte aktuální údaje v aplikaci.",expiresAt:(dayNumber(date)+1)*DAY});
 };
 for(const trip of state.trips||[]){
  if(trip.demo||trip.status!=="planned")continue;
  if(owner||scope.startsWith("group:")&&(trip.people||[]).some(p=>p.accountId===user))emit("trip",trip.id,trip.start,"Odjezd – "+safe(trip.name),7);
 }
 if(owner){
  for(const s of state.stays||[])if(s.status==="booked")emit("stay",s.id,s.checkin,"Příjezd k ubytování – "+safe(s.name),3);
  for(const v of state.garage||[])if(!v.archived)for(const x of v.vignettes||[])if(!x.archived)emit("vignette",v.id+":"+x.id,x.validUntil,"Konec platnosti známky – "+safe(v.name)+" / "+safe(x.country),7);
 }
 return result;
}
