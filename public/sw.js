/* Only static, non-personal application files are cached. API, auth and
 * authenticated app HTML always go to the server. No location tracking in SW. */
const CACHE="roadatlas-offline-v18-1";
const shell=["/offline-journal.html","/offline-journal.css","/manifest.webmanifest","/icons/icon-192.png","/icons/icon-512.png","/icons/apple-touch-icon.png",...["model","vignette-model","trip-costs","stay-model","photo-model","travel-tools-model","document-tools","workspace-model","offline-device","offline-screen"].map(n=>"/offline/"+n+".js")];
const ocr=["/ocr/tesseract.min.js","/ocr/worker.min.js","/ocr/tesseract-core-lstm.wasm.js","/ocr/ces.traineddata.gz","/ocr/eng.traineddata.gz","/ocr/deu.traineddata.gz"];
const paths=new Set([...shell,...ocr]);
async function cacheFiles(urls){const c=await caches.open(CACHE);for(const path of urls){const response=await fetch(path,{cache:"reload",credentials:"same-origin"});if(!response.ok||response.redirected)throw Error("Offline soubor nedostupný: "+path);
 const ct=response.headers.get("content-type")||"";if(path!=="/offline-journal.html"&&ct.includes("text/html"))throw Error("Neočekávaný typ souboru.");
 if(path==="/offline-journal.html"){const text=await response.clone().text();if(!text.includes('id="editor"')||!text.includes("offline/offline-screen.js"))throw Error("Offline stránka není dostupná.")}
 await c.put(path,response);}}
self.addEventListener("install",e=>e.waitUntil(cacheFiles(shell).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith("roadatlas-offline-")&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener("message",e=>{if(e.data?.type==="prepare-ocr"){e.waitUntil(cacheFiles(ocr).then(()=>e.ports[0]?.postMessage({ok:true})).catch(err=>e.ports[0]?.postMessage({ok:false,error:String(err)})))}});
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);if(u.origin!==self.location.origin||e.request.method!=="GET")return;
 // Never intercept authentication, uploaded photos or application data.
 if(paths.has(u.pathname)&&!u.search){e.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(u.pathname)||await fetch(e.request)})());return;}
 if(e.request.mode==="navigate"&&u.pathname==="/"){e.respondWith(fetch(e.request).catch(async()=>await caches.match("/offline-journal.html")||Response.error()));}
});
