// Local distribution only. Never bind a wildcard/public interface.
import {networkInterfaces} from "node:os";
import {isIPv4} from "node:net";
import {readFile} from "node:fs/promises";
import {createSecureContext} from "node:tls";
import {X509Certificate} from "node:crypto";
const number=ip=>isIPv4(ip)?ip.split(".").reduce((n,v)=>(n*256+Number(v))>>>0,0):null;
export function isPrivateIPv4(ip){
 const n=number(ip);return n!==null&&((n>>>24)===10||(n>>>20)===0xac1||(n>>>16)===0xc0a8);
}
function maskValue(mask){
 const n=number(mask);if(n===null||n===0)return null;
 const inverted=(~n)>>>0;return ((inverted&(inverted+1))===0)?n:null;
}
export function lanCandidates(interfaces=networkInterfaces()){
 return Object.entries(interfaces).flatMap(([name,entries])=>(entries||[]).filter(i=>(i.family==="IPv4"||i.family===4)&&!i.internal&&isPrivateIPv4(i.address)&&maskValue(i.netmask)!==null).map(i=>({name,address:i.address,netmask:i.netmask})));
}
export function pickLan(requested,interfaces){
 let list;try{list=lanCandidates(interfaces)}catch{throw Error("Nelze načíst síťová rozhraní. LAN režim nebyl spuštěn.")}
 if(requested){
  if(!isPrivateIPv4(requested))throw Error("LAN adresa musí být konkrétní privátní IPv4 (10.x, 172.16–31.x, 192.168.x); 0.0.0.0 není povolena.");
  const found=list.find(i=>i.address===requested);
  if(!found)throw Error("Zadaná IP není přiřazena aktivnímu lokálnímu rozhraní: "+requested);
  return found;
 }
 if(list.length!==1)throw Error(list.length?"Je k dispozici více privátních adres. Spusťte s --bind IP: "+list.map(i=>i.address+" ("+i.name+")").join(", "):"Nenalezena privátní IPv4. Připojte počítač k místní síti.");
 return list[0];
}
export function peerAllowed(peer,network){
 const ip=typeof peer==="string"?peer.replace(/^::ffff:/i,""):"",a=number(ip),b=number(network.address),m=maskValue(network.netmask);
 return isPrivateIPv4(ip)&&isPrivateIPv4(network.address)&&m!==null&&(a&m)===(b&m);
}
export function parseArgs(args){
 const result={port:8787,initOnly:false,openBrowser:false,lan:false,allowHttpLan:false,listLan:false};
 const flags={"--init-only":"initOnly","--open":"openBrowser","--lan":"lan","--allow-http-lan":"allowHttpLan","--list-lan":"listLan"};
 const values={"--port":"port","--data-dir":"dataDir","--bind":"bind","--tls-cert":"certPath","--tls-key":"keyPath"};
 for(let i=0;i<args.length;i++){
  const arg=args[i];if(Object.hasOwn(flags,arg)){result[flags[arg]]=true;continue}
  if(Object.hasOwn(values,arg)){const v=args[++i];if(!v||v.startsWith("--"))throw Error("Chybí hodnota "+arg);result[values[arg]]=arg==="--port"?Number(v):v;continue}
  throw Error("Neznámý parametr: "+arg);
 }
 if(!Number.isInteger(result.port)||result.port<1024||result.port>65535)throw Error("Port musí být 1024–65535.");
 if(!result.lan&&(result.bind||result.allowHttpLan||result.certPath||result.keyPath))throw Error("Síťové parametry vyžadují --lan.");
 if(result.lan&&(result.initOnly||result.listLan))throw Error("--lan nelze kombinovat s --init-only nebo --list-lan.");
 if(!!result.certPath!==!!result.keyPath)throw Error("HTTPS vyžaduje současně --tls-cert a --tls-key.");
 if(result.lan&&!result.certPath&&!result.allowHttpLan)throw Error("Pro LAN použijte HTTPS certifikát/klíč nebo vědomě zvolte --allow-http-lan (jen důvěryhodná síť).");
 if(result.certPath&&result.allowHttpLan)throw Error("Vyberte buď HTTPS, nebo výslovný HTTP režim, nikoliv obojí.");
 return result;
}
export async function readTls(config,ip){
 if(!config.certPath)return undefined;
 const [cert,key]=await Promise.all([readFile(config.certPath),readFile(config.keyPath)]);
 const x509=new X509Certificate(cert);
 if(!x509.checkIP(ip))throw Error("HTTPS certifikát nemá vybranou LAN IP v Subject Alternative Name: "+ip);
 if(Date.now()<Date.parse(x509.validFrom)||Date.now()>Date.parse(x509.validTo))throw Error("HTTPS certifikát zatím neplatí nebo vypršel.");
 const options={cert,key,minVersion:"TLSv1.2"};
 createSecureContext(options); // Validate key/certificate match before opening the listener.
 return options;
}
