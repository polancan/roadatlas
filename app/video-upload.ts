import {PauseUpload} from "./photo-batch";
import {VIDEO_PART_BYTES,videoType} from "./video-model";
import {readVideoMetadata} from "./video-metadata";
import type {Photo} from "./photo-model";
export async function uploadVideo(file:File,tripId:string,query:string,headers:Record<string,string>,stopped:()=>boolean,progress:(value:string)=>void):Promise<Photo>{
 const mime=videoType(new Uint8Array(await file.slice(0,4096).arrayBuffer()));if(!mime)throw Error("Nepodporovaný formát videa (MP4, MOV nebo WebM).");
 const meta=await readVideoMetadata(file);
 const url="/api/photos/video"+query,sep=query?"&":"?";let id="",completing=false;
 const json=async(body:unknown)=>fetch(url,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 const checked=async(r:Response)=>{const j:any=await r.json();if(!r.ok)throw Error(j.error||"Přenos videa selhal.");return j};
 try{
  if(stopped())throw new PauseUpload("Přenos zastaven před odesláním.",false);
  const start=await checked(await json({action:"start",tripId,name:file.name,bytes:file.size,mime,...meta}));
  id=start.id;if(!id||start.partBytes!==VIDEO_PART_BYTES)throw Error("Server nepodporuje tento přenos.");
  const parts:{partNumber:number;etag:string}[]=[];
  for(let offset=0;offset<file.size;offset+=VIDEO_PART_BYTES){
   if(stopped())throw new PauseUpload("Přenos videa zastaven.",false);
   const part=parts.length+1;
   progress("Video: "+file.name+" · "+Math.floor(offset/file.size*100)+" %");
   parts.push(await checked(await fetch(url+sep+"id="+encodeURIComponent(id)+"&part="+part,{method:"PUT",headers,body:file.slice(offset,offset+VIDEO_PART_BYTES),signal:AbortSignal.timeout(120000)})));
  }
  if(stopped())throw new PauseUpload("Přenos videa zastaven.",false);
  completing=true;progress("Dokončuji video: "+file.name);
  const j=await checked(await json({action:"complete",id,parts}));if(!j.photo)throw Error("Chybí potvrzení uložení.");
  return j.photo;
 }catch(e){
  if(id&&!completing)await fetch(url+sep+"id="+encodeURIComponent(id),{method:"DELETE",headers,signal:AbortSignal.timeout(15000)}).catch(()=>{});
  if(completing)throw new PauseUpload("Dokončení videa se nepotvrdilo. Obnovte galerii před dalším importem.",true);
  if(e instanceof PauseUpload)throw e;
  throw new PauseUpload((e instanceof Error?e.message:"Přenos videa selhal.")+" Zkuste pokračovat po kontrole připojení.",false);
 }
}
