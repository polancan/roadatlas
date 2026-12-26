import {mkdtemp,mkdir,writeFile,readFile,rm,cp} from "node:fs/promises";
import {resolve} from "node:path";
import {tmpdir} from "node:os";
import assert from "node:assert/strict";
import {backup,restore} from "./local-snapshot.mjs";
import {acquireDataLock} from "./local-lock.mjs";
const dir=await mkdtemp(resolve(tmpdir(),"ra-snapshot-test-"));
try{
 const data=resolve(dir,"data"),dest=resolve(dir,"snapshot");
 await mkdir(resolve(data,"db"),{recursive:true});await mkdir(resolve(data,"files","private"),{recursive:true});
 await writeFile(resolve(data,"db","test.sqlite"),"synthetic test database");
 await writeFile(resolve(data,"files","private","doc"),"secret fixture");
 const release=await acquireDataLock(data);
 await assert.rejects(backup(data,dest),/zamknutá/);
 await release();
 await backup(data,dest);
 await assert.rejects(backup(data,dest),/již existuje/);
 await writeFile(resolve(data,"files","private","doc"),"modified current data");
 const previous=await restore(data,dest);
 assert.equal(await readFile(resolve(data,"files","private","doc"),"utf8"),"secret fixture");
 assert.equal(await readFile(resolve(data,".mail-restored"),"utf8"),"1");
 assert.equal(await readFile(resolve(previous,"files","private","doc"),"utf8"),"modified current data");
 await writeFile(resolve(dest,"data","files","private","doc"),"tampered");
 await assert.rejects(restore(data,dest),/nesouhlasí/);
 assert.equal(await readFile(resolve(data,"files","private","doc"),"utf8"),"secret fixture");
 await assert.rejects(backup(data,resolve(data,"nested")),/mimo složku data/);
 console.log("OK — local snapshot lock, verified file checksums, preserve prior data, reject duplicate/tampered snapshot.");
}finally{await rm(dir,{recursive:true,force:true})}
