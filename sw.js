/* Offline shell: redact account data from cache; only same-origin static files are cached. */
const CACHE='hs-score-cloud-v6';
const SHELL=['./','./index.html','./app.js?v=cloud6','./cloud.js?v=cloud1','./cloud-config.js','./styles.css?v=cloud5','./manifest.webmanifest?v=3','./icon192.png','./icon512.png','./apple-touch-icon.png','./ocr/tesseract.min.js','./ocr/worker.min.js','./ocr/tesseract-core-lstm.js','./ocr/tesseract-core-lstm.wasm','./ocr/eng.traineddata.gz'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(path=>new Request(path,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hs-score-cloud-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;
 if(url.searchParams.has('hs-version-check')){event.respondWith(fetch(req,{cache:'no-store'}));return}
 if(req.mode==='navigate'){event.respondWith(fetch(req).then(resp=>{if(resp.ok){const copy=resp.clone();caches.open(CACHE).then(c=>c.put('./index.html',copy));}return resp}).catch(()=>caches.match('./index.html')));return}
 event.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(resp=>{if(resp.ok){const copy=resp.clone();caches.open(CACHE).then(c=>c.put(req,copy))}return resp})));
});
