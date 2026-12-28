const V='disco-v13';
const CORE=['./','index.html','styles.css','spotify.js','jsmediatags.min.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||!/^https?:$/.test(u.protocol)||u.hostname==='lrclib.net'||/spotify\.com$|scdn\.co$/.test(u.hostname))return;
  const same=u.origin===location.origin;
  if(r.mode==='navigate'||same){
    e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{
      if(same&&res.ok&&r.mode!=='navigate'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}
      return res}).catch(()=>caches.match(r).then(h=>h||caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{
    if(res.ok&&/cdnjs|fonts\.g/.test(u.hostname)){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}
    return res})));
});
