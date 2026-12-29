const PREFIX='progol-media-semana-';
const CACHE=PREFIX+'v31';
const ASSETS=['./','./index.html','./cloud.js','./cloud-config.js','./v31.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable.png','./apple-touch-icon.png'];
self.addEventListener('install', event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate', event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', event=>{
  const req=event.request;
  if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
  if(req.mode==='navigate') {
    event.respondWith(fetch(req,{cache:'no-store'}).then(async response=>{
        if(!response.ok)throw Error('network');
        const cache=await caches.open(CACHE);await cache.put('./index.html',response.clone());return response;
    }).catch(()=>caches.match('./index.html')));
    return;
  }
  if(ASSETS.some(a=>new URL(a,self.registration.scope).href===req.url))
    event.respondWith(fetch(req,{cache:'no-store'}).then(async response=>{
      if(!response.ok)throw Error('network');
      const cache=await caches.open(CACHE);await cache.put(req,response.clone());return response;
    }).catch(()=>caches.match(req)));
});
