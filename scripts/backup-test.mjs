// Exercise the actual state GET handler with isolated substitute storage and access.
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
const saved={version:1,trips:[{name:"Český výlet",id:"t1",tracks:[],stops:[]}],visited:[{code:"CZ"}],ideas:[],stays:[]};
const empty={version:1,trips:[],visited:[],ideas:[],stays:[]};
const rows={personal:{data:JSON.stringify(saved),updated:42}, "group:other":{data:JSON.stringify({...empty,ideas:[{name:"Other private workspace"}]}),updated:43}};
const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const deps={
 "cloudflare:workers":{env:{}},
 "@/db":{getDb:()=>({select:()=>({from:()=>({where:async(scope)=>rows[scope]?[rows[scope]]:[]})})})},
 "@/db/schema":{travelState:{id:"scope"}},
 "drizzle-orm":{eq:(_column,scope)=>scope},
 "../../backup-model":{parseBackup:JSON.parse},
 "../../workspace-server":{reply,sameOrigin:()=>true,access:async req=>{
  const user=req.headers.get("x-test-user"),id=new URL(req.url).searchParams.get("workspace")||"mine";
  if(!user)return {error:reply({error:"Přihlaste se"},401)};
  if(id==="other"&&user!=="other")return {error:reply({error:"Zakázáno"},403)};
  return {workspace:{id,scope:id==="other"?"group:other":user==="empty"?"empty":"personal",name:"Test",role:user==="viewer"?"viewer":"owner"},user:{displayName:"Test",email:"test@invalid",legacyOwner:false}};
 }},
 "../../workspace-model":{emptyState:()=>empty}
};
const code=ts.transpileModule(readFileSync(new URL("../app/api/state/route.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const api={};new Function("exports","require",code)(api,name=>{assert.ok(name in deps);return deps[name]});
const get=(user,q="download=json")=>api.GET(new Request("https://example.invalid/api/state?"+q,{headers:user?{"x-test-user":user}:{}}));
for(const [user,expected] of [["owner",saved],["viewer",saved],["empty",empty]]){
 const r=await get(user);assert.equal(r.status,200);assert.equal(r.headers.get("content-disposition"),'attachment; filename="roadatlas-zaloha.json"');assert.match(r.headers.get("content-type"),/application\/json/);assert.match(r.headers.get("cache-control"),/private, no-store/);assert.deepEqual(await r.json(),expected);
}
const normal=await get("owner","workspace=mine");assert.equal(normal.headers.get("content-disposition"),null);assert.deepEqual((await normal.json()).state,saved);
for(const [user,q,status] of [[null,"download=json",401],["owner","workspace=other&download=json",403]]){
 const r=await get(user,q);assert.equal(r.status,status);assert.equal(r.headers.get("content-disposition"),null);assert.ok(!(await r.text()).includes("Other private workspace"));
}
console.log("JSON backup: attachment header, exact state, UTF-8, no cache, old API format, empty state and authorization passed.");
