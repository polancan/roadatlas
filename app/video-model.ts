export const VIDEO_MAX_BYTES=512*1024*1024;
export const VIDEO_PART_BYTES=8*1024*1024;
export const VIDEO_MIMES=["video/mp4","video/quicktime","video/webm"] as const;
export type VideoMime=typeof VIDEO_MIMES[number];
export const isVideo=(p:{mime:string})=>p.mime.startsWith("video/");
export function videoMimeFromName(name:string):VideoMime|undefined {
 const ext=name.split(".").at(-1)?.toLowerCase();
 return ext==="mov"?"video/quicktime":ext==="mp4"||ext==="m4v"?"video/mp4":ext==="webm"?"video/webm":undefined;
}
export function videoType(bytes:Uint8Array):VideoMime|null {
 const ascii=(s:number,n:number)=>String.fromCharCode(...bytes.slice(s,s+n));
 if(bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3&&ascii(4,Math.min(4092,bytes.length-4)).includes("webm"))return "video/webm";
 if(bytes.length<16||ascii(4,4)!=="ftyp")return null;
 const n=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0);
 if(n<16||n>bytes.length||n%4!==0)return null;
 const brands=[ascii(8,4)];for(let i=16;i<n;i+=4)brands.push(ascii(i,4));
 if(brands.some(b=>/^(heic|heix|hevc|heim|heis|mif1|msf1|avif|avis)$/.test(b)))return null;
 if(brands.includes("qt  "))return "video/quicktime";
 return brands.some(b=>/^(isom|iso[2-9]|mp4[12]|avc1|M4V |M4VH|dash|MSNV)$/.test(b))?"video/mp4":null;
}
export function videoRange(header:string|null,size:number):{offset:number;length:number}|null|undefined {
 if(!header)return undefined;
 const m=/^bytes=(\d*)-(\d*)$/.exec(header.trim());if(!m||(!m[1]&&!m[2])||size<1)return null;
 if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<1)return null;return {offset:Math.max(0,size-n),length:Math.min(size,n)}}
 const start=Number(m[1]),end=m[2]?Number(m[2]):size-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start)return null;
 return {offset:start,length:Math.min(end,size-1)-start+1};
}
