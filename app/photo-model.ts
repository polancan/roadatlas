export type Photo={id:string;tripId:string;name:string;mime:string;bytes:number;capturedAt:string;lat:number|null;lng:number|null;caption:string;place:string;createdAt:number};
export const hasGPS=(p:Photo):p is Photo&{lat:number;lng:number}=>typeof p.lat==="number"&&typeof p.lng==="number"&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
export const photoUrl=(p:Photo,download=false)=>"/api/photos/"+encodeURIComponent(p.id)+(download?"?download=1":"");
export const photoDate=(d:string)=>d?d.slice(0,10).split("-").reverse().join(". "):"Bez data pořízení";
