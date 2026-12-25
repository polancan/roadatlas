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
export function receiptFields(text:string){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const total=lines.find(x=>/^(?:celkem|celková cena|k úhradě|total(?: amount)?|grand total|summe|gesamt|razem)\b/i.test(x))||"";
 const m=total.match(/(\d[\d .,]*)(?:\s*([A-Z]{3}|€|Kč|£|\$))?\s*$/i);
 let amount=0,currency="";
 if(m){let n=m[1].trim().replace(/\s/g,"");const c=n.lastIndexOf(","),d=n.lastIndexOf(".");if(c>d&&n.length-c<=3)n=n.replace(/\./g,"").replace(",",".");else if(d>c&&n.length-d<=3)n=n.replace(/,/g,"");else n=n.replace(/[.,]/g,"");amount=Number(n)||0;currency=({"€":"EUR","£":"GBP","$":"USD","KČ":"CZK"} as Record<string,string>)[(m[2]||"").toUpperCase()]||((m[2]||"").toUpperCase());if(!currencies.includes(currency))currency=""}
 return {name:(lines.find(x=>!/^\d|^(?:receipt|invoice|účtenka|faktura|doklad|tax invoice)/i.test(x))||"").slice(0,140),amount,currency,date:lines.map(parseDate).find(Boolean)||"",stay:parseConfirmation(text)};
}
let ocrScript:Promise<any>|undefined;
function loadOCR(){
 const w=window as any;if(w.Tesseract)return Promise.resolve(w.Tesseract);
 return ocrScript||(ocrScript=new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="/ocr/tesseract.min.js";script.onload=()=>resolve(w.Tesseract);script.onerror=()=>{ocrScript=undefined;reject(Error("OCR modul se nepodařilo načíst. Zkuste připojení nebo vložte text."))};document.head.appendChild(script)}));
}
/** Local OCR: recognition happens inside a same-origin Web Worker; no image is transmitted. */
export async function localOCR(file:File,languages="ces+eng",onProgress:(message:string)=>void=()=>{}){
 if(file.size>12_000_000)throw Error("Snímek je příliš velký (max. 12 MB).");
 const img=await createImageBitmap(file);
 let worker:any;const canvas=document.createElement("canvas");
 try{
 const scale=Math.min(1,2600/Math.max(img.width,img.height));
 canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
 const c=canvas.getContext("2d");if(!c)throw Error("Snímek nelze zpracovat.");c.fillStyle="white";c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(img,0,0,canvas.width,canvas.height);
 onProgress("Načítám OCR modul…");const t=await loadOCR();if(!t?.createWorker)throw Error("OCR modul není dostupný.");
 const origin=location.origin;
 worker=await t.createWorker(languages,1,{workerPath:origin+"/ocr/worker.min.js",corePath:origin+"/ocr/tesseract-core-lstm.wasm.js",langPath:origin+"/ocr",workerBlobURL:false,cacheMethod:"none",logger:(m:any)=>onProgress(m.status==="recognizing text"?"Rozpoznávám text: "+Math.round(m.progress*100)+" %":"Připravuji rozpoznávání…")});
 const result=await worker.recognize(canvas);return String(result?.data?.text||"").trim();
 }finally{img.close();if(worker)await worker.terminate();canvas.width=0;canvas.height=0;}
}
