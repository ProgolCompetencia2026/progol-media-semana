const CACHE = 'progol-media-semana-v30-admin';
const ASSETS = ['./','./index.html','./cloud.js','./cloud-config.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable.png','./apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('progol-media-semana-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', e => {
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 if(e.request.mode==='navigate') {e.respondWith(fetch(e.request,{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('network');const c=await caches.open(CACHE);await c.put('./index.html',r.clone());return r;}).catch(()=>caches.match('./index.html')));return;}
 if(ASSETS.some(a=>new URL(a,self.registration.scope).href===e.request.url))e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
