import {boundedJSON} from "./poi";
import {aiInstructions,parseProposal,type AdvisorContext} from "./model";
export type Provider={url:string;model:string;key?:string};
export function providerConfig(env:{ROADATLAS_AI_URL?:string;ROADATLAS_AI_MODEL?:string;ROADATLAS_AI_API_KEY?:string}):Provider|null{
 if(!env.ROADATLAS_AI_URL||!env.ROADATLAS_AI_MODEL)return null;
 try{const u=new URL(env.ROADATLAS_AI_URL),loopback=["localhost","127.0.0.1","[::1]"].includes(u.hostname);
  if(u.username||u.password||u.search||u.hash||!u.pathname.endsWith("/chat/completions")||!(u.protocol==="https:"||u.protocol==="http:"&&loopback)||env.ROADATLAS_AI_MODEL.length>200)return null;
  return {url:u.href,model:env.ROADATLAS_AI_MODEL,key:env.ROADATLAS_AI_API_KEY};
 }catch{return null}
}
export async function analyze(c:AdvisorContext,p:Provider,fetcher:typeof fetch=fetch){
 const r=await fetcher(p.url,{method:"POST",headers:{"Content-Type":"application/json",...(p.key?{Authorization:"Bearer "+p.key}:{})},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(90000),body:JSON.stringify({model:p.model,messages:[{role:"system",content:aiInstructions(c)},{role:"user",content:JSON.stringify(c)}],stream:false,response_format:{type:"json_object"},max_tokens:2500})});
 const body=await boundedJSON(r,256000),raw=body?.choices?.[0]?.message?.content;
 if(typeof raw!=="string")throw Error("No JSON proposal returned");
 return parseProposal(raw,c);
}
