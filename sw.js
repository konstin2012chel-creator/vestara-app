const CACHE='vestara-v24';
const SHELL=['./','./index.html','./svo-3d-overlay.js','./manifest.webmanifest','./three.min.js','./vehicles3d.js','./world3d.js','./army.js','./newsimg.js','./portraits.js','./quests.js','./VSKINS-winter-decorations.js','./VSKINS-models-v3.js','./local-ai.js','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin) return;
  e.respondWith(fetch(r).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy));return res;}).catch(()=>caches.match(r)));
});
