import {parseConfirmation,parseDate} from "./stay-model";
import {currencies} from "./travel-tools-model";
export function decodeDocument(text:string,name:string){
 if(!name.toLowerCase().endsWith(".eml"))return text;
 const extract=(chunk:string,depth=0):string=>{
 if(depth>10)return "";
 const sep=chunk.match(/\r?\n\r?\n/);if(!sep||sep.index===undefined)return chunk;
 const h=chunk.slice(0,sep.index),b=chunk.slice(sep.index+sep[0].length);
 const boundary=h.match(/boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
 if(boundary)return b.split("--"+(boundary[1]||boundary[2])).slice(1).map(part=>extract(part.replace(/^\r?\n/,""),depth+1)).filter(Boolean).join("\n");
 const contentType=h.match(/content-type:\s*([^;\r\n]+)/i)?.[1]?.trim().toLowerCase();
 if(contentType&&contentType!=="text/plain")return "";
 if(/content-transfer-encoding:\s*base64/i.test(h)){try{return new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g,"")),c=>c.charCodeAt(0)))}catch{return ""}}
 if(/content-transfer-encoding:\s*quoted-printable/i.test(h)){const raw=b.replace(/=\r?\n/g,"");const bytes:number[]=[];for(let i=0;i<raw.length;i++){if(raw[i]==="="&&/^[\da-f]{2}$/i.test(raw.slice(i+1,i+3))){bytes.push(parseInt(raw.slice(i+1,i+3),16));i+=2}else bytes.push(...new TextEncoder().encode(raw[i]))}return new TextDecoder().decode(new Uint8Array(bytes))}
 return b;
 };return extract(text)
}
/** Correct only narrow OCR substitutions in a monetary suffix. Do not invent a
 * currency from unrelated text or convert ambiguous amounts. */
function moneySuffix(line:string){
 return line.replace(/(\d)\s*K[¢čcČC]\s*$/u,"$1 Kč");
}
const totalLabel=/^(?:celkem|celková cena|k úhradě|total(?: amount)?|grand total|summe|gesamt|razem)(?=\s|[:=]|$)\s*[:=]?\s*/i;
function totalValue(line:string){
 const m=moneySuffix(line).match(/^(\d[\d .,]*?)(?:\s*([A-Z]{3}|€|Kč|£|\$))?\s*$/i);
 if(!m)return null;
 let n=m[1].trim().replace(/\s/g,"");const c=n.lastIndexOf(","),d=n.lastIndexOf(".");
 if(c>d&&n.length-c<=3)n=n.replace(/\./g,"").replace(",",".");else if(d>c&&n.length-d<=3)n=n.replace(/,/g,"");else n=n.replace(/[.,]/g,"");
 const amount=Number(n),raw=(m[2]||"").toUpperCase(),currency=({"€":"EUR","£":"GBP","$":"USD","KČ":"CZK"} as Record<string,string>)[raw]||raw;
 if(!Number.isFinite(amount)||amount<0||raw&&!currencies.includes(currency))return null;
 return {amount,currency};
}
export function receiptFields(text:string){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 // Only a clearly labelled total; a following line is accepted if it contains
 // only a monetary amount. Contradictory totals are left for manual review.
 const totals=lines.flatMap((line,i)=>{
  if(!totalLabel.test(line))return [];
  const rest=line.replace(totalLabel,"");
  const v=totalValue(rest||lines[i+1]||"");
  return v?[v]:[];
 });
 const distinct=[...new Map(totals.map(v=>[v.amount+"|"+v.currency,v])).values()];
 const selected=distinct.length===1?distinct[0]:null;
 return {name:(lines.find(x=>!/^\d|^(?:receipt|invoice|účtenka|faktura|doklad|tax invoice)/i.test(x))||"").slice(0,140),amount:selected?.amount??0,currency:selected?.currency??"",totalFound:!!selected,ambiguousTotal:distinct.length>1,date:lines.map(parseDate).find(Boolean)||"",stay:parseConfirmation(text)};
}
/** Extract only unambiguous fuel quantities; a unit price per litre is not a quantity. */
export function fuelReceiptFields(text:string){
 const base=receiptFields(text),litres:number[]=[];
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 for(const raw of lines){
  // Tesseract sometimes reads a lower-case litre symbol as a vertical bar.
  // Only repair a decimal quantity on an explicit fuel-product line.
  const line=/\b(?:diesel|nafta|benz[ií]n|petrol|gasoline|super|adblue)\b/i.test(raw)?raw.replace(/(\d+[.,]\d{1,3})\s*\|\s*$/,"$1 l"):raw;
  if(/(?:cena za|unit price|preis pro|price per|price\/|[€£$]|(?:Kč|EUR|CZK|PLN|SEK|NOK|DKK|CHF|GBP|USD)\s*\/\s*l)\s*$/i.test(line)&&!/\d\s*(?:l|lit(?:res?|rů?|er))\b/i.test(line))continue;
  if(/(?:kapacita|capacity|tankinhalt|tank capacity|cena za|unit price|preis pro|price per|cena\/l)/i.test(line))continue;
  const patterns=[/(?<![\d.,])(\d{1,4}(?:[.,]\d{1,3})?)\s*(?:lit(?:res?|ers?|er|rů|ry|ru)|l)\b(?!\s*\/)/gi,/(?:množství|quantity|litres?|liters?|liter|menge|objem)\s*[:=]?\s*(\d{1,4}(?:[.,]\d{1,3})?)\b/gi];
  for(const re of patterns)for(const m of line.matchAll(re)){
   if(/(?:\/|\bper\s+|\bza\s+)\s*$/i.test(line.slice(0,m.index)))continue;
   if(/^(?:[.,]\d|\s*\/)/.test(line.slice(m.index!+m[0].length)))continue;
   const n=Number(m[1].replace(",","."));if(n>0&&n<=2000&&!litres.includes(n))litres.push(n);
  }
 }
 const odo=lines.map(x=>x.match(/(?:tachometr|odometer|kilometerstand)\s*[:=]?\s*(\d[\d .]{0,10})/i)?.[1]).filter(Boolean).map(x=>Number(x!.replace(/[ .]/g,""))).filter(x=>Number.isSafeInteger(x)&&x>=0&&x<=10000000);
 return {...base,litres:litres.length===1?litres[0]:null,ambiguousLitres:litres.length>1,odometer:odo.length===1?odo[0]:null};
}
export async function receiptCanvas(file:File,maxDimension=2600){
 if(file.size>20_000_000)throw Error("Snímek je příliš velký (max. 20 MB).");
 let image:ImageBitmap|HTMLImageElement;
 let url="";
 try{try{image=await createImageBitmap(file)}catch{url=URL.createObjectURL(file);image=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("Snímek nelze otevřít. Zkuste JPG nebo PNG."));img.src=url})}
 const scale=Math.min(1,maxDimension/Math.max(image.width,image.height));
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
 const c=canvas.getContext("2d");if(!c)throw Error("Snímek nelze zpracovat.");c.fillStyle="white";c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(image,0,0,canvas.width,canvas.height);if("close" in image)image.close();return canvas;
 }finally{if(url)URL.revokeObjectURL(url)}
}
export async function receiptJpeg(file:File){const canvas=await receiptCanvas(file);try{return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b&&b.size<=5_000_000?resolve(b):reject(Error("Fotografii dokladu se nepodařilo zmenšit.")),"image/jpeg",.88))}finally{canvas.width=0;canvas.height=0}}
let ocrScript:Promise<any>|undefined;
function loadOCR(){
 const w=window as any;if(w.Tesseract)return Promise.resolve(w.Tesseract);
 return ocrScript||(ocrScript=new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="/ocr/tesseract.min.js";script.onload=()=>resolve(w.Tesseract);script.onerror=()=>{ocrScript=undefined;reject(Error("OCR modul se nepodařilo načíst. Zkuste připojení nebo vložte text."))};document.head.appendChild(script)}));
}
/** Local OCR: recognition happens inside a same-origin Web Worker; no image is transmitted. */
export async function localOCR(file:File,languages="ces+eng",onProgress:(message:string)=>void=()=>{}){
 let worker:any;const canvas=await receiptCanvas(file);
 try{
 onProgress("Načítám OCR modul…");const t=await loadOCR();if(!t?.createWorker)throw Error("OCR modul není dostupný.");
 const origin=location.origin;
 worker=await t.createWorker(languages,1,{workerPath:origin+"/ocr/worker.min.js",corePath:origin+"/ocr/tesseract-core-lstm.wasm.js",langPath:origin+"/ocr",workerBlobURL:false,cacheMethod:"none",logger:(m:any)=>onProgress(m.status==="recognizing text"?"Rozpoznávám text: "+Math.round(m.progress*100)+" %":"Připravuji rozpoznávání…")});
 const result=await worker.recognize(canvas);return String(result?.data?.text||"").trim();
 }finally{if(worker)await worker.terminate();canvas.width=0;canvas.height=0;}
}

/** Odometer OCR is a suggestion, not a sensor. Ignore decimal trip meters and
 * prefer explicitly labelled total/ODO readings; contradictory candidates require review. */
export function odometerCandidates(text:string){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),labelled:number[]=[],other:number[]=[];
 for(const raw of lines){
  if(/\b(?:trip|denní|daily|range|dojezd|km\/h|mph|°c|rpm|avg)\b/i.test(raw)&&!/\b(?:odo|odometer|tachometr|celkem|total)\b/i.test(raw))continue;
  const hasLabel=/(?:\bodo(?:meter)?\b|tachometr|celkem|total(?: mileage)?|kilometerstand)/i.test(raw);
  const line=raw.replace(/(?:\bodo(?:meter)?\b|tachometr|celkem|total(?: mileage)?|kilometerstand)\s*[:=]?/ig,"");
  for(const m of line.matchAll(/(?<![\d.,])(?:\d{1,3}(?:[ \u00a0]\d{3}){1,2}|\d{1,7})(?![\d.,])/g)){
   const v=Number(m[0].replace(/[ \u00a0]/g,""));const suffix=line.slice(m.index!+m[0].length);
   if(/^\s*(?:[.,]\s*\d|:|°|%|km\/h|mph|rpm)/i.test(suffix)||/:\s*$/.test(line.slice(0,m.index))||!Number.isSafeInteger(v)||v<0||v>10000000)continue;
   if(hasLabel)labelled.push(v);else if(/^\s*(?:km\b|$)/i.test(suffix)&&m[0].replace(/\s/g,"").length>=4)other.push(v);
  }
 }
 const candidates=[...new Set(labelled.length?labelled:other)];
 return {value:candidates.length===1?candidates[0]:null,candidates};
}
export async function odometerFromPhoto(file:File,onProgress:(s:string)=>void=()=>{}){
 const text=await localOCR(file,"eng",onProgress);
 return {...odometerCandidates(text),text};
}
