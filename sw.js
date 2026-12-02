const V='disco-v11';
const CORE=['./','index.html','styles.css','manifest.webmanifest','icon-192.png','icon-512.png'];
const FONT_CSS='https://fonts.googleapis.com/css2?family=PT+Serif:wght@400;700&display=swap';
/* Guarda la fuente (hoja de estilos + archivos) para que funcione sin conexión; si no hay internet al instalar, se omite */
async function cacheFonts(c){
  try{
    const r=await fetch(FONT_CSS);if(!r.ok)return;
    const css=await r.clone().text();await c.put(FONT_CSS,r);
    const urls=[...new Set(css.match(/https:\/\/fonts\.gstatic\.com[^)'"\s]+/g)||[])];
    await Promise.all(urls.map(async u=>{try{const f=await fetch(u);if(f.ok)await c.put(u,f)}catch(e){}}));
  }catch(e){}
}
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all([c.addAll(CORE),cacheFonts(c)])).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||!/^https?:$/.test(u.protocol)||u.hostname==='lrclib.net')return;
  if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('index.html')));return}
  e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{
    const font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
    if((res.ok||(font&&res.type==='opaque'))&&(u.origin===location.origin||font)){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}
    return res})));
});
