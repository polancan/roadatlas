import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import ts from "typescript";
const files=["model","vignette-model","trip-costs","stay-model","photo-model","travel-tools-model","document-tools","workspace-model","offline-device","offline-screen"];
mkdirSync(new URL("../public/offline/",import.meta.url),{recursive:true});
for(const f of files){const source=readFileSync(new URL("../app/"+f+".ts",import.meta.url),"utf8");const r=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText.replace(/(from\s*["'])(\.\/[^"']+)(["'])/g,(_m,a,b,c)=>a+b+".js"+c);writeFileSync(new URL("../public/offline/"+f+".js",import.meta.url),r)}
console.log("Prepared offline journal scripts.");
