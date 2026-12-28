// Restrict access at an explicit LAN listener. Worker and credentials stay on
// loopback; a per-process token authenticates only this proxy to the worker.
import http from "node:http";
import https from "node:https";
const HOP=new Set(["connection","keep-alive","proxy-connection","proxy-authenticate","proxy-authorization","te","trailer","transfer-encoding","upgrade"]);
export const MAX_INGRESS_BYTES=24*1024*1024;
function headersWithoutHop(headers){
 const remove=new Set([...HOP,...String(headers.connection||"").toLowerCase().split(",").map(x=>x.trim())]);
 return Object.fromEntries(Object.entries(headers).filter(([n,v])=>v!==undefined&&!remove.has(n.toLowerCase())));
}
function reject(res,status,message){
 if(res.headersSent){res.destroy();return}
 res.writeHead(status,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Connection":"close"});res.end(message);
}
export function createLanServer({origin,backendPort,proxyToken,authorizePeer,tls}){
 const publicUrl=new URL(origin),host=publicUrl.host;
 if((publicUrl.protocol==="https:")!==!!tls||!Number.isInteger(backendPort)||typeof proxyToken!=="string"||proxyToken.length<32)throw Error("Neplatná LAN konfigurace.");
 const handler=(req,res)=>{
  if(!authorizePeer(req.socket.remoteAddress)||req.headers.host!==host||req.headers.origin&&req.headers.origin!==publicUrl.origin)return reject(res,403,"Přístup je povolen pouze z této místní sítě a správné adresy RoadAtlasu.");
  const path=req.url||"";
  if(!path.startsWith("/")||path.startsWith("//")||path.includes("\\")||/[^\x21-\x7e]/.test(path))return reject(res,400,"Neplatná cesta.");
  if(!["GET","HEAD","POST","PUT","PATCH","DELETE","OPTIONS"].includes(req.method))return reject(res,405,"Nepovolená metoda.");
  if(Number(req.headers["content-length"])>MAX_INGRESS_BYTES)return reject(res,413,"Požadavek je příliš velký (max. 24 MB včetně obálky).");
  const headers=headersWithoutHop(req.headers);
  // Preserve the expected-account guard; it can reject a stale client but never authenticates.
  for(const name of Object.keys(headers))if(name==="forwarded"||name.startsWith("x-forwarded-")||name.startsWith("oai-authenticated-")||name.startsWith("cf-")||(name.startsWith("x-roadatlas-")&&name!=="x-roadatlas-account"))delete headers[name];
  headers.host="127.0.0.1:"+backendPort;
  headers["x-roadatlas-proxy-token"]=proxyToken;
  let received=0,stopped=false;
  const up=http.request({hostname:"127.0.0.1",port:backendPort,method:req.method,path,headers},upstream=>{
   if(stopped){upstream.destroy();return}
   const h=headersWithoutHop(upstream.headers);h["x-content-type-options"]="nosniff";
   // OSM requires browsers to send an accurate Referer for interactive map tiles.
   // Only the atlas document needs it. External HTTPS requests receive the
   // site's origin, never the trip path/query; login, private files and APIs
   // keep no-referrer. Do not spoof identity or proxy/cache OSM tiles.
   const atlasDocument=(req.method==="GET"||req.method==="HEAD")&&(path==="/"||path.startsWith("/?"))&&upstream.statusCode===200&&/^text\/html(?:;|$)/i.test(String(h["content-type"]||""));
   h["referrer-policy"]=atlasDocument?"strict-origin-when-cross-origin":"no-referrer";
   res.writeHead(upstream.statusCode||502,h);
   upstream.on("error",()=>res.destroy());upstream.pipe(res);
  });
  const abort=()=>{stopped=true;up.destroy()};
  req.on("aborted",abort);req.on("error",abort);res.on("close",()=>{if(!res.writableEnded)abort()});
  up.on("error",()=>{if(!stopped)reject(res,502,"Lokální aplikace není dostupná.")});
  up.setTimeout(180000,()=>{abort();reject(res,504,"Vypršel čas požadavku.")});
  req.on("data",chunk=>{
   received+=chunk.length;
   if(received>MAX_INGRESS_BYTES){abort();req.pause();reject(res,413,"Požadavek je příliš velký.");return}
   if(!stopped&&!up.write(chunk))req.pause();
  });
  up.on("drain",()=>{if(!stopped)req.resume()});
  req.on("end",()=>{if(!stopped)up.end()});
 };
 const server=tls?https.createServer(tls,handler):http.createServer(handler);
 server.headersTimeout=15000;server.requestTimeout=180000;server.keepAliveTimeout=5000;
 server.maxHeadersCount=100;server.setTimeout(180000,socket=>socket.destroy());
 server.on("upgrade",(_req,socket)=>socket.destroy());
 server.on("connect",(_req,socket)=>socket.destroy());
 return server;
}
export async function listenLan(server,address,port){
 return new Promise((resolve,reject)=>{
  const error=e=>reject(e);server.once("error",error);
  server.listen(port,address,()=>{server.off("error",error);resolve(server.address())});
 });
}
export async function closeLan(server){
 if(!server?.listening)return;
 const closing=new Promise(resolve=>server.close(resolve));server.closeAllConnections();await closing;
}
