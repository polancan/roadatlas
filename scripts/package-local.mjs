// Build output is required; this prepares an empty runtime directory, never copies live data.
import {mkdir,cp,readdir,stat} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),".."),dest=resolve(process.argv[2]||"RoadAtlas_Local");
try{await stat(dest);throw Error("Cílová složka již existuje; použijte novou cestu.")}catch(e){if(e.code!=="ENOENT")throw e}
await stat(resolve(root,"dist/server/index.js"));await mkdir(dest,{recursive:true});
for(const f of ["local-server.mjs","lan-config.mjs","lan-proxy.mjs","lan-test.mjs","mail-core.mjs","mail-runner.mjs","mail-test.mjs","local-lock.mjs","local-snapshot.mjs","verify-local.mjs","package.json","package-lock.json","START_RoadAtlas.cmd","START_RoadAtlas_LAN.cmd","BACKUP_RoadAtlas.cmd","RESTORE_RoadAtlas.cmd","TEST_RoadAtlas.cmd","start.sh","CTI_MNE.txt","PREHLED_TESTU.txt"]){await cp(resolve(root,"local",f),resolve(dest,f))}
for(const d of ["client","server"])await cp(resolve(root,"dist",d),resolve(dest,"dist",d),{recursive:true});
for(const f of ["local-entry.js","local-auth.mjs","mail-core.mjs","mail-worker.mjs","mail-page.mjs"])await cp(resolve(root,"local",f),resolve(dest,"dist/server",f));
await mkdir(resolve(dest,"migrations"));
for(const f of (await readdir(resolve(root,"drizzle"))).filter(f=>/^\d{4}_.+\.sql$/.test(f)))await cp(resolve(root,"drizzle",f),resolve(dest,"migrations",f));
for(const f of await readdir(resolve(root,"local/migrations")))await cp(resolve(root,"local/migrations",f),resolve(dest,"migrations",f));
await mkdir(resolve(dest,"data/db"),{recursive:true});await mkdir(resolve(dest,"data/files"),{recursive:true});
console.log("Prepared clean RoadAtlas Local runtime:",dest);
