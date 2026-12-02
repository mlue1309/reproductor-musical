const V='disco-v10';
const CORE=['./','index.html','styles.css','manifest.webmanifest','icon-192.png','icon-512.png','fonts/BricolageGrotesque-Regular.ttf','fonts/BricolageGrotesque-Bold.ttf'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||!/^https?:$/.test(u.protocol)||u.hostname==='lrclib.net')return;
  if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('index.html')));return}
  e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{
    if(res.ok&&(u.origin===location.origin||/cdnjs|fonts\.g/.test(u.hostname))){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}
    return res})));
});
