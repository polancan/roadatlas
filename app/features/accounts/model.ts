export type Contact={phone:string;address:string;email:string;emergencyName:string;emergencyPhone:string};
export type Profile={name:string;contact:Contact;shareContact:boolean;revision:number};
export type DirectoryContact={id:string;name:string;contact:Contact};
export const blankContact=():Contact=>({phone:"",address:"",email:"",emergencyName:"",emergencyPhone:""});
export const blankProfile=(name=""):Profile=>({name,contact:blankContact(),shareContact:false,revision:0});
const limits={phone:80,address:500,email:254,emergencyName:120,emergencyPhone:80} as const;
export const validEmail=(s:string)=>s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export function cleanContact(value:unknown):Contact{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Neplatná kontaktní karta.");
 const out=blankContact(),raw=value as Record<string,unknown>;
 for(const k of Object.keys(limits) as (keyof Contact)[]){const x=raw[k]===undefined?"":raw[k];if(typeof x!=="string"||x.length>limits[k]||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x))throw Error("Neplatný nebo příliš dlouhý kontaktní údaj.");out[k]=x.trim()}
 if(out.email&&!validEmail(out.email))throw Error("Zkontrolujte formát e-mailu.");
 return out;
}
export function cleanProfile(value:unknown):Profile{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Neplatný profil.");
 const v=value as Record<string,unknown>;
 if(typeof v.name!=="string"||!v.name.trim()||v.name.length>120||/[\u0000-\u001f]/.test(v.name)||typeof v.shareContact!=="boolean"||!Number.isSafeInteger(v.revision)||Number(v.revision)<0)throw Error("Zadejte jméno (max. 120 znaků) a platnou verzi profilu.");
 return {name:v.name.trim(),contact:cleanContact(v.contact),shareContact:v.shareContact,revision:Number(v.revision)};
}
// Explicit shared directory omits residential address and emergency contacts.
export function sharedContact(contact:Contact):Contact{return {...blankContact(),phone:contact.phone,email:contact.email}}
export function contactFilled(c?:Contact){return !!c&&Object.values(c).some(Boolean)}
export function phoneHref(value:string){const s=value.replace(/[^+\d]/g,"");return /^\+?\d{3,20}$/.test(s)?"tel:"+s:undefined}

// vCard 3.0: escape line breaks, delimiters and backslashes, fold by UTF-8 bytes.
const vEscape=(s:string)=>s.replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
const fold=(line:string)=>{const enc=new TextEncoder();let current="",length=0;const out:string[]=[];for(const c of line){const n=enc.encode(c).length;if(length+n>75){out.push(current);current=" ";length=1}current+=c;length+=n}out.push(current);return out.join("\r\n")};
export function vCards(people:{name:string;contact?:Contact}[]){
 const lines=people.filter(p=>p.name.trim()).flatMap(p=>{const c=cleanContact(p.contact||blankContact());return ["BEGIN:VCARD","VERSION:3.0","FN:"+vEscape(p.name.trim()),"N:;"+vEscape(p.name.trim())+";;;",...(c.phone?["TEL;TYPE=CELL:"+vEscape(c.phone)]:[]),...(c.email?["EMAIL;TYPE=INTERNET:"+vEscape(c.email)]:[]),...(c.address?["ADR;TYPE=HOME:;;"+vEscape(c.address)+";;;;"]:[]),"END:VCARD"]});
 return lines.map(fold).join("\r\n")+"\r\n";
}
