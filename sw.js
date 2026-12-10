'use strict';
const prefix='carnet-cuisine:'+self.registration.scope+':';
const cacheName=prefix+'v2.2';
const shell=['index.html','app.js','cuisine-core.js','cuisine-ui.js','famille/config.js','famille/client.js','cuisine.css','recipes.json','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','icon-180.png'];
const shellUrls=new Set(shell.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell.map(p=>new Request(new URL(p,self.registration.scope),{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const entry=new URL('index.html',self.registration.scope).href;
  const home=req.mode==='navigate' && [self.registration.scope,entry].includes(url.origin+url.pathname);
  const photo=/\/images\/\d{3}\.webp$/.test(url.pathname);
  if(!home&&!photo&&!shellUrls.has(req.url))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName),key=home?entry:req;
    const cached=await cache.match(key);if(cached)return cached;
    const result=await fetch(req);
    if(photo&&result.ok)await cache.put(key,result.clone());
    return result;
  })());
});
