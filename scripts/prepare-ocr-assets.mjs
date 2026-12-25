import {mkdirSync,copyFileSync} from "node:fs";
import {resolve} from "node:path";
const out=resolve("public/ocr");mkdirSync(out,{recursive:true});
const copy=(from,to)=>copyFileSync(resolve("node_modules",from),resolve(out,to));
copy("tesseract.js/dist/tesseract.min.js","tesseract.min.js");
copy("tesseract.js/dist/tesseract.min.js.LICENSE.txt","tesseract.min.js.LICENSE.txt");
copy("tesseract.js/dist/worker.min.js","worker.min.js");
copy("tesseract.js/dist/worker.min.js.LICENSE.txt","worker.min.js.LICENSE.txt");
// Portable non-SIMD LSTM binary; the wasm.js bundle embeds the binary.
copy("tesseract.js-core/tesseract-core-lstm.wasm.js","tesseract-core-lstm.wasm.js");
copy("tesseract.js-core/LICENSE","CORE-LICENSE.txt");
for(const lang of ["ces","eng","deu"]){
 copy("@tesseract.js-data/"+lang+"/4.0.0_best_int/"+lang+".traineddata.gz",lang+".traineddata.gz");
 copy("@tesseract.js-data/"+lang+"/README.md",lang+"-README.md");
}
console.log("Prepared self-hosted offline-capable OCR assets.");
