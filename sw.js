'use strict';
const cacheName='gs-shell-pages-646dd71493d5';
const paths=['/','/paper.css','/entry-646dd71493d5.js','/manifest.webmanifest','/apple-180.png','/icon-192.png','/icon-512.png','/maskable-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const box=await caches.open(cacheName);
 await box.addAll(paths.map(p=>new Request(p,{cache:'reload'})));
 await self.skipWaiting()
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('gs-shell-')&&k!==cacheName)await caches.delete(k);
 await clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url);
 if(url.origin!==location.origin||req.method!=='GET')return;
 const path=url.pathname==='/index.html'?'/':url.pathname;
 if(paths.includes(path))e.respondWith((async()=> (await (await caches.open(cacheName)).match(path))||fetch(req))())
});
