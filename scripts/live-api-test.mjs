// Isolated integration test against real SQLite and the authored API handlers.
// The existing workspace access helper is replaced with explicit synthetic memberships.
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE travel_state(id TEXT PRIMARY KEY,data TEXT NOT NULL,updated INTEGER NOT NULL);');
db.exec(readFileSync(new URL('../drizzle/0003_zippy_amphibian.sql',import.meta.url),'utf8'));
const trip={id:'trip-1',vehicles:[{id:'a'},{id:'b'}]};
for(const scope of ['group:shared','group:other'])db.prepare('INSERT INTO travel_state VALUES (?,?,?)').run(scope,JSON.stringify({trips:[trip]}),0);
const d1={prepare(sql){return {bind(...args){const s=db.prepare(sql);return {first:async()=>s.get(...args)||null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})}}}}};
const reply=(data,status=200)=>Response.json(data,{status});
const access=async req=>{const user=req.headers.get('x-user'),scope='group:'+new URL(req.url).searchParams.get('workspace');if(!user)return {error:reply({error:'not logged in'},401)};if(!(['alice','bob'].includes(user)&&scope==='group:shared'||user==='carol'&&scope==='group:other'))return {error:reply({error:'denied'},403)};return {workspace:{scope},user:{userId:user}}};
function moduleFor(path,requires){const source=readFileSync(new URL('../'+path,import.meta.url),'utf8'),js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const exports={};new Function('exports','require',js)(exports,name=>{if(!(name in requires))throw new Error(name);return requires[name]});return exports;}
const model=moduleFor('app/live-model.ts',{});
const api=moduleFor('app/api/live/route.ts',{'cloudflare:workers':{env:{DB:d1}},'../../workspace-server':{access,reply,sameOrigin:req=>!req.headers.get('origin')||req.headers.get('origin')==='https://test.invalid',uuid:s=>/^[\da-f-]{36}$/i.test(s)},'../../live-model':model});
async function call(method,user,body,more='',space='shared',tripId='trip-1',origin='https://test.invalid'){
 const req=new Request(`https://test.invalid/api/live?workspace=${space}&trip=${tripId}${more}`,{method,headers:{...(user?{'x-user':user}:{}),origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const r=await api[method](req);return {code:r.status,...await r.json()};}
const a=await call('POST','alice',{label:'Auto A',vehicleId:'a',hours:6,consent:true});assert.equal(a.code,201);
const b=await call('POST','bob',{label:'Auto B',vehicleId:'b',hours:6,consent:true});assert.equal(b.code,201);
assert.equal((await call('POST','alice',{label:'No consent',hours:6})).code,400);
assert.equal((await call('POST','alice',{label:'Wrong vehicle',vehicleId:'c',hours:6,consent:true})).code,400);
assert.equal((await call('GET',null)).code,401);assert.equal((await call('GET','carol')).code,403);assert.equal((await call('GET','carol',null,'','other')).sessions.length,0);
assert.equal((await call('GET','alice',null,'','shared','missing')).code,404);
const p={lat:50,lng:15,at:Date.now(),accuracy:10};
assert.equal((await call('PUT','alice',{id:a.id,point:p})).code,200);assert.equal((await call('PUT','bob',{id:b.id,point:{...p,lat:51,lng:16}})).code,200);
assert.equal((await call('PUT','bob',{id:a.id,point:p})).code,404);assert.equal((await call('PUT','alice',{id:a.id,point:{...p,lat:100}})).code,400);
const seen=await call('GET','bob');assert.equal(seen.sessions.length,2);assert.equal(seen.sessions.find(x=>x.id===a.id).mine,false);assert.equal(seen.sessions.find(x=>x.id===b.id).points[0].lat,51);
assert.equal((await call('DELETE','bob',null,'&id='+a.id)).code,200);assert.equal((await call('GET','alice')).sessions.length,2);
assert.equal((await call('DELETE','alice',null,'&id='+a.id,'shared','trip-1','https://foreign.invalid')).code,403);
assert.equal((await call('DELETE','alice',null,'&id='+a.id)).code,200);assert.equal((await call('GET','alice')).sessions.length,1);
// Expiration rejects future writes and actively removes points at next list request.
db.prepare('UPDATE road_atlas_live_sessions SET expires_at=? WHERE id=?').run(Date.now()-100,b.id);
assert.equal((await call('PUT','bob',{id:b.id,point:p})).code,404);assert.equal((await call('GET','bob')).sessions.length,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM road_atlas_live_sessions').get().n,0);
console.log('Live API: separate crews, opt-in, trip scope, cross-user access control, revocation, expired session cleanup passed.');db.close();
