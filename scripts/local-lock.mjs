import {mkdir,writeFile,rm,realpath} from "node:fs/promises";
import {resolve,dirname,basename} from "node:path";
// Lock is outside the data directory so snapshots and atomic directory swaps
// do not move it. Never break stale locks automatically.
export async function acquireDataLock(path){
 const parent=dirname(resolve(path));await mkdir(parent,{recursive:true});
 const canonical=resolve(await realpath(parent),basename(path)),lock=canonical+".roadatlas-lock";
 try{await mkdir(lock)}catch(e){if(e.code==="EEXIST")throw Error("Data jsou zamknutá. Nejprve ukončete RoadAtlas a případné zálohování. Pokud zámek zůstal po pádu, ověřte, že žádný proces data nepoužívá.");throw e}
 try{await writeFile(resolve(lock,"owner.txt"),"PID "+process.pid+"\n"+new Date().toISOString()+"\n",{flag:"wx"})}catch(e){await rm(lock,{recursive:true,force:true});throw e}
 let released=false;
 return async()=>{if(!released){released=true;await rm(lock,{recursive:true,force:true})}};
}
