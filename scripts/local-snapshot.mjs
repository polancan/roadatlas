// Complete, offline directory snapshot. No dependency; no unsafe ZIP extraction.
import {mkdir,readdir,readFile,writeFile,stat,lstat,copyFile,rename,rm,realpath} from "node:fs/promises";
import {createHash,randomUUID} from "node:crypto";
import {createReadStream} from "node:fs";
import {resolve,dirname,relative,isAbsolute,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {acquireDataLock} from "./local-lock.mjs";
const FORMAT="roadatlas-local-snapshot-v1";
const inside=(parent,child)=>{const r=relative(parent,child);return r===""||(!r.startsWith(".."+sep)&&r!==".."&&!isAbsolute(r))};
async function hash(path){const h=createHash("sha256");for await(const chunk of createReadStream(path))h.update(chunk);return h.digest("hex")}
async function scan(dir){
 const rows=[];
 async function walk(base,r=""){for(const name of (await readdir(base)).sort()){
  if(name==="."||name===".."||/[\\/\u0000-\u001f]/.test(name))throw Error("Nepodporovaný název souboru.");
  const path=resolve(base,name),key=r?r+"/"+name:name,s=await lstat(path);
  if(s.isSymbolicLink())throw Error("Záloha nepodporuje symbolické odkazy.");
  if(s.isDirectory())await walk(path,key);
  else if(s.isFile()){rows.push({path:key,bytes:s.size,sha256:await hash(path)});if(rows.length>100000)throw Error("Příliš mnoho souborů.")}
  else throw Error("Nepodporovaný typ souboru.");
 }}
 if(!(await lstat(dir)).isDirectory())throw Error("Neplatná složka dat.");
 await walk(dir);return rows;
}
async function copyTree(from,to,files){
 await mkdir(to,{recursive:false});
 for(const row of files){const path=resolve(to,...row.path.split("/"));if(!inside(to,path)||path===to)throw Error("Neplatná cesta v seznamu.");await mkdir(dirname(path),{recursive:true});await copyFile(resolve(from,...row.path.split("/")),path);}
 // Preserve required directories, including an empty bucket.
 await mkdir(resolve(to,"db"),{recursive:true});await mkdir(resolve(to,"files"),{recursive:true});
}
function assertSame(a,b){const canonical=x=>JSON.stringify([...x].sort((a,b)=>a.path.localeCompare(b.path)));if(canonical(a)!==canonical(b))throw Error("Kontrolní součty nebo seznam souborů nesouhlasí.")}
async function validateSnapshot(snapshot){
 const p=resolve(snapshot,"manifest.json"),s=await lstat(p);if(!s.isFile()||s.size>40_000_000)throw Error("Neplatný manifest.");
 const m=JSON.parse(await readFile(p,"utf8"));
 if(m.format!==FORMAT||!Array.isArray(m.files)||m.files.length>100000)throw Error("Neplatný manifest zálohy.");
 const data=resolve(snapshot,"data");const actual=await scan(data);
 assertSame(m.files,actual);
 if(!actual.some(x=>x.path.startsWith("db/")&&/\.sqlite$/.test(x.path)))throw Error("V záloze nebyla nalezena databáze SQLite.");
 return actual;
}
async function realDestination(p){return resolve(await realpath(dirname(p)),p.split(sep).at(-1))}
export async function backup(dataDir,destination){
 const data=await realpath(dataDir);
 await mkdir(dirname(destination),{recursive:true});const dest=await realDestination(destination);
 if(inside(data,dest)||inside(dest,data))throw Error("Záloha musí být mimo složku data.");
 const release=await acquireDataLock(data),tmp=dest+".tmp-"+randomUUID();
 try{
  try{await lstat(dest);throw Error("Cílová složka již existuje.")}catch(e){if(e.code!=="ENOENT")throw e}
  const files=await scan(data);
  await mkdir(tmp);await copyTree(data,resolve(tmp,"data"),files);
  await writeFile(resolve(tmp,"manifest.json"),JSON.stringify({format:FORMAT,createdAt:new Date().toISOString(),files},null,2),{flag:"wx"});
  await validateSnapshot(tmp);
  await rename(tmp,dest);return dest;
 }finally{await rm(tmp,{recursive:true,force:true});await release()}
}
export async function restore(dataDir,snapshot){
 const data=await realpath(dataDir),source=await realpath(snapshot);
 if(inside(data,source)||inside(source,data))throw Error("Záloha musí být mimo složku data.");
 const release=await acquireDataLock(data),tmp=data+".restore-"+randomUUID(),old=data+".before-restore-"+randomUUID();
 try{
  const files=await validateSnapshot(source);
  await copyTree(resolve(source,"data"),tmp,files);
  assertSame(files,await scan(tmp));
  await writeFile(resolve(tmp,".mail-restored"),"1",{mode:0o600});
  await rename(data,old);
  try{await rename(tmp,data)}catch(e){await rename(old,data);throw e}
  return old; // Never remove the previous data automatically.
 }finally{await rm(tmp,{recursive:true,force:true});await release()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [action,destination,flag,custom]=process.argv.slice(2);
 const root=dirname(fileURLToPath(import.meta.url)),data=resolve(flag==="--data-dir"&&custom?custom:resolve(root,"data"));
 try{
  if(action==="backup"){
   const dest=resolve(destination||resolve(root,"backups","RoadAtlas-"+new Date().toISOString().replace(/[:.]/g,"-")));
   console.log("Záloha vytvořena a ověřena: "+await backup(data,dest));
  }else if(action==="restore"&&destination){
   if(process.env.ROADATLAS_CONFIRM_RESTORE!=="yes")throw Error("Obnova vyžaduje potvrzení. Použijte RESTORE_RoadAtlas.cmd nebo nastavte ROADATLAS_CONFIRM_RESTORE=yes.");
   console.log("Obnoveno. Předchozí data zachována: "+await restore(data,resolve(destination)));
  }else throw Error("Použití: node local-snapshot.mjs backup [cil] | restore slozka [--data-dir cesta]");
 }catch(e){console.error(e.message);process.exitCode=1}
}
