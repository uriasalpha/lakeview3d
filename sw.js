const V='lakeview3d-1',F=["./", "app.js", "data.js", "ground-area.jpg", "ground-camp.jpg", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "sim.js", "style.css", "three.min.js", "thumb.jpg"];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('lakeview3d-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(fetch(e.request).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
