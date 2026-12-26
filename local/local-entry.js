// Local distribution only. Never deploy this wrapper to the public Internet.
import {handleMail} from "./mail-worker.mjs";
import {mailPage} from "./mail-page.mjs";
import roadatlas from "./index.js";
import {localUser,handleLocalAuth,localLoginPage} from "./local-auth.mjs";
const localHost=/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/i;
const blocked=()=>new Response("RoadAtlas Local je dostupný jen z tohoto počítače.",{status:403,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});
export default {async fetch(request,env,ctx){
 const url=new URL(request.url),host=request.headers.get("host"),origin=request.headers.get("origin"),api=url.pathname.startsWith("/api/");
 if(!localHost.test(url.host)||(host&&!localHost.test(host))||origin&&origin!==url.origin||api&&["cross-site","same-site"].includes(request.headers.get("sec-fetch-site")))return blocked();
 const user=await localUser(request,env);
 if(url.pathname.startsWith("/api/local-mail/"))return handleMail(request,env,user);
 if(url.pathname==="/local-mail")return user?mailPage():new Response(null,{status:303,headers:{Location:"/local-account","Cache-Control":"no-store"}});
 if(url.pathname==="/local-account")return localLoginPage();
 if(url.pathname.startsWith("/api/local-auth/"))return handleLocalAuth(request,env,user);
 if(!user){
  if(api)return Response.json({error:"Přihlaste se do RoadAtlasu."},{status:401,headers:{"Cache-Control":"private, no-store"}});
  if(url.pathname==="/")return new Response(null,{status:303,headers:{Location:"/local-account","Cache-Control":"no-store"}});
 }
 const headers=new Headers(request.headers);
 for(const name of [...headers.keys()])if(name.startsWith("oai-authenticated-")||["forwarded","x-forwarded-host","x-forwarded-proto","x-forwarded-for"].includes(name))headers.delete(name);
 if(user){headers.set("oai-authenticated-user-id",user.id);headers.set("oai-authenticated-user-email",user.email)}
 const response=await roadatlas.fetch(new Request(request,{headers}),env,ctx);
 if(!api&&url.pathname!=="/")return response;
 const h=new Headers(response.headers);h.set("Cross-Origin-Resource-Policy","same-origin");h.set("Cache-Control","private, no-store");
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
}};
