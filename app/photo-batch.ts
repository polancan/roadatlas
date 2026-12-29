import {hasGPS,type Photo} from "./photo-model";
import {photoCalendarDate,tripPhotoGroups} from "./photo-trip-day";
import {VIDEO_MAX_BYTES,videoMimeFromName,isVideo} from "./video-model";
import type {Trip} from "./model";

export const PHOTO_BATCH_LIMIT=300;
export const PHOTO_MAX_BYTES=20*1024*1024;
export const photoKinds={video:"Video",gps:"S GPS",screenshot:"Možný screenshot / doklad",review:"Bez GPS – ke kontrole"} as const;
export type PhotoKind=keyof typeof photoKinds;

/** A suggestion, not image recognition. PNG without camera metadata is only
 * a candidate; never assign GPS or discard a file based on this heuristic. */
export function photoKind(p:Photo):PhotoKind {
 if(isVideo(p))return "video";
 if(/(?:screen[ _-]?(?:shot|capture)|snímek obrazovky|snimek obrazovky|print[ _-]?screen|booking|rezervac|receipt|uctenka|účtenka)/i.test(p.name))return "screenshot";
 if(hasGPS(p))return "gps";
 return p.mime==="image/png"&&!p.capturedAt?"screenshot":"review";
}
export function photoDay(p:Photo){return photoCalendarDate(p.capturedAt)}
export function sortPhotos(photos:Photo[]){return [...photos].sort((a,b)=>(b.capturedAt||"").localeCompare(a.capturedAt||"")||b.createdAt-a.createdAt||a.id.localeCompare(b.id))}
export function photoGroups(photos:Photo[],group:"day"|"tripday"|"kind"|"none",trips:Pick<Trip,"id"|"name"|"start"|"end">[]=[]):{key:string;label?:string;photos:Photo[]}[]{
 if(group==="tripday")return tripPhotoGroups(sortPhotos(photos),trips);
 const groups=new Map<string,Photo[]>();
 for(const p of sortPhotos(photos)){const key=group==="day"?photoDay(p):group==="kind"?photoKinds[photoKind(p)]:"";const entries=groups.get(key)||[];entries.push(p);groups.set(key,entries)}
 return [...groups].map(([key,photos])=>({key,photos}));
}
/** Suggest only same-trip, same-date EXIF neighbours within 30 min.
 * Never use upload time for guesses. User must explicitly apply a position. */
export function gpsNeighbours(p:Photo,photos:Photo[]){
 if(!p.capturedAt.includes("T")||!photoDay(p))return [];
 const at=Date.parse(p.capturedAt);if(!Number.isFinite(at))return [];
 return photos.filter(hasGPS).filter(x=>x.id!==p.id&&x.tripId===p.tripId&&photoDay(x)===photoDay(p)&&x.capturedAt.includes("T"))
 .map(photo=>({photo,minutes:Math.abs(Date.parse(photo.capturedAt)-at)/60000}))
 .filter(x=>x.minutes<=30).sort((a,b)=>a.minutes-b.minutes).slice(0,5);
}
export class PauseUpload extends Error {constructor(message:string,public mayHaveSent=true){super(message)}}
/** Independent sequential transfers. Ambiguous failures stop the queue; the
 * possibly committed item is not blindly retried. Remaining files were not sent. */
export async function runPhotoBatch<T extends {name:string;size:number}>(files:T[],send:(file:T)=>Promise<Photo>,options:{stopped:()=>boolean;progress:(index:number,total:number,file:T)=>void;uploaded:(photo:Photo)=>void}){
 const list=files.slice(0,PHOTO_BATCH_LIMIT);const failures:string[]=[];let ok=0,withGPS=0,i=0;
 for(;i<list.length&&!options.stopped();i++){
  const file=list[i];options.progress(i+1,list.length,file);
  const video=!!videoMimeFromName(file.name);if(!file.size||file.size>(video?VIDEO_MAX_BYTES:PHOTO_MAX_BYTES)){failures.push(file.name+": prázdný soubor nebo více než "+(video?512:20)+" MB");continue}
  try{const photo=await send(file);ok++;if(hasGPS(photo))withGPS++;options.uploaded(photo)}
  catch(e){failures.push(file.name+": "+(e instanceof Error?e.message:"Nahrání selhalo"));if(e instanceof PauseUpload){if(e.mayHaveSent)i++;break}}
 }
 return {ok,withGPS,failures,remaining:files.slice(i),processed:i};
}
