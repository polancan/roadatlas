// Local distribution only. Never deploy this wrapper to the public Internet.
import {handleMail} from "./mail-worker.mjs";
import {mailPage} from "./mail-page.mjs";
import roadatlas from "./index.js";
import {localUser,handleLocalAuth,localLoginPage} from "./local-auth.mjs";
const localHost=/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/i;
const blocked=()=>new Response("Nepovolená síťová adresa nebo původ požadavku RoadAtlas Local.",{status:403,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});
export default {async fetch(request,env,ctx){
 let url=new URL(request.url);const host=request.headers.get("host");
 // Even in LAN mode the Worker listens only on loopback. The independent
 // LAN gateway verifies the peer and Host; callers cannot supply its token.
 if(!localHost.test(url.host)||(host&&!localHost.test(host)))return blocked();
 if(env.ROADATLAS_LAN_ORIGIN){
  if(!env.ROADATLAS_PROXY_TOKEN||request.headers.get("x-roadatlas-proxy-token")!==env.ROADATLAS_PROXY_TOKEN)return blocked();
  const external=new URL(env.ROADATLAS_LAN_ORIGIN);
  external.pathname=url.pathname;external.search=url.search;
  const h=new Headers(request.headers);h.set("host",external.host);h.delete("x-roadatlas-proxy-token");
  request=new Request(new Request(external,request),{headers:h});url=external;
 }
 const origin=request.headers.get("origin"),api=url.pathname.startsWith("/api/");
 if(origin&&origin!==url.origin||api&&["cross-site","same-site"].includes(request.headers.get("sec-fetch-site")))return blocked();
 const user=await localUser(request,env);
 if(url.pathname.startsWith("/api/local-mail/"))return handleMail(request,env,user);
 if(url.pathname==="/local-mail")return user?mailPage():new Response(null,{status:303,headers:{Location:"/local-account","Cache-Control":"no-store"}});
 if(url.pathname==="/local-account")return localLoginPage(!!env.ROADATLAS_LAN_ORIGIN&&url.protocol==="http:");
 if(url.pathname.startsWith("/api/local-auth/"))return handleLocalAuth(request,env,user);
 if(!user){
  if(api)return Response.json({error:"Přihlaste se do RoadAtlasu."},{status:401,headers:{"Cache-Control":"private, no-store"}});
  if(url.pathname==="/")return new Response(null,{status:303,headers:{Location:"/local-account","Cache-Control":"no-store"}});
 }
 // x-roadatlas-account is an expected-account concurrency guard, not identity.
 const headers=new Headers(request.headers);
 for(const name of [...headers.keys()])if(name.startsWith("oai-authenticated-")||name.startsWith("x-forwarded-")||(name.startsWith("x-roadatlas-")&&name!=="x-roadatlas-account")||name==="forwarded")headers.delete(name);
 if(user){headers.set("oai-authenticated-user-id",user.id);headers.set("oai-authenticated-user-email",user.email)}
 const response=await roadatlas.fetch(new Request(request,{headers}),env,ctx);
 if(!api&&url.pathname!=="/")return response;
 const h=new Headers(response.headers);h.set("Cross-Origin-Resource-Policy","same-origin");h.set("Cache-Control","private, no-store");
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
}};
