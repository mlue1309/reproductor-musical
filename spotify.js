/* Spotify: login directo (PKCE, sin secreto) + Web Playback SDK. Requiere Premium. */
const SP=(()=>{
const CLIENT_ID='fd257b59836f4c42a29995e2c78408ba';
const SC='streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state user-library-read playlist-read-private';
const K={tok:'sp.token',ver:'sp.verifier'};
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
const redirect=()=>{
  let u=location.origin+location.pathname;
  if(u.endsWith('index.html'))u=u.slice(0,-10);
  return u.endsWith('/')?u:u+'/';
};
let player=null,dev=null,tk=null,ctx=null,trackUri=null,seq=0,st={pos:0,stamp:0,dur:0,paused:true};
const AB='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const rnd=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>AB[x%62]).join('');
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function msg(m,quiet){if($('spmsg'))$('spmsg').textContent=m;if(!quiet)status(m)}
function save(j,old){tk={access:j.access_token,refresh:j.refresh_token||(old&&old.refresh),exp:Date.now()+j.expires_in*1000};ls.set(K.tok,JSON.stringify(tk))}
async function tokenReq(p){const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:CLIENT_ID,...p})});const j=await r.json();if(!r.ok)throw new Error(j.error_description||j.error);return j}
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
  const v=rnd(64);ls.set(K.ver,v);
  const ch=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
  location.href='https://accounts.spotify.com/authorize?'+new URLSearchParams({client_id:CLIENT_ID,response_type:'code',redirect_uri:redirect(),code_challenge_method:'S256',code_challenge:ch,scope:SC});
}
function logout(){
  ls.del(K.tok);tk=null;if(player){player.disconnect();player=null}dev=null;
  if(mode==='spotify'){mode='local';useAudio=false;setUI(false)}
  LIB=LIB.filter(a=>!a.sp);renderLib();$('spbtn').setAttribute('aria-pressed',false);msg('Sesión cerrada',true);open(false);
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
function playLikedAt(i){
  const ini=Math.max(0,i-100);
  const chunk=Q.slice(ini,ini+500).map(x=>x.uri);
  start({uris:chunk,offset:{position:i-ini}});
}
async function loadLib(){
  const out=[];let err=[];
  try{
    const lk=await api('/me/tracks?limit=1');
    if(lk&&lk.total>0){
      const img=lk.items[0]&&lk.items[0].track&&lk.items[0].track.album.images[0];
      out.push({name:'Tus me gusta',artist:'',sub:'Spotify · '+lk.total+' canciones',cover:img?`url("${img.url}")`:null,tracks:[],sp:{type:'liked',id:'liked',uri:'liked'}});
    }
  }catch(e){err.push('me gusta')}
  try{let u='/me/albums?limit=50';for(let i=0;i<4&&u;i++){const j=await api(u);
    j.items.forEach(x=>{const a=x.album;out.push({name:a.name,artist:a.artists.map(z=>z.name).join(', '),sub:'Spotify · '+a.artists[0].name,cover:a.images[0]?`url("${a.images[0].url}")`:null,tracks:[],sp:{type:'album',id:a.id,uri:a.uri}})});
    u=j.next?j.next.replace('https://api.spotify.com/v1',''):null}}catch(e){err.push('álbumes')}
  try{let u='/me/playlists?limit=50';for(let i=0;i<4&&u;i++){const j=await api(u);
    j.items.filter(Boolean).forEach(p=>out.push({name:p.name,artist:'',sub:'Spotify · Playlist',cover:p.images&&p.images[0]?`url("${p.images[0].url}")`:null,tracks:[],sp:{type:'playlist',id:p.id,uri:p.uri}}));
    u=j.next?j.next.replace('https://api.spotify.com/v1',''):null}}catch(e){err.push('playlists')}
  LIB=LIB.filter(a=>!a.sp).concat(out);renderLib();
  $('lstat').textContent=out.length+' de Spotify'+(err.length?' · no pude leer: '+err.join(', '):'');
}
async function playEntry(a){
  try{
    let items=[];
    if(a.sp.type==='liked'){
      status('Cargando Tus me gusta…');
      let u='/me/tracks?limit=50';
      while(u){
        const j=await api(u);
        j.items.forEach(x=>{if(x.track&&x.track.uri)items.push({uri:x.track.uri,title:x.track.name})});
        u=j.next?j.next.replace('https://api.spotify.com/v1',''):null;
      }
      Q=items;ctx='liked';qi=0;renderQ();
      playLikedAt(0);
      return;
    }
    if(a.sp.type==='album'){const j=await api('/albums/'+a.sp.id);items=j.tracks.items.map(x=>({uri:x.uri,title:x.name}))}
    else{const j=await api('/playlists/'+a.sp.id+'/items?limit=100');items=j.items.map(x=>{const y=x.item||x.track;return y&&y.uri?{uri:y.uri,title:y.name}:null}).filter(Boolean)}
    Q=items;ctx=a.sp.uri;qi=0;renderQ();start({context_uri:a.sp.uri});
  }catch(e){msg('No pude abrir "'+a.name+'": '+e.message)}
}
const flag=(p,v)=>dev&&api(p+v+'&device_id='+dev,{method:'PUT'}).catch(()=>{});
function open(o){if(!$('spsheet'))return;$('spsheet').classList.toggle('open',o);if(o){setSheet(false);setQ(false);setLib(false);$('spsheet').classList.add('open')}}
$('spbtn').onclick=()=>{if(!ls.get(K.tok))login();else open(!$('spsheet').classList.contains('open'))};
if($('spclose'))$('spclose').onclick=()=>open(false);
if($('spgo'))$('spgo').onclick=login;
if($('spout'))$('spout').onclick=logout;
addEventListener('keydown',e=>{if(e.key==='Escape')open(false)});
(async()=>{
  if($('spred'))$('spred').textContent=redirect();
  const q=new URLSearchParams(location.search);
  if(q.get('code')){
    try{save(await tokenReq({grant_type:'authorization_code',code:q.get('code'),redirect_uri:redirect(),code_verifier:ls.get(K.ver)||''}))}catch(e){msg('Error al iniciar sesión: '+e.message,true);open(true)}
    history.replaceState({},'',redirect());
  }else if(q.get('error')){msg('Spotify no dio acceso: '+q.get('error'),true);open(true);history.replaceState({},'',redirect())}
  if(ls.get(K.tok)){$('spbtn').setAttribute('aria-pressed',true);msg('Conectando…',true);initPlayer()}
})();
return{
  pos,seek:s=>player&&player.seek(s*1000),toggle:p=>player&&(p?player.resume():player.pause()),
  next:()=>player&&player.nextTrack(),prev:()=>{if(pos()>3)player&&player.seek(0);else player&&player.previousTrack()},
  stop:()=>{player&&player.pause()},get dur(){return st.dur},
  playIndex:i=>ctx==='liked'?playLikedAt(i):start({context_uri:ctx,offset:{uri:Q[i].uri}}),
  playEntry,
  shuffle:b=>flag('/me/player/shuffle?state=',b),repeat:b=>flag('/me/player/repeat?state=',b?'context':'off')
};
})();
