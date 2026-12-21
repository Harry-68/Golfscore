'use strict';
/* HS Score: private Supabase snapshot, optimistic revision check and local-first storage. */
window.ScoreCloud=(()=>{
 const cfgKey='hs-score-cloud-config-v1',sessionKey='hs-score-cloud-session-v1',metaKey='hs-score-cloud-meta-v1';
 const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
 const put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
 const remove=k=>{try{localStorage.removeItem(k)}catch{}};
 const validConfig=c=>c&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(c.url)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.key);
 let cfg=read(cfgKey)||window.HS_SCORE_CLOUD_CONFIG;
 if(!validConfig(cfg))cfg=window.HS_SCORE_CLOUD_CONFIG;
 let session=read(sessionKey),meta=read(metaKey),pending=null,busy=false,again=false,paused=false,timer=null;
 if(!session||session.url!==cfg.url||!session.access_token||!session.refresh_token||!session.uid)session=null;
 let status=session?'Cloud-Verbindung wird geprüft …':'Nur lokal gespeichert',tone=session?'sync':'local';
 const raw=()=>JSON.stringify(state);
 const scoped=()=>session&&meta?.uid===session.uid&&meta?.url===cfg.url&&Number.isSafeInteger(meta.rev)&&typeof meta.hash==='string'?meta:null;
 const canonical=value=>value===null||typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
 async function hash(value){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value)));return Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join('')}
 const fmt=v=>v?new Date(v).toLocaleString('de-CH'):'noch nie';
 const hasData=v=>v.courses.length+v.rounds.length>0;
 function validData(v){
  try{return v&&Array.isArray(v.courses)&&Array.isArray(v.rounds)&&v.courses.every(c=>c&&typeof c.id==='string'&&typeof c.name==='string'&&typeof c.tee==='string'&&Array.isArray(c.holes)&&!validateCourse(c))&&v.rounds.every(validImportedRound)&&(!v.activeId||v.rounds.some(x=>x.id===v.activeId))}
  catch{return false}
 }
 function paint(){
  document.querySelectorAll('[data-cloud-status]').forEach(el=>{el.textContent=status;el.dataset.tone=tone});
  document.querySelectorAll('.cloud-status-bar').forEach(el=>el.dataset.tone=tone);
  let last=document.querySelector('#cloud-last');if(last)last.textContent='Zuletzt synchronisiert: '+fmt(scoped()?.checked);
 }
 function setStatus(msg,typ='local'){status=msg;tone=typ;paint()}
 function refreshPanel(){if(screen==='backup')render();else paint()}
 function panel(){
  const signed=!!session;
  const conflict=pending?'<div class="cloud-conflict"><h3>Datenstand auswählen</h3><p>'+ (pending.row?'Cloud-Version vom '+esc(fmt(pending.row.updated_at))+'. Wähle bewusst, welchen Datenstand du behalten möchtest.':'In der Cloud sind noch keine Score-Daten gespeichert. Wähle dein Hauptgerät für die erste Synchronisation.')+'</p><div class="actions">'+(pending.row?'<button class="btn secondary" data-cloud-action="use-remote">Cloud-Stand laden</button>':'')+'<button class="btn" data-cloud-action="use-local">Dieses Gerät übernehmen</button></div><div class="actions">'+(pending.row?'<button class="btn secondary smallbtn" data-cloud-action="remote-backup">Cloud-Backup</button>':'')+'<button class="btn secondary smallbtn" data-action="export-backup">Lokales Backup</button></div><p class="small">Es wird nichts ohne deine Auswahl überschrieben.</p></div>':'';
  return '<div class="card cloud-card"><h2>Cloud-Synchronisation</h2><div class="cloud-state" data-cloud-status data-tone="'+esc(tone)+'" role="status">'+esc(status)+'</div><p class="small" id="cloud-last">Zuletzt synchronisiert: '+esc(fmt(scoped()?.checked))+'</p>'+
   (signed?'<p class="cloud-account">Angemeldet: <strong>'+esc(session.email)+'</strong></p><div class="actions"><button class="btn" data-cloud-action="sync">Jetzt synchronisieren</button><button class="btn secondary" data-cloud-action="signout">Abmelden</button></div><p class="small">Im selben Konto werden Platzdaten und Runden automatisch abgeglichen, sobald die App wieder online ist.</p>':
   '<p class="muted">Melde dich mit deinem persönlichen Supabase-Benutzer an. Du kannst dasselbe Konto wie bei deiner Golftrip-App verwenden.</p><details class="cloud-config"><summary>Supabase-Verbindung</summary><p class="small">Das bisherige Golftrip-Projekt ist voreingestellt. Gib ausschliesslich einen öffentlichen Publishable Key ein.</p><label for="cloud-url">Project URL</label><input type="url" id="cloud-url" autocapitalize="none" spellcheck="false" value="'+esc(cfg.url)+'"><label for="cloud-key">Publishable Key</label><input id="cloud-key" autocapitalize="none" spellcheck="false" value="'+esc(cfg.key)+'"><button class="btn secondary" data-cloud-action="config">Verbindung speichern</button></details><form id="cloud-login-form"><label for="cloud-email">E-Mail-Adresse</label><input type="email" id="cloud-email" autocomplete="username" autocapitalize="none" required><label for="cloud-password">Passwort</label><input type="password" id="cloud-password" autocomplete="current-password" required><button class="btn" type="submit">Anmelden</button></form><p class="small">Ohne Anmeldung bleiben Runden und Plätze in diesem Browser gespeichert. Das Passwort wird nicht gespeichert.</p>')+
   conflict+'</div>';
 }
 function apiError(code){const e=new Error('Supabase request failed');e.status=code;return e}
 async function request(path,{method='GET',body,auth=false,prefer}={}){
  const headers={apikey:cfg.key,Accept:'application/json'};
  if(auth){if(!session?.access_token)throw apiError(401);headers.Authorization='Bearer '+session.access_token}
  if(body!==undefined)headers['Content-Type']='application/json';
  if(prefer)headers.Prefer=prefer;
  const response=await fetch(cfg.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  if(!response.ok)throw apiError(response.status);
  if(response.status===204)return null;
  return await response.json();
 }
 function normalizeSession(data,fallback){
  if(!data?.access_token||!data.refresh_token||!(data.user?.id||fallback?.uid))throw apiError(401);
  const uid=data.user?.id||fallback.uid;
  if(!/^[a-f0-9-]{36}$/i.test(uid))throw apiError(401);
  return {url:cfg.url,uid,email:data.user?.email||fallback?.email||'',access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Number(data.expires_at)||Math.floor(Date.now()/1000)+Number(data.expires_in||3600)};
 }
 async function signIn(email,password){
  if(busy)return;busy=true;setStatus('Anmeldung läuft …','sync');
  try{
   const data=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
   session=normalizeSession(data,{email});if(!put(sessionKey,session)){session=null;throw new Error('session storage')}
   pending=null;paused=false;setStatus('Angemeldet · Abgleich läuft …','sync');refreshPanel();
  }catch(e){setStatus(e.status===400||e.status===401?'Anmeldung fehlgeschlagen. E-Mail und Passwort prüfen.':'Verbindung oder Anmeldung fehlgeschlagen. Bitte erneut versuchen.','warn')}
  finally{busy=false;if(session)schedule(0)}
 }
 async function refreshToken(force=false){
  if(!session)throw apiError(401);
  if(!force&&session.expires_at>Math.floor(Date.now()/1000)+60)return;
  try{
   const data=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});
   session=normalizeSession(data,session);if(!put(sessionKey,session))throw new Error('session storage')
  }catch(e){if(e.status===400||e.status===401){session=null;remove(sessionKey);pending=null;setStatus('Sitzung abgelaufen. Bitte erneut anmelden.','warn');refreshPanel()}throw e}
 }
 const path='/rest/v1/hs_score_state';
 const ownerQuery=()=>'?owner_id=eq.'+encodeURIComponent(session.uid);
 async function getRow(){
  await refreshToken();
  const get=()=>request(path+ownerQuery()+'&select=revision,data,updated_at',{auth:true});
  let rows;try{rows=await get()}catch(e){if(e.status!==401)throw e;await refreshToken(true);rows=await get()}
  if(!Array.isArray(rows)||rows.length>1)throw new Error('row');
  if(!rows.length)return null;
  const row=rows[0];row.revision=Number(row.revision);if(!Number.isSafeInteger(row.revision)||row.revision<1||!validData(row.data))throw new Error('invalid cloud data');
  return row;
 }
 async function write(data,expected){
  if(!validData(data))throw new Error('invalid local data');
  await refreshToken();
  const values={data,revision:expected===null?1:expected+1};
  let rows;
  try{
   rows=expected===null?await request(path+'?select=revision,data,updated_at',{method:'POST',body:{owner_id:session.uid,...values},auth:true,prefer:'return=representation'}):await request(path+ownerQuery()+'&revision=eq.'+expected+'&select=revision,data,updated_at',{method:'PATCH',body:values,auth:true,prefer:'return=representation'});
  }catch(e){if(e.status===409)return null;throw e}
  if(!Array.isArray(rows)||rows.length!==1)return null;
  rows[0].revision=Number(rows[0].revision);
  return rows[0];
 }
 function mark(row,h){
  meta={uid:session.uid,url:cfg.url,rev:Number(row.revision),hash:h,checked:new Date().toISOString()};
  pending=null;
  if(!put(metaKey,meta))setStatus('Cloud gespeichert, lokaler Synchronisationsnachweis fehlt. Bitte Backup erstellen.','warn');
  else setStatus('Cloud synchronisiert','ok');
 }
 function conflict(row){pending={row};setStatus(row?'Unterschiedliche Datenstände · Auswahl nötig':'Erste Verbindung · Hauptgerät auswählen','warn');refreshPanel()}
 function editing(){return screen==='courseEditor'||screen==='setup'||!!document.querySelector('#score-dialog[open]')}
 async function apply(row,expectedRaw,force=false){
  if(!validData(row?.data))throw new Error('invalid cloud data');
  const h=await hash(row.data);
  if(paused||raw()!==expectedRaw||(!force&&editing())){setStatus('Cloud-Änderung bereit · Eingabe zuerst abschliessen','warn');return false}
  const next=JSON.parse(JSON.stringify(row.data));
  try{localStorage.setItem(key,JSON.stringify(next))}catch{setStatus('Gerätespeicher voll. Bisherige Daten bleiben erhalten.','warn');return false}
  state=next;storageError=false;
  if(['play','result'].includes(screen)){const r=round();if(!r){screen='home';currentId=null}else{holeIndex=Math.min(holeIndex,r.course.holes.length-1);if(r.finished)screen='result'}}
  mark(row,h);render();return true;
 }
 function schedule(delay=650){if(!session||paused||pending)return;clearTimeout(timer);timer=setTimeout(()=>sync(),delay)}
 function onLocalSave(){if(!session||paused)return;if(busy)again=true;setStatus(navigator.onLine===false?'Offline · lokal gespeichert':pending?'Datenstände auswählen · lokal gespeichert':'Lokal gespeichert · Abgleich ausstehend','warn');schedule()}
 async function sync(manual=false){
  if(!session||paused)return;
  if(busy){again=true;return}
  if(navigator.onLine===false){setStatus('Offline · lokal gespeichert','warn');return}
  if(!manual&&pending)return;
  if(document.visibilityState==='hidden'&&!manual)return;
  busy=true;again=false;
  try{
   const expectedRaw=raw(),local=JSON.parse(expectedRaw),h=await hash(local),last=scoped();
   if(!validData(local))throw new Error('invalid local data');
   setStatus('Cloud-Abgleich läuft …','sync');
   const remote=await getRow();
   if(!remote){conflict(null);return}
   const rh=await hash(remote.data);
   if(rh===h){mark(remote,h);refreshPanel();return}
   if(last&&remote.revision===last.rev&&rh===last.hash){
    if(paused||raw()!==expectedRaw){again=true;return}
    const updated=await write(local,remote.revision);
    if(!updated){conflict(await getRow());return}
    mark(updated,h);if(raw()!==expectedRaw)again=true;refreshPanel();return;
   }
   if((last&&h===last.hash)||(!last&&!hasData(local))){if(await apply(remote,expectedRaw))refreshPanel();return}
   conflict(remote);
  }catch(e){if(session)setStatus(e.status===404||e.status===403?'Cloud-Tabelle fehlt oder Zugriff verweigert. SQL-Einrichtung prüfen.':'Cloud-Abgleich fehlgeschlagen · Daten bleiben lokal gespeichert.','warn')}
  finally{busy=false;if(again&&!pending){again=false;setStatus('Lokal gespeichert · Abgleich ausstehend','warn');schedule()}}
 }
 async function resolve(which){
  if(busy||!pending||!session)return;
  const choice=pending.row;
  if(which==='remote'&&!choice)return;
  if(!confirm(which==='remote'?'Den Cloud-Datenstand übernehmen? Der lokale Datenstand wird ersetzt.':'Diesen lokalen Datenstand in der Cloud speichern? Ein abweichender Cloud-Stand wird ersetzt.'))return;
  busy=true;again=false;
  try{
   const expectedRaw=raw(),latest=await getRow();
   if((latest?.revision??null)!==(choice?.revision??null)){conflict(latest);return}
   if(which==='remote'){await apply(latest,expectedRaw,true);refreshPanel();return}
   if(paused||raw()!==expectedRaw){setStatus('Lokale Daten geändert. Bitte nochmals auswählen.','warn');return}
   const local=JSON.parse(expectedRaw),h=await hash(local),updated=await write(local,latest?.revision??null);
   if(!updated){conflict(await getRow());return}
   mark(updated,h);if(raw()!==expectedRaw)again=true;refreshPanel();
  }catch(e){setStatus('Auswahl konnte nicht gespeichert werden. Lokale Daten bleiben erhalten.','warn')}
  finally{busy=false;if(again&&!pending)schedule()}
 }
 async function signOut(){
  if(busy||!session)return;
  if(!confirm('Abmelden? Die Daten bleiben auf diesem Gerät gespeichert.'))return;
  clearTimeout(timer);
  // Local logout only: the other trusted devices keep their own session.
  session=null;pending=null;remove(sessionKey);setStatus('Nur lokal gespeichert','local');refreshPanel();
 }
 function configure(){
  if(session||busy)return;
  const c={url:document.querySelector('#cloud-url').value.trim().replace(/\/+$/,''),key:document.querySelector('#cloud-key').value.trim()};
  if(!validConfig(c)){setStatus('Bitte eine Supabase Project URL und einen öffentlichen sb_publishable- Key eingeben.','warn');return}
  cfg=c;put(cfgKey,cfg);setStatus('Verbindung gespeichert · bitte anmelden','local');
 }
 function init(){
  document.addEventListener('submit',e=>{if(e.target.id!=='cloud-login-form')return;e.preventDefault();const email=document.querySelector('#cloud-email').value.trim(),p=document.querySelector('#cloud-password');const password=p.value;p.value='';signIn(email,password)});
  document.addEventListener('click',e=>{const a=e.target.closest('[data-cloud-action]')?.dataset.cloudAction;if(!a)return;
   if(a==='sync')sync(true);if(a==='config')configure();if(a==='signout')signOut();
   if(a==='use-local')resolve('local');if(a==='use-remote')resolve('remote');
   if(a==='remote-backup'&&pending?.row)download('HS_Score_Cloud_Backup_'+today()+'.json',JSON.stringify({...pending.row.data,version:1},null,2),'application/json')
  });
  window.addEventListener('online',()=>schedule(100));window.addEventListener('focus',()=>schedule(100));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')schedule(100)});
  window.addEventListener('storage',e=>{if(e.key===key){paused=true;clearTimeout(timer);setStatus('Anderes Fenster aktiv · bitte Seite neu laden','warn')}});
  setInterval(()=>{if(document.visibilityState==='visible')schedule(0)},30000);
  if(navigator.serviceWorker&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
  render();if(session)schedule(100);
 }
 return {panel,paint,onLocalSave,init};
})();
window.ScoreCloud.init();
