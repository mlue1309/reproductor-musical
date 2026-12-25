/* Spotify: login (PKCE, sin secreto) + Web Playback SDK. Requiere Premium. */
const SP=(()=>{
const SC='streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state user-library-read playlist-read-private';
const K={id:'sp.client',tok:'sp.token',ver:'sp.verifier'};
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
const redirect=()=>location.origin+location.pathname;
let player=null,dev=null,tk=null,ctx=null,trackUri=null,seq=0,st={pos:0,stamp:0,dur:0,paused:true};
const AB='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const rnd=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>AB[x%62]).join('');
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function msg(m,quiet){$('spmsg').textContent=m;if(!quiet)status(m)}
function save(j,old){tk={access:j.access_token,refresh:j.refresh_token||(old&&old.refresh),exp:Date.now()+j.expires_in*1000};ls.set(K.tok,JSON.stringify(tk))}
async function tokenReq(p){const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:ls.get(K.id),...p})});const j=await r.json();if(!r.ok)throw new Error(j.error_description||j.error);return j}
async function getToken(){
  if(!tk){try{tk=JSON.parse(ls.get(K.tok))}catch(e){}}
  if(!tk)return null;
  if(Date.now()>tk.exp-60000){try{save(await tokenReq({grant_type:'refresh_token',refresh_token:tk.refresh}),tk)}catch(e){logout();return null}}
  return tk.access;
}
async function api(path,opt={}){
  const a=await getToken();if(!a)throw new Error('Sin sesión de Spotify');
  const r=await fetch('https://api.spotify.com/v1'+path,{...opt,headers:{Authorization:'Bearer '+a,'Content-Type':'application/json'}});
  if(r.status===204||r.status===202)return null;
  const j=await r.json().catch(()=>null);
  if(!r.ok)throw new Error((j&&j.error&&j.error.message)||('HTTP '+r.status));
  return j;
}
async function login(){
  const id=$('spid').value.trim();if(!id){msg('Pega primero tu Client ID',true);return}
  ls.set(K.id,id);const v=rnd(64);ls.set(K.ver,v);
  const ch=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
  location.href='https://accounts.spotify.com/authorize?'+new URLSearchParams({client_id:id,response_type:'code',redirect_uri:redirect(),code_challenge_method:'S256',code_challenge:ch,scope:SC});
}
function logout(){
  ls.del(K.tok);tk=null;if(player){player.disconnect();player=null}dev=null;
  if(mode==='spotify'){mode='local';useAudio=false;setUI(false)}
  LIB=LIB.filter(a=>!a.sp);renderLib();$('spbtn').setAttribute('aria-pressed',false);msg('Sesión cerrada',true);if(!LIB.some(a=>!a.sp))restoreFolder(true);
}
function initPlayer(){
  if(player)return;
  window.onSpotifyWebPlaybackSDKReady=()=>{
    player=new Spotify.Player({name:'Disco',getOAuthToken:cb=>getToken().then(cb),volume:.8});
    player.addListener('ready',e=>{dev=e.device_id;msg('Conectado · listo para reproducir',true);loadLib()});
    player.addListener('not_ready',()=>{dev=null});
    ['initialization_error','authentication_error','account_error','playback_error'].forEach(ev=>player.addListener(ev,e=>msg('Spotify: '+e.message)));
    player.addListener('player_state_changed',onState);
    player.connect();
  };
  const s=document.createElement('script');s.src='https://sdk.scdn.co/spotify-player.js';document.head.appendChild(s);
}
const pos=()=>st.paused?st.pos:Math.min(st.dur,st.pos+(performance.now()-st.stamp)/1000);
function onState(s){
  if(!s||(mode!=='spotify'&&s.paused))return;
  const tr=s.track_window.current_track;
  st={pos:s.position/1000,stamp:performance.now(),dur:s.duration/1000,paused:s.paused};
  if(mode!=='spotify'){mode='spotify';useAudio=true;aud.pause()}
  setUI(!s.paused);t=st.pos;
  if(tr&&tr.uri!==trackUri){trackUri=tr.uri;onTrack(tr)}
}
async function onTrack(tr){
  const my=++seq,title=tr.name,artist=tr.artists.map(a=>a.name).join(', '),img=(tr.album.images||[])[0];
  $('ttl').textContent=title;who=artist;status('');
  if(img){S.cover=`url("${img.url}")`;coverFromTag=true}else if(coverFromTag){S.cover=null;coverFromTag=false}
  draw();
  const i=Q.findIndex(x=>x.uri===tr.uri);if(i>=0){qi=i;renderQ()}
  real=false;L=[];build();render(true);
  try{navigator.mediaSession.metadata=new MediaMetadata({title,artist,artwork:img?[{src:img.url}]:[]})}catch(e){}
  const o=await online(tr.artists[0].name+' '+title);
  if(my!==seq||mode!=='spotify')return;
  if(o&&o.length)setLyrics(o,'Letra: LRCLIB (internet)');else status(o===null?'No pude buscar la letra':'No encontré letra');
}
async function start(body){
  if(!player||!dev){msg('El reproductor aún no está listo, espera un momento');return}
  player.activateElement&&player.activateElement();
  token++;aud.pause();
  try{await api('/me/player/play?device_id='+dev,{method:'PUT',body:JSON.stringify(body)});mode='spotify';useAudio=true}
  catch(e){msg('No pude reproducir: '+e.message)}
}
async function loadLib(){
  const out=[];let err=[];
  try{let u='/me/albums?limit=50';for(let i=0;i<4&&u;i++){const j=await api(u);
    j.items.forEach(x=>{const a=x.album;out.push({name:a.name,artist:a.artists.map(z=>z.name).join(', '),sub:'Spotify · '+a.artists[0].name,cover:a.images[0]?`url("${a.images[0].url}")`:null,tracks:[],n:a.total_tracks,sp:{type:'album',id:a.id,uri:a.uri}})});
    u=j.next?j.next.replace('https://api.spotify.com/v1',''):null}}catch(e){err.push('álbumes')}
  try{let u='/me/playlists?limit=50';for(let i=0;i<4&&u;i++){const j=await api(u);
    j.items.filter(Boolean).forEach(p=>out.push({name:p.name,artist:'',sub:'Spotify · Playlist',cover:p.images&&p.images[0]?`url("${p.images[0].url}")`:null,tracks:[],n:(p.items&&p.items.total)||(p.tracks&&p.tracks.total)||0,sp:{type:'playlist',id:p.id,uri:p.uri}}));
    u=j.next?j.next.replace('https://api.spotify.com/v1',''):null}}catch(e){err.push('playlists')}
  LIB=LIB.filter(a=>!a.sp).concat(out);renderLib();
  $('lstat').textContent=out.length+' de Spotify'+(err.length?' · no pude leer: '+err.join(', '):'');
}
async function playEntry(a){
  try{
    let items;
    if(a.sp.type==='album'){const j=await api('/albums/'+a.sp.id);items=j.tracks.items.map(x=>({uri:x.uri,title:x.name}))}
    else{const j=await api('/playlists/'+a.sp.id+'/items?limit=100');items=j.items.map(x=>{const y=x.item||x.track;return y&&y.uri?{uri:y.uri,title:y.name}:null}).filter(Boolean)}
    Q=items;ctx=a.sp.uri;qi=0;renderQ();start({context_uri:a.sp.uri});
  }catch(e){msg('No pude abrir "'+a.name+'": '+e.message)}
}
async function tracksOf(a){
  const art=z=>(z||[]).map(y=>y.name).join(', ');
  if(a.sp.type==='album'){const j=await api('/albums/'+a.sp.id);return j.tracks.items.map(x=>({uri:x.uri,title:x.name,artist:art(x.artists)}))}
  const j=await api('/playlists/'+a.sp.id+'/items?limit=100');
  return j.items.map(x=>{const y=x.item||x.track;return y&&y.uri?{uri:y.uri,title:y.name,artist:art(y.artists)}:null}).filter(Boolean);
}
function playItems(items,i){Q=items.map(x=>({uri:x.uri,title:x.title}));ctx=null;qi=i||0;renderQ();start({uris:Q.map(x=>x.uri).slice(0,100),offset:{position:qi}})}
async function queue(items){let n=0;for(const x of items){try{await api('/me/player/queue?uri='+encodeURIComponent(x.uri)+(dev?'&device_id='+dev:''),{method:'POST'});n++}catch(e){msg('No pude añadir: '+e.message);break}}return n}
const flag=(p,v)=>dev&&api(p+v+'&device_id='+dev,{method:'PUT'}).catch(()=>{});
function open(o){$('spsheet').classList.toggle('open',o);if(o){setSheet(false);setQ(false);setLib(false);$('spsheet').classList.add('open')}}
$('spbtn').onclick=()=>open(!$('spsheet').classList.contains('open'));
$('spclose').onclick=()=>open(false);
$('spgo').onclick=login;$('spout').onclick=logout;
addEventListener('keydown',e=>{if(e.key==='Escape')open(false)});
(async()=>{
  $('spid').value=ls.get(K.id)||'';$('spred').textContent=redirect();
  const q=new URLSearchParams(location.search);
  if(q.get('code')){
    try{save(await tokenReq({grant_type:'authorization_code',code:q.get('code'),redirect_uri:redirect(),code_verifier:ls.get(K.ver)||''}))}catch(e){msg('Error al iniciar sesión: '+e.message,true);open(true)}
    history.replaceState({},'',redirect());
  }else if(q.get('error')){msg('Spotify no dio acceso: '+q.get('error'),true);open(true);history.replaceState({},'',redirect())}
  if(ls.get(K.tok)){$('spbtn').setAttribute('aria-pressed',true);msg('Conectando…',true);initPlayer()}
})();
return{
  pos,seek:s=>player&&player.seek(s*1000),toggle:p=>player&&(p?player.resume():player.pause()),
  next:()=>player&&player.nextTrack(),prev:()=>{if(pos()>3)seek(0);else player&&player.previousTrack()},
  stop:()=>{player&&player.pause()},get dur(){return st.dur},
  playIndex:i=>start(ctx?{context_uri:ctx,offset:{uri:Q[i].uri}}:{uris:Q.map(x=>x.uri).slice(0,100),offset:{position:i}}),playEntry,tracksOf,playItems,queue,
  shuffle:b=>flag('/me/player/shuffle?state=',b),repeat:b=>flag('/me/player/repeat?state=',b?'context':'off')
};
})();
