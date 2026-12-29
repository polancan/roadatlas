import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import ts from "typescript";
const require=createRequire(import.meta.url),cache=new Map(),root=resolve(dirname(new URL(import.meta.url).pathname),"../app");
function load(path){path=resolve(path);if(cache.has(path))return cache.get(path);const exports={};cache.set(path,exports);const js=ts.transpileModule(readFileSync(path+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function("exports","require",js)(exports,id=>id.startsWith(".")?load(resolve(dirname(path),id)):require(id));return exports}
const batch=load(root+"/photo-batch"),stay=load(root+"/stay-model");
const photo=(i,patch={})=>({id:String(i),tripId:"trip",name:"IMG_"+i+".jpg",mime:"image/jpeg",bytes:100,capturedAt:"2027-01-02T10:00:00",lat:49,lng:15,caption:"",place:"",createdAt:i,...patch});
const files=Array.from({length:301},(_,i)=>({name:"photo-"+i,size:100}));
let active=0,peak=0,received=0;
const report=await batch.runPhotoBatch(files,async f=>{active++;peak=Math.max(peak,active);await Promise.resolve();active--;return photo(f.name)},{stopped:()=>false,progress:()=>{},uploaded:()=>received++});
assert.equal(batch.PHOTO_BATCH_LIMIT,300);assert.equal(report.ok,300);assert.equal(report.withGPS,300);assert.equal(report.remaining.length,1);assert.equal(received,300);assert.equal(peak,1);
let calls=0;
const interrupted=await batch.runPhotoBatch(files.slice(0,6),async f=>{calls++;if(calls===3)throw new batch.PauseUpload("ambiguous response");return photo(f.name)},{stopped:()=>false,progress:()=>{},uploaded:()=>{}});
assert.equal(interrupted.ok,2);assert.equal(interrupted.remaining.length,3);assert.equal(calls,3);assert.equal(interrupted.remaining[0].name,"photo-3");
const invalid=await batch.runPhotoBatch([{name:"large",size:batch.PHOTO_MAX_BYTES+1},{name:"empty",size:0},files[0]],async f=>photo(f.name),{stopped:()=>false,progress:()=>{},uploaded:()=>{}});
assert.equal(invalid.ok,1);assert.equal(invalid.failures.length,2);
let done=0;const stopped=await batch.runPhotoBatch(files,async f=>photo(f.name),{stopped:()=>done===2,progress:()=>{},uploaded:()=>done++});assert.equal(stopped.ok,2);assert.equal(stopped.remaining.length,299);
const noGPS=photo(1,{lat:null,lng:null}),possible=photo(2,{name:"Screenshot_2027.png",mime:"image/png",lat:null,lng:null,capturedAt:""}),plain=photo(3,{mime:"image/png",lat:null,lng:null}),gps=photo(4,{capturedAt:"2027-01-02T10:05:00"}),far=photo(5,{capturedAt:"2027-01-02T11:00:00"}),foreign=photo(6,{tripId:"other"}),unknown=photo(7,{capturedAt:""});
assert.equal(batch.photoKind(noGPS),"review");assert.equal(batch.photoKind(possible),"screenshot");assert.equal(batch.photoKind(plain),"review");assert.equal(batch.photoKind(gps),"gps");
assert.deepEqual(batch.gpsNeighbours(noGPS,[gps,far,foreign,unknown]).map(x=>x.photo.id),["4"]);
assert.equal(batch.gpsNeighbours(possible,[gps]).length,0);
assert.deepEqual(batch.photoGroups([possible,photo(8,{capturedAt:"2027-01-03T10:00:00"}),gps],"day").map(g=>g.key),["2027-01-03","2027-01-02",""]);
assert.equal(batch.photoGroups([possible,noGPS,gps],"kind").length,3);
const fields=stay.parseConfirmation("Hotel: QA Horský hotel\nPříjezd: 2. 1. 2027\nOdjezd: 3. 1. 2027\nCelková cena: 125 EUR\nPIN: 1234");
assert.equal(fields.name,"QA Horský hotel");assert.equal(fields.checkin,"2027-01-02");assert.equal(fields.cost,125);assert.equal(fields.currency,"EUR");assert.ok(!JSON.stringify(fields).includes("1234"));
console.log("OK — 300 sequential transfers, overflow queue, interruption without blind retry, file limits, stop, screenshot hints, dates, same-trip GPS suggestions and booking extraction.");

// iOS Files alternative: standard ZIP directory is read once, each source is
// expanded only when the sequential upload runner asks for it. No archive upload.
const {deflateRawSync,crc32}=await import("node:zlib");
const {archivePhotos,fileSource}=load(root+"/photo-archive");
function makeZip(entries){
 const locals=[],dir=[];let offset=0;
 for(const {name,data,method=0,flags=0,badCRC=false,declaredSize=data.length} of entries){
  const filename=Buffer.from(name),payload=method===8?deflateRawSync(data):data,crc=(crc32(data)+(badCRC?1:0))>>>0;
  const h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(flags,6);h.writeUInt16LE(method,8);h.writeUInt32LE(crc,14);h.writeUInt32LE(payload.length,18);h.writeUInt32LE(declaredSize,22);h.writeUInt16LE(filename.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(flags,8);c.writeUInt16LE(method,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(payload.length,20);c.writeUInt32LE(declaredSize,24);c.writeUInt16LE(filename.length,28);c.writeUInt32LE(offset,42);
  locals.push(h,filename,payload);dir.push(c,filename);offset+=h.length+filename.length+payload.length;
 }
 const directory=Buffer.concat(dir),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);return new Blob([...locals,directory,end],{type:"application/zip"});
}
const bytes=Buffer.from([0xff,0xd8,0xff,0xe1,0x45,0x78,0x69,0x66,0,0,0xff,0xd9]);
const entries=Array.from({length:271},(_,i)=>({name:"Vylety/IMG_"+i+(i===270?".HEIC":".JPG"),data:bytes,method:i%2?8:0}));
entries.push({name:"Vylety/IMG_270.MOV",data:bytes},{name:"__MACOSX/._IMG_01.jpg",data:bytes},{name:"../outside.jpg",data:bytes});
const zip=makeZip(entries),parsed=await archivePhotos(zip);assert.equal(parsed.files.length,271);assert.equal(parsed.ignored,3);
let opens=0;const archiveReport=await batch.runPhotoBatch(parsed.files,async source=>{const f=await source.open();opens++;assert.deepEqual(Buffer.from(await f.arrayBuffer()),bytes);assert.equal(f.name,source.name);return photo(f.name)},{stopped:()=>false,progress:()=>{},uploaded:()=>{}});assert.equal(archiveReport.ok,271);assert.equal(opens,271);assert.equal(archiveReport.remaining.length,0);
const first=new File([bytes],"IMG_123.jpg",{type:"image/jpeg"});assert.equal(await fileSource(first).open(),first);
const bad=await archivePhotos(makeZip([{name:"crc.jpg",data:bytes,badCRC:true},{name:"overflow.jpg",data:Buffer.alloc(1024,1),method:8,declaredSize:10},{name:"no-method.png",data:bytes,method:99}]));for(const f of bad.files)await assert.rejects(f.open());
await assert.rejects(archivePhotos(makeZip([{name:"locked.jpg",data:bytes,flags:1}])));
await assert.rejects(archivePhotos(new Blob(["not a zip"])));
await assert.rejects(archivePhotos(makeZip([{name:"video.mov",data:bytes}])));
const preSend=await batch.runPhotoBatch(parsed.files,async()=>{throw new batch.PauseUpload("stopped before send",false)},{stopped:()=>false,progress:()=>{},uploaded:()=>{}});assert.equal(preSend.remaining.length,271);
console.log("OK — 271 photos from stored/deflated ZIP, exact bytes, ignored metadata/video/unsafe paths, CRC and size enforcement, encrypted/invalid archive rejection, pre-send resume.");
