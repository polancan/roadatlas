export type LivePoint={lat:number;lng:number;at:number;accuracy:number;gap?:boolean};
export type LiveSession={id:string;label:string;vehicleId:string;mine:boolean;createdAt:number;expiresAt:number;updatedAt:number;points:LivePoint[]};
export const LIVE_COLORS=["#007f75","#b34c34","#375bc7","#9b389f","#966a0a","#23764c","#b24481","#526d8a"];
export const LIVE_LIMIT=1200, LIVE_STALE_MS=90000, LIVE_MAX_HOURS=24;
export function liveColor(id:string,sessions?:{id:string}[]){const i=sessions?.findIndex(s=>s.id===id)??-1;if(i>=0)return i<LIVE_COLORS.length?LIVE_COLORS[i]:`hsl(${Math.round(i*137.508)%360} 65% 42%)`;return LIVE_COLORS[[...id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)%LIVE_COLORS.length];}
export function validPoint(p:unknown,now:number,started:number):p is LivePoint {
 if(!p||typeof p!=="object")return false;const v=p as LivePoint;
 return Number.isFinite(v.lat)&&Math.abs(v.lat)<=90&&Number.isFinite(v.lng)&&Math.abs(v.lng)<=180&&Number.isFinite(v.accuracy)&&v.accuracy>=0&&v.accuracy<=1000&&Number.isSafeInteger(v.at)&&v.at>=started-60000&&v.at<=now+60000&&v.at>=now-120000;
}
export function appendLive(points:LivePoint[],p:LivePoint):LivePoint[]{
 const prev=points.at(-1);if(prev&&p.at<=prev.at)return points;
 // A line never bridges a signal gap; compact only the old half when the bounded route grows.
 const last=prev&&p.at-prev.at>120000?{...p,gap:true}:p;
 const next=[...points,last];if(next.length<=LIVE_LIMIT)return next;
 const old=next.slice(0,600),keep=old.filter((v,i)=>i===0||i===old.length-1||i%2===0||v.gap||old[i+1]?.gap);
 return [...keep.slice(-600),...next.slice(600)].slice(-LIVE_LIMIT);
}
export function liveSegments(points:LivePoint[]):[number,number][][]{
 const s:[number,number][][]=[];for(const p of points){if(!s.length||p.gap)s.push([]);s.at(-1)!.push([p.lat,p.lng]);}return s;
}
export function liveStatus(s:LiveSession,now:number){const p=s.points.at(-1);return !p?"Čeká na první GPS bod":now-p.at>LIVE_STALE_MS?"Poslední známá poloha":"Aktuální poloha";}
