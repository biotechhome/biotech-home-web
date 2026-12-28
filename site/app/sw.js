// App shell only. Supabase and Google calls never touch this cache.
const C='bh-teacher-v5';
const SHELL=['./','app.css','data.js','ui.js','more.js','online.js','care.js','class.js','last.js','import.js','boot.js','manifest.webmanifest','icon-192.png','fonts/tiro-bangla-bengali-400-normal.woff2','fonts/tiro-bangla-latin-400-normal.woff2','vendor/jsQR.js','vendor/qrcode.js','../js/vendor/supabase.js','../assets/logo-clear.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('bh-teacher-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const base=new URL('./',self.registration.scope).pathname;const nav=e.request.mode==='navigate';if(nav&&!u.pathname.startsWith(base))return;
  const key=nav?base:u.pathname;
  // network first (3 s), then cache: a new version arrives as soon as there is internet
  e.respondWith((async()=>{const c=await caches.open(C),hit=await c.match(key);
    const net=fetch(e.request).then(r=>{if(r.ok&&!r.redirected)c.put(key,r.clone());return r});if(!hit)return net;
    return Promise.race([net,new Promise(r=>setTimeout(()=>r(hit),3000))]).then(r=>r.ok?r:hit).catch(()=>hit)})())});
