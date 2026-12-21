'use strict';
const APP_VERSION='1.5';
let latestAppVersion='';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='harrys-golf-scorecard-v1';
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const clone=v=>JSON.parse(JSON.stringify(v));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtDate=v=>{const d=new Date(v+'T12:00:00');return isNaN(d)?v: new Intl.DateTimeFormat('de-CH',{day:'2-digit',month:'2-digit',year:'numeric'}).format(d)};
const dateSort=(a,b)=>(b.date||'').localeCompare(a.date||'')||(b.updated||0)-(a.updated||0);
const blankHoles=n=>Array.from({length:n},(_,i)=>({number:i+1,par:'',si:''}));
const newPlayer=i=>({name:i===0?'Harry':'',hcp:'',ph:''});
function emptyState(){return {courses:[],rounds:[],activeId:null}}
let state=emptyState(),storageError=false;
try{const raw=localStorage.getItem(key);if(raw){const v=JSON.parse(raw);if(Array.isArray(v.courses)&&Array.isArray(v.rounds))state=v}}catch(e){storageError=true}
let screen='home',draftCourse=null,setup=null,currentId=null,holeIndex=0,courseMode='manual',ocrText='',ocrPhoto='',ocrStatus='',ocrBusy=false,ocrToken=0,ocrCropOpen=false,ocrCropTop=0,ocrCropBottom=100,ocrMethod='auto',ocrGuideTarget='both',ocrGuideOpen=false,ocrGuidePoints=[],ocrGuideZoom=1,archiveSearch='',toastTimer;
const icons={
home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1z"/>',
flag:'<path d="M6 21V4m0 1c4-4 8 4 14 0v10c-6 4-10-4-14 0"/><path d="M2 21h8"/>',
list:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 8h6M9 12h6M9 16h6M9 2h6"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
camera:'<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
check:'<path d="m5 12 4 4 10-10"/>',
edit:'<path d="m4 16-1 5 5-1L20 8l-4-4zM14 6l4 4"/>',
trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/>',
trophy:'<path d="M8 3h8v7a4 4 0 0 1-8 0zM8 5H4v2a5 5 0 0 0 5 5m7-7h4v2a5 5 0 0 1-5 5M12 14v5M7 21h10"/>',
calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2"/>',
settings:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
printer:'<path d="M7 8V3h10v5M6 17H3V9h18v8h-3M7 14h10v7H7z"/>',
close:'<path d="m6 6 12 12M18 6 6 18"/>'
};
const icon=n=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[n]||icons.flag)+'</svg>';
const btn=(action,label,cls='',extra='')=>'<button type="button" class="btn '+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>';
const initials=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'?';
function toast(message){const t=$('#toast');if(!t)return;t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600)}
function save(){try{localStorage.setItem(key,JSON.stringify(state));storageError=false;window.ScoreCloud?.onLocalSave();return true}catch(e){storageError=true;toast('Speichern fehlgeschlagen. Bitte Daten exportieren.');return false}}
const active=()=>state.rounds.find(r=>r.id===state.activeId&&!r.finished);
const round=()=>state.rounds.find(r=>r.id===currentId);
const course=id=>state.courses.find(c=>c.id===id);
const doneHole=(r,i)=>r.players.every((_,p)=>r.scores[p][i]!==null);
const anyHole=(r,i)=>r.players.some((_,p)=>r.scores[p][i]!==null);
const numDone=r=>r.course.holes.filter((_,i)=>doneHole(r,i)).length;
const totalPar=c=>c.holes.reduce((s,h)=>s+(Number(h.par)||0),0);
function allowance(ph,holes,i){
 const n=holes.length,rank=[...holes].sort((a,b)=>a.si-b.si).findIndex(h=>h.number===holes[i].number)+1;
 const abs=Math.abs(ph),base=Math.floor(abs/n),rest=abs%n;
 return ph>=0?base+(rank<=rest?1:0):-(base+(rank>n-rest?1:0));
}
function points(r,p,i){const s=r.scores[p][i],hole=r.course.holes[i],a=allowance(r.players[p].ph,r.course.holes,i);if(s===null)return {gross:null,net:null,a};if(s==='X')return {gross:0,net:0,a};return {gross:Math.max(0,2+hole.par-s),net:Math.max(0,2+hole.par+a-s),a}}
function totals(r,p,indices=r.course.holes.map((_,i)=>i)){return indices.reduce((t,i)=>{const s=r.scores[p][i],q=points(r,p,i);if(s!==null){t.played++;t.gross+=q.gross;t.net+=q.net;if(s==='X')t.pickups++;else t.strokes+=s}return t},{gross:0,net:0,strokes:0,pickups:0,played:0})}
function strokeText(t){return t.played===0?'–':t.pickups?t.strokes+' + '+t.pickups+'× X':String(t.strokes)}
function screenTo(s){if(screen==='courseEditor'&&s!=='courseEditor'){ocrToken++;ocrBusy=false}screen=s;render();window.scrollTo({top:0,behavior:'instant'})}
function brand(){return '<button class="brand" data-action="home" aria-label="Startseite"><span class="brand-mark score-brand"><img src="icon192.png" alt="HS Score"></span><span>Harry’s Golf<small>Scorecard</small></span></button>'}
const navs=[['home','home','Start'],['courses','flag','Golfplätze'],['archive','list','Runden']];
function nav(){const current=screen==='courseEditor'?'courses':screen==='result'||screen==='backup'?'archive':'home';return navs.map(([n,i,l])=>'<button data-action="'+n+'" class="'+((screen===n||current===n&&['courseEditor','result','backup','setup','play'].includes(screen))?'active':'')+'">'+icon(i)+'<span>'+l+'</span></button>').join('')}
function frame(content){return '<div class="shell"><aside class="sidebar">'+brand()+versionMarkup()+'<nav class="nav">'+nav()+'</nav><div class="sidebar-foot"><button data-action="backup">'+icon('download')+' Cloud &amp; Sicherung</button><button class="cloud-mini-desktop" data-action="backup"><span data-cloud-status>Nur lokal gespeichert</span></button><p class="small">Persönliche Scorecard</p></div></aside><header class="mobile-header">'+brand()+versionMarkup()+btn('backup',icon('download'),'secondary','aria-label="Cloud und Datensicherung"')+'</header><main class="main">'+(storageError?'<div class="notice error">Der Browser-Speicher ist nicht verfügbar. Sichere deine Daten über den Export.</div>':'')+'<button class="cloud-status-bar" data-action="backup" title="Cloud und Datensicherung"><span class="cloud-dot"></span><span data-cloud-status>Nur lokal gespeichert</span><span class="cloud-status-link">Cloud</span></button>'+versionNotice()+content+'</main><nav class="bottom-nav">'+nav()+'</nav></div>'}
function page(title,sub='',action=''){return '<div class="pagehead"><div><h1>'+esc(title)+'</h1>'+(sub?'<p class="muted">'+esc(sub)+'</p>':'')+'</div>'+action+'</div>'}
function empty(title,desc,action,i='flag'){return '<div class="card empty"><span class="metric-icon">'+icon(i)+'</span><h3>'+title+'</h3><p>'+desc+'</p>'+action+'</div>'}
function metric(i,n,label){return '<div class="card metric"><span class="metric-icon">'+icon(i)+'</span><div><strong>'+esc(n)+'</strong><p>'+label+'</p></div></div>'}
function courseRow(c){return '<div class="list-row"><div class="metric-icon">'+icon('flag')+'</div><div class="details"><h3>'+esc(c.name)+'</h3><p>'+c.holes.length+' Löcher · Par '+totalPar(c)+(c.tee?' · '+esc(c.tee):'')+'</p></div><div class="actions">'+btn('new-round-course','Spielen','ghost smallbtn','data-id="'+esc(c.id)+'"')+btn('edit-course',icon('edit'),'secondary smallbtn','data-id="'+esc(c.id)+'" aria-label="Platz bearbeiten"')+'</div></div>'}
function roundRow(r){const ts=r.players.map((p,i)=>totals(r,i));const best=Math.max(...ts.map(t=>t.net));return '<div class="list-row"><div class="metric-icon">'+icon(r.finished?'trophy':'list')+'</div><div class="details"><h3>'+esc(r.course.name)+'</h3><p class="round-date">'+fmtDate(r.date)+' · '+r.players.length+' '+(r.players.length===1?'Spieler':'Spieler')+' · '+numDone(r)+'/'+r.course.holes.length+' Löcher</p><p>'+esc(r.players.map(p=>p.name).join(', '))+'</p></div><div class="actions"><span class="pill '+(!r.finished?'warn':'')+'">'+(r.finished?best+' Netto':'Offen')+'</span>'+btn(r.finished?'show-round':'continue-round',r.finished?'Ansehen':'Weiter','secondary smallbtn','data-id="'+esc(r.id)+'"')+'</div></div>'}
function home(){const a=active(),finished=state.rounds.filter(r=>r.finished),all=state.rounds.slice().sort(dateSort);let best=finished.length?Math.max(...finished.flatMap(r=>r.players.map((p,i)=>totals(r,i).net))):'–';return '<section class="hero"><div class="hero-content"><div class="eyebrow">Deine persönliche Scorecard</div><h1>Schönes Spiel, Harry!</h1><p>Halte deine Schläge fest und sieh Brutto und Netto direkt während der Runde.</p><div class="actions">'+btn(a?'continue-active':'new-round',icon(a?'list':'plus')+(a?'Runde fortsetzen':'Neue Runde'),'light')+btn('add-course',icon('flag')+' Platz erfassen','outline-light')+'</div></div><div class="hero-art" aria-hidden="true"><svg viewBox="0 0 100 100"><ellipse cx="48" cy="77" rx="42" ry="14"/><ellipse cx="48" cy="77" rx="28" ry="8"/><path d="M48 77V13l35 13-35 13"/><circle cx="23" cy="78" r="3" fill="currentColor"/></svg></div></section><div class="grid">'+metric('calendar',finished.length,'Runden gespielt')+metric('flag',state.courses.length,'Golfplätze')+metric('trophy',best,'Bestes Netto')+'</div>'+(a?'<div class="section-heading"><h2>Aktuelle Runde</h2><span class="pill warn">In Bearbeitung</span></div>'+roundRow(a):'')+'<div class="section-heading"><h2>Meine Golfplätze</h2>'+btn('courses','Alle Plätze','ghost smallbtn')+'</div>'+(state.courses.length?'<div class="list">'+state.courses.slice(0,3).map(courseRow).join('')+'</div>':empty('Noch kein Golfplatz','Erfasse deinen ersten Platz von Hand oder fotografiere die Scorekarte.',btn('add-course',icon('plus')+' Golfplatz hinzufügen','secondary'),'flag'))+'<div class="section-heading"><h2>Letzte Runden</h2>'+btn('archive','Archiv','ghost smallbtn')+'</div>'+(all.length?'<div class="list">'+all.slice(0,3).map(roundRow).join('')+'</div>':empty('Noch keine Runde','Deine gespielten Runden erscheinen hier.',btn('new-round','Runde starten','secondary'),'list'))}
function courses(){return page('Golfplätze','Deine gespeicherten Scorekarten',btn('add-course',icon('plus')+' Neuer Platz'))+(state.courses.length?'<div class="list">'+state.courses.map(courseRow).join('')+'</div>':empty('Erfasse deinen ersten Platz','Du kannst Par und Stroke Index von Hand eingeben oder aus einem Foto übernehmen.',btn('add-course',icon('plus')+' Platz erfassen')))}
function openCourse(c){draftCourse=c?clone(c):{id:id(),name:'',tee:'',holes:blankHoles(18)};courseMode='manual';ocrText='';ocrPhoto='';ocrStatus='';ocrBusy=false;ocrCropOpen=false;ocrCropTop=0;ocrCropBottom=100;ocrMethod='auto';ocrGuideTarget='both';ocrGuideOpen=false;ocrGuidePoints=[];ocrGuideZoom=1;ocrToken++;screenTo('courseEditor')}
function holeGroup(holes){return '<div><div class="toolbar"><h3>'+(holes[0].number===1?'Löcher 1–'+holes.at(-1).number:'Löcher '+holes[0].number+'–'+holes.at(-1).number)+'</h3><span class="pill">Par <span class="par-part" data-first="'+holes[0].number+'">'+holes.reduce((a,h)=>a+(+h.par||0),0)+'</span></span></div><div class="hole-grid"><span class="th">Loch</span><span class="th">Par</span><span class="th">HCP / SI</span>'+holes.map(h=>'<span class="hole-n">'+h.number+'</span><input inputmode="numeric" type="number" min="3" max="6" data-hole="'+(h.number-1)+'" data-prop="par" aria-label="Loch '+h.number+' Par" placeholder="–" value="'+esc(h.par)+'"><input inputmode="numeric" type="number" min="1" max="18" data-hole="'+(h.number-1)+'" data-prop="si" aria-label="Loch '+h.number+' Stroke Index" placeholder="–" value="'+esc(h.si)+'">').join('')+'</div></div>'}
function editor(){const c=draftCourse;return page(state.courses.some(x=>x.id===c.id)?'Platz bearbeiten':'Golfplatz erfassen','Speichere Par und Stroke Index für jede Bahn.',btn('courses','Abbrechen','secondary'))+'<div class="card form-stack"><div class="fields"><div class="field"><label for="course-name">Name des Golfplatzes</label><input id="course-name" data-course="name" placeholder="z. B. Golfclub Bern" value="'+esc(c.name)+'"></div><div class="field"><label for="tee">Abschlag / Tee (optional)</label><input id="tee" data-course="tee" placeholder="z. B. Gelb" value="'+esc(c.tee)+'"></div></div><div><label>Anzahl Löcher</label><div class="segment">'+[9,18].map(n=>'<button data-action="hole-count" data-count="'+n+'" class="'+(c.holes.length===n?'on':'')+'">'+n+' Löcher</button>').join('')+'</div></div><div><label>Platzdaten eingeben</label><div class="segment"><button class="'+(courseMode==='manual'?'on':'')+'" data-action="manual">Von Hand</button><button class="'+(courseMode==='photo'?'on':'')+'" data-action="photo">'+icon('camera')+' Foto importieren</button></div></div>'+
(courseMode==='photo'?'<div><label for="photo-file" class="photo-drop">'+(ocrPhoto?'<img class="photo-preview" src="'+ocrPhoto+'" alt="Dein Scorekartenfoto">':'<span class="metric-icon">'+icon('camera')+'</span><strong>Scorekarte fotografieren oder Foto auswählen</strong>')+'<span class="small">Das Foto wird auf deinem Gerät ausgewertet. · Fotoimport 1.5</span></label><input id="photo-file" type="file" accept="image/*" style="display:none"><div class="ocr-controls">'+(ocrStatus?'<div class="notice" id="ocr-status">'+esc(ocrStatus)+'</div>':'<div id="ocr-status"></div>')+(ocrPhoto?btn('run-ocr',ocrBusy?'Erkennung läuft …':'Automatisch auslesen','ghost',ocrBusy?'disabled':'')+(!ocrBusy?btn('guide-par','Nur Par auslesen','primary')+btn('guide-start','Par und Index markieren','secondary')+guideView()+(!ocrGuideOpen?btn('toggle-crop',ocrCropOpen?'Ausschnitt ausblenden':'Bildbereich wählen','secondary')+(ocrCropOpen?ocrCropView():''):''):''):btn('guide-start','Foto gezielt markieren','secondary'))+'<label for="ocr-text">Erkannter Text (bei Bedarf korrigieren)</label><textarea id="ocr-text" placeholder="Hier erscheint der Text aus deinem Foto. Du kannst auch Text einfügen.">'+esc(ocrText)+'</textarea>'+btn('parse-ocr','Par und HCP übernehmen','secondary')+'</div></div>':'')+'</div><div class="card"><div class="toolbar"><h2>Scorekarte</h2><span class="pill">Total Par <span id="par-total">'+totalPar(c)+'</span></span></div><p class="small" style="margin-bottom:14px">Der HCP / Stroke Index (SI) bestimmt die Verteilung der Vorgabeschläge. Jeder Index muss eindeutig sein. Überprüfe die Werte mit der Original-Scorekarte.</p><div class="course-grid">'+holeGroup(c.holes.slice(0,9))+(c.holes.length===18?holeGroup(c.holes.slice(9)):'')+'</div><div id="form-error"></div><div class="actions" style="margin-top:18px">'+btn('save-course',icon('check')+' Golfplatz speichern')+(state.courses.some(x=>x.id===c.id)?btn('delete-course',icon('trash')+' Löschen','danger'):'')+'</div></div>'}
function openSetup(cid){if(!state.courses.length){openCourse(null);toast('Erfasse zuerst einen Golfplatz.');return}setup={courseId:cid||state.courses[0].id,date:today(),count:1,players:[newPlayer(0),newPlayer(1),newPlayer(2),newPlayer(3)]};screenTo('setup')}
function setupPage(){const c=course(setup.courseId);return page('Neue Runde','Wähle den Platz und erfasse die Spieler.',btn('home','Abbrechen','secondary'))+'<div class="card form-stack"><h2>Runde</h2><div class="fields"><div class="field"><label for="round-course">Golfplatz</label><select id="round-course" data-setup="courseId">'+state.courses.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===setup.courseId?'selected':'')+'>'+esc(x.name)+(x.tee?' · '+esc(x.tee):'')+' · '+x.holes.length+' Löcher</option>').join('')+'</select></div><div class="field"><label for="round-date">Datum</label><input type="date" id="round-date" data-setup="date" value="'+esc(setup.date)+'"></div></div>'+(c?'<div class="notice">'+c.holes.length+' Löcher · Par '+totalPar(c)+(c.tee?' · Abschlag '+esc(c.tee):'')+'</div>':'')+'</div><div class="card"><div class="toolbar"><h2>Spieler</h2><div class="segment">'+[1,2,3,4].map(n=>'<button data-action="player-count" data-count="'+n+'" class="'+(n===setup.count?'on':'')+'">'+n+'</button>').join('')+'</div></div>'+setup.players.slice(0,setup.count).map((p,i)=>'<div class="player-block"><div class="player-heading"><span class="avatar c'+i+'">'+(i+1)+'</span><h3>Spieler '+(i+1)+'</h3></div><div class="player-fields"><div><label>Name</label><input data-player="'+i+'" data-prop="name" placeholder="Name" value="'+esc(p.name)+'" aria-label="Name Spieler '+(i+1)+'"></div><div><label>Handicap</label><input type="number" inputmode="decimal" step="0.1" min="-15" max="54" placeholder="18.4" data-player="'+i+'" data-prop="hcp" value="'+esc(p.hcp)+'" aria-label="Handicap Spieler '+(i+1)+'"></div><div><label>Playing HCP</label><input type="number" inputmode="numeric" step="1" min="-20" max="108" placeholder="20" data-player="'+i+'" data-prop="ph" value="'+esc(p.ph)+'" aria-label="Playing Handicap Spieler '+(i+1)+'"></div></div></div>').join('')+'<p class="input-note">Playing Handicap ist die Vorgabe für die gesamte erfasste Runde (9 oder 18 Löcher). Plus-Handicap bitte als negative Zahl eingeben, z. B. −2.</p><div id="form-error"></div><div class="actions" style="margin-top:20px">'+btn('start-round',icon('flag')+' Runde starten')+'</div></div>'}
function openRound(r){if(!r)return;currentId=r.id;holeIndex=Number.isInteger(r.lastHole)?Math.min(r.lastHole,r.course.holes.length-1):Math.max(0,r.course.holes.findIndex((_,i)=>!doneHole(r,i)));if(!r.finished){state.activeId=r.id;save()}screenTo(r.finished?'result':'play')}
function play(){
 const r=round();if(!r)return home();
 const i=holeIndex,h=r.course.holes[i],n=r.course.holes.length,complete=numDone(r);
 return '<div class="play-header"><div><h2>'+esc(r.course.name)+'</h2><div class="saved-text">'+icon('check')+' '+(storageError?'Nicht gespeichert':'Automatisch gespeichert')+'</div></div>'+btn('show-summary','Scorekarte','secondary smallbtn')+'</div><div class="hole-banner"><div><small>Aktuelles Loch</small><div class="hole-title">'+h.number+' <span style="font-size:1rem;color:#c8d9ce;letter-spacing:0">/ '+n+'</span></div><div class="progress" aria-label="'+complete+' von '+n+' Löchern beendet"><div style="width:'+complete/n*100+'%"></div></div><small>'+complete+' von '+n+' vollständig</small></div><div class="hole-meta"><div><small>Par</small><strong>'+h.par+'</strong></div><div><small>HCP / SI</small><strong>'+h.si+'</strong></div></div></div><nav class="hole-nav" aria-label="Loch wählen">'+r.course.holes.map((a,j)=>'<button type="button" aria-label="Loch '+a.number+'" class="'+(j===i?'current':doneHole(r,j)?'done':anyHole(r,j)?'partial':'')+'" data-action="go-hole" data-index="'+j+'">'+a.number+'</button>').join('')+'</nav><div class="play-hint">Par antippen oder Schläge mit + / − erfassen.</div><div class="score-player-list">'+r.players.map((p,j)=>{
  const s=r.scores[j][i],q=points(r,j,i),t=totals(r,j),name=esc(p.name),entered=s!==null;
  const scoreLabel=s===null?'Par '+h.par:s==='X'?'Loch gestrichen':s+' '+(s===1?'Schlag':'Schläge');
  return '<section class="score-player"><div class="player-top"><div class="player-name"><span class="avatar c'+j+'">'+esc(initials(p.name))+'</span><div><h3>'+name+'</h3><small>PH '+p.ph+' · '+(q.a>=0?'+':'')+q.a+' Vorgabe</small></div></div><div class="player-points"><div><strong>'+t.gross+'</strong><small>Brutto</small></div><div><strong>'+t.net+'</strong><small>Netto</small></div></div></div><div class="score-controls large-score-controls"><button class="score-adjust" data-action="adjust-score" data-player-index="'+j+'" data-delta="-1" aria-label="'+name+': Schlag weniger">−</button><button class="score-value'+(entered?' entered':'')+(s==='X'?' picked':'')+'" data-action="tap-score" data-player-index="'+j+'" aria-label="'+name+': '+(entered?'Schlagzahl bearbeiten, '+scoreLabel:'Par '+h.par+' eintragen')+'"><strong>'+(entered?esc(s):h.par)+'</strong><span>'+(s===null?'Par antippen':s==='X'?'Gestrichen':(s===h.par?'Par · ':'')+'Schläge')+'</span></button><button class="score-adjust" data-action="adjust-score" data-player-index="'+j+'" data-delta="1" aria-label="'+name+': Schlag mehr">+</button><button class="score-pick'+(s==='X'?' selected':'')+'" data-action="score" data-player-index="'+j+'" data-value="X" aria-label="'+name+': Loch streichen" aria-pressed="'+(s==='X')+'"><strong>X</strong><span>Streichen</span></button></div><div class="score-tools"><span class="score-hole-points">'+(entered?'<strong>'+q.gross+' B</strong> · <strong>'+q.net+' N</strong> <span>auf diesem Loch</span>':'Noch nicht erfasst')+'</span>'+ (entered?'<button class="score-clear" data-action="clear-score" data-player-index="'+j+'" aria-label="'+name+': Eingabe löschen">Löschen</button>':'<span></span>')+'</div></section>'
 }).join('')+'</div><div class="play-footer">'+btn('prev-hole','Zurück','secondary',i===0?'disabled':'')+btn(i===n-1?'finish-round':'next-hole',i===n-1?'Runde abschliessen':'Nächstes Loch','', '')+'</div><dialog class="score-dialog" id="score-dialog" aria-labelledby="score-dialog-title"></dialog>'
}
function openScoreDialog(p){
 const r=round(),dialog=$('#score-dialog');if(!dialog||!r||!r.players[p])return;
 const s=r.scores[p][holeIndex],h=r.course.holes[holeIndex];
 dialog.innerHTML='<div class="dialog-head"><div><h2 id="score-dialog-title">'+esc(r.players[p].name)+'</h2><p class="small">Loch '+h.number+' · Par '+h.par+'</p></div><button class="score-dialog-close" data-action="close-score-dialog" aria-label="Schliessen">'+icon('close')+'</button></div><p class="score-dialog-label">Anzahl Schläge</p><div class="score-keypad">'+Array.from({length:12},(_,i)=>{const v=i+1;return '<button class="score-key '+(s===v?'selected':'')+'" data-action="score" data-player-index="'+p+'" data-value="'+v+'" aria-label="'+v+' Schläge">'+v+'</button>'}).join('')+'</div><div class="score-other"><label for="score-other">Andere Schlagzahl</label><div class="score-other-row"><input id="score-other" type="number" inputmode="numeric" min="1" max="99" value="'+(typeof s==='number'?s:'')+'" placeholder="1–99">'+btn('save-direct-score','Übernehmen','','data-player-index="'+p+'"')+'</div><p id="score-direct-error" class="small" role="alert"></p></div>';
 dialog.showModal();
}
function result(){const r=round();if(!r)return home();const n=r.course.holes.length,complete=numDone(r),ranked=r.players.map((p,i)=>({p,i,t:totals(r,i)})).sort((a,b)=>b.t.net-a.t.net||b.t.gross-a.t.gross||a.i-b.i);let cols=r.players.map(p=>'<th colspan="3">'+esc(p.name)+'</th>').join(''),sub=r.players.map(()=>'<th>Schl.</th><th>B</th><th>N</th>').join('');
function totalRow(label,indices){return '<tr class="total"><td>'+label+'</td><td>'+indices.reduce((a,i)=>a+r.course.holes[i].par,0)+'</td><td>–</td>'+r.players.map((p,j)=>{const t=totals(r,j,indices);return '<td>'+esc(strokeText(t))+'</td><td>'+t.gross+'</td><td>'+t.net+'</td>'}).join('')+'</tr>'}
return page('Scorekarte',r.course.name+' · '+fmtDate(r.date)+' · '+n+' Löcher','<div class="actions">'+btn('print',icon('printer')+' Drucken','secondary smallbtn')+btn(r.finished?'archive':'back-to-play',r.finished?'Archiv':'Weiterspielen','smallbtn')+'</div>')+'<div class="toolbar"><span class="pill '+(!r.finished?'warn':'')+'">'+(r.finished?'Abgeschlossen':'Zwischenstand')+'</span><span class="small">'+complete+'/'+n+' Löcher vollständig</span></div><div class="summary-cards">'+ranked.map(({p,i,t},k)=>'<div class="summary-card"><div class="player-top"><div class="player-name"><span class="avatar c'+i+'">'+esc(initials(p.name))+'</span><div><h3>'+esc(p.name)+'</h3><small>HCP '+p.hcp+' · PH '+p.ph+'</small></div></div><span class="pill">'+(ranked.findIndex(x=>x.t.net===t.net)===0?'Netto-Führung':'Platz '+(ranked.findIndex(x=>x.t.net===t.net)+1))+'</span></div><div class="summary-numbers"><div><strong>'+esc(strokeText(t))+'</strong><small>Schläge'+(t.pickups?' / X':'')+'</small></div><div><strong>'+t.gross+'</strong><small>Brutto</small></div><div><strong>'+t.net+'</strong><small>Netto</small></div></div><p class="small" style="margin-top:8px">'+t.played+'/'+n+' Löcher erfasst</p></div>').join('')+'</div><div class="section-heading"><h2>Resultate je Loch</h2></div><div class="table-wrap"><table><thead><tr><th rowspan="2">Loch</th><th rowspan="2">Par</th><th rowspan="2">SI</th>'+cols+'</tr><tr>'+sub+'</tr></thead><tbody>'+r.course.holes.map((h,i)=>'<tr><td>'+h.number+'</td><td>'+h.par+'</td><td>'+h.si+'</td>'+r.players.map((_,p)=>{const q=points(r,p,i),s=r.scores[p][i];return '<td>'+esc(s??'–')+'</td><td>'+esc(q.gross??'–')+'</td><td>'+esc(q.net??'–')+'</td>'}).join('')+'</tr>'+(n===18&&i===8?totalRow('Out',Array.from({length:9},(_,j)=>j)):'')+(n===18&&i===17?totalRow('In',Array.from({length:9},(_,j)=>j+9)):'')).join('')+totalRow('Total',r.course.holes.map((_,i)=>i))+'</tbody></table></div><p class="table-note">Schl. = Schläge · B = Brutto-Stableford · N = Netto-Stableford · X = Loch gestrichen (0 Punkte) · – = nicht erfasst.</p><div class="actions no-print" style="margin-top:18px">'+btn('export-csv',icon('download')+' CSV exportieren','secondary')+(r.finished?btn('reopen-round',icon('edit')+' Runde bearbeiten','ghost'):btn('finish-round','Runde abschliessen'))+btn('delete-round',icon('trash')+' Löschen','danger')+'</div>'}
function archive(){const q=archiveSearch.toLowerCase().trim(),rounds=state.rounds.slice().sort(dateSort).filter(r=>!q||(r.course.name+' '+r.players.map(p=>p.name).join(' ')+' '+fmtDate(r.date)).toLowerCase().includes(q));return page('Rundenarchiv','Abgeschlossene und noch offene Runden.',btn('backup',icon('download')+' Sicherung','secondary smallbtn'))+'<div class="toolbar"><input id="archive-search" class="filter" placeholder="Platz oder Spieler suchen" value="'+esc(archiveSearch)+'"><span class="small">'+rounds.length+' '+(rounds.length===1?'Runde':'Runden')+'</span></div><div id="round-list">'+(rounds.length?'<div class="list">'+rounds.map(roundRow).join('')+'</div>':empty('Keine Runden gefunden',q?'Passe die Suche an.':'Starte deine erste Golfrunde.',btn(q?'clear-search':'new-round',q?'Suche löschen':'Neue Runde','secondary'),'list'))+'</div>'}
function backup(){return page('Cloud & Datensicherung','Golfplätze und alle Runden sichern.',btn('home','Zurück','secondary'))+(window.ScoreCloud?.panel()||'')+'<div class="card"><h2>Export und Import</h2><p class="muted" style="margin-top:8px">Deine Daten werden automatisch in diesem Browser gespeichert. Erstelle regelmässig eine Sicherungsdatei, damit du deine Daten auf einem anderen Gerät wiederherstellen kannst.</p><div class="actions backup">'+btn('export-backup',icon('download')+' Sicherung herunterladen')+btn('choose-backup',icon('upload')+' Sicherung importieren','secondary')+'<input id="backup-file" type="file" accept=".json,application/json" style="display:none"></div><p class="input-note">Der Import ergänzt vorhandene Daten; bereits bekannte Einträge werden nicht überschrieben.</p></div>'}
function render(){const content=({home,courses,courseEditor:editor,setup:setupPage,play,result,archive,backup})[screen]?.()||home();$('#app').innerHTML=frame(content);if(screen==='play'){const el=$('.hole-nav .current');if(el){const nav=el.parentElement;nav.scrollLeft=Math.max(0,el.offsetLeft-nav.offsetLeft-nav.clientWidth/2+el.offsetWidth/2)}};window.ScoreCloud?.paint()}
function error(msg){const e=$('#form-error');if(e)e.innerHTML='<div role="alert" class="notice error">'+esc(msg)+'</div>';else toast(msg)}
function validateCourse(c){if(!c.name.trim())return 'Bitte gib dem Golfplatz einen Namen.';if(![9,18].includes(c.holes.length))return 'Ungültige Anzahl Löcher.';if(c.holes.some(h=>h.par===''||!Number.isInteger(Number(h.par))||Number(h.par)<3||Number(h.par)>6))return 'Bitte kontrolliere Par (3 bis 6) auf allen Löchern.';if(c.holes.some(h=>h.si===''||!Number.isInteger(Number(h.si))||Number(h.si)<1||Number(h.si)>18))return 'Bitte erfasse einen Stroke Index von 1 bis 18 für jedes Loch.';if(new Set(c.holes.map(h=>Number(h.si))).size!==c.holes.length)return 'Jeder Stroke Index darf nur einmal vorkommen.';return ''}
function saveCourse(){const c=draftCourse,err=validateCourse(c);if(err)return error(err);c.name=c.name.trim();c.tee=c.tee.trim();c.holes=c.holes.map((h,i)=>({number:i+1,par:+h.par,si:+h.si}));const index=state.courses.findIndex(x=>x.id===c.id);if(index>=0)state.courses[index]=clone(c);else state.courses.push(clone(c));save();screenTo('courses');toast('Golfplatz gespeichert')}
function startRound(){let c=course(setup.courseId);if(!c||!setup.date)return error('Bitte wähle einen Golfplatz und ein Datum.');let ps=setup.players.slice(0,setup.count);for(let i=0;i<ps.length;i++){const p=ps[i];if(!p.name.trim()||p.hcp===''||p.ph==='')return error('Bitte fülle Name, Handicap und Playing Handicap für Spieler '+(i+1)+' aus.');if(!Number.isFinite(+p.hcp)||+p.hcp<-15||+p.hcp>54||!Number.isInteger(+p.ph)||+p.ph<-20||+p.ph>108)return error('Bitte kontrolliere die Handicap-Werte von Spieler '+(i+1)+'.')}const r={id:id(),date:setup.date,course:clone(c),players:ps.map(p=>({name:p.name.trim(),hcp:+p.hcp,ph:+p.ph})),scores:ps.map(()=>Array(c.holes.length).fill(null)),lastHole:0,finished:false,updated:Date.now()};state.rounds.push(r);state.activeId=r.id;save();openRound(r)}
function setScore(p,v){const r=round();if(!r||r.finished||!r.players[p])return;r.scores[p][holeIndex]=v;r.updated=Date.now();r.lastHole=holeIndex;save();render()}
function changeHole(i){const r=round();if(!r||i<0||i>=r.course.holes.length)return;holeIndex=i;r.lastHole=i;r.updated=Date.now();save();render();window.scrollTo({top:0,behavior:'instant'})}
function finish(){const r=round();if(!r)return;if(numDone(r)!==r.course.holes.length){if(!confirm('Es fehlen noch Eingaben. Möchtest du die Runde trotzdem abschliessen? Du kannst sie später wieder bearbeiten.'))return}r.finished=true;r.updated=Date.now();if(state.activeId===r.id)state.activeId=null;save();screenTo('result');toast('Runde im Archiv gespeichert')}
function download(name,text,type){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function csv(){const r=round();if(!r)return;const quote=x=>'"'+String(x??'').replace(/"/g,'""')+'"';let rows=[['Loch','Par','SI',...r.players.flatMap(p=>[p.name+' Schläge',p.name+' Brutto',p.name+' Netto'])],...r.course.holes.map((h,i)=>[h.number,h.par,h.si,...r.players.flatMap((_,p)=>{const q=points(r,p,i);return [r.scores[p][i],q.gross,q.net]})]),['Total',totalPar(r.course),'',...r.players.flatMap((_,p)=>{const t=totals(r,p);return [strokeText(t),t.gross,t.net]})]];download('Golf_'+r.date+'.csv','\ufeff'+rows.map(row=>row.map(quote).join(';')).join('\r\n'),'text/csv;charset=utf-8')}
function refreshPar(){const x=$('#par-total');if(x)x.textContent=totalPar(draftCourse);document.querySelectorAll('.par-part').forEach(x=>{const i=+x.dataset.first-1;x.textContent=draftCourse.holes.slice(i,i+9).reduce((s,h)=>s+(+h.par||0),0)})}
async function loadImage(file){if(!file||!(file.type.startsWith('image/')||(!file.type&&/\.(?:jpe?g|png|webp|heic|heif)$/i.test(file.name))))return toast('Bitte wähle ein Foto aus.');if(ocrPhoto)URL.revokeObjectURL(ocrPhoto);ocrToken++;ocrBusy=false;ocrText='';ocrCropOpen=false;ocrCropTop=0;ocrCropBottom=100;ocrGuidePoints=[];ocrGuideZoom=1;ocrGuideOpen=ocrMethod==='guided';ocrPhoto=URL.createObjectURL(file);ocrStatus=ocrGuideOpen?'Markiere die Zahlen im Foto.':'Foto bereit. Die Erkennung kann einige Sekunden dauern.';render();if(ocrGuideOpen){$('#guide-message')?.scrollIntoView({block:'center',behavior:'smooth'});return}await runOcr()}
// Read horizontal scorecards by their geometry, not the OCR engine's reading order.
// The local threshold removes shaded cells and retains small printed digits.
function ocrWords(tsv){
 return (tsv||'').split(/\r?\n/).map(line=>line.split('\t')).filter(v=>v[0]==='5'&&v.length>=12&&v[11].trim()).map(v=>({x:+v[6],y:+v[7],w:+v[8],h:+v[9],conf:+v[10],text:v.slice(11).join('\t').trim()})).map(v=>({...v,cx:v.x+v.w/2,cy:v.y+v.h/2}));
}
function ocrLabel(words,type){
 const re=type==='si'?/^(?:index|hcp|hdi|handicap|si|s\.i\.?|vorgabe)$/i:/^(?:par|por)$/i;
 return words.filter(w=>re.test(w.text.replace(/[:.]$/,''))&&w.h>=6).sort((a,b)=>a.x-b.x)[0];
}
function ocrSlope(words,label){
 const h=label.h;
 const pool=words.filter(w=>w.cx>label.cx+2*h&&w.h>=.55*h&&w.h<=1.8*h&&w.w<=3.2*h&&/\d/.test(w.text)&&Math.abs(w.cy-label.cy)<=Math.max(3*h,.10*(w.cx-label.cx)));
 const candidates=[0,...pool.map(w=>(w.cy-label.cy)/(w.cx-label.cx)).filter(s=>Math.abs(s)<=.10)];
 let best=0,score=-1;
 for(const s of candidates){const count=pool.reduce((a,w)=>a+Math.max(0,1-Math.abs(w.cy-label.cy-s*(w.cx-label.cx))/(h*.55)),0);if(count>score){score=count;best=s}}
 return best;
}
function ocrContrast(rgba,w,h,scale){
 const gray=new Uint8Array(w*h), integral=new Uint32Array((w+1)*(h+1)), stride=w+1;
 for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){const p=(y*w+x)*4,v=(rgba[p]*77+rgba[p+1]*150+rgba[p+2]*29)>>8;gray[y*w+x]=v;sum+=v;integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+sum}}
 const diff=new Int16Array(w*h),r=Math.max(5,Math.round(scale*.8));
 for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);const sum=integral[y1*stride+x1]-integral[y0*stride+x1]-integral[y1*stride+x0]+integral[y0*stride+x0];diff[y*w+x]=Math.round(sum/((y1-y0)*(x1-x0)))-gray[y*w+x]}}
 return {diff,w,h};
}
function ocrRowGroups(im,label,slope,threshold){
 const groups=[];let start=-1,last=-1,ink=0;
 const h=label.h,half=Math.round(h*.65),spacing=Math.max(3,Math.round(h*.55));
 for(let x=Math.max(0,Math.round(label.x+label.w+h*.6));x<im.w-Math.ceil(h*.65);x++){
  const y=Math.round(label.cy+slope*(x-label.cx));let count=0;
  for(let yy=y-half;yy<=y+half;yy++)if(yy>=0&&yy<im.h&&im.diff[yy*im.w+x]>=threshold)count++;
  if(count>=Math.max(2,Math.round(h*.17))){
   if(start>=0&&x-last>spacing){if(ink>=Math.max(2,h*.17)&&last-start+1<h*3)groups.push((start+last)/2);start=-1;ink=0}
   if(start<0)start=x;last=x;ink++;
  }
 }
 if(start>=0&&ink>=Math.max(2,h*.17)&&last-start+1<h*3)groups.push((start+last)/2);
 return groups;
}
function ocrRowImage(im,label,slope,centers,threshold){
 const cell=155, height=90, width=centers.length*cell;
 const pixels=new Uint8ClampedArray(width*height*4).fill(255);
 const h=label.h,halfW=h*1.15,halfH=h*.8,scale=3*15/h;
 for(let i=0;i<centers.length;i++){
  const x=centers[i],y=label.cy+slope*(x-label.cx),cx=i*cell+cell/2;
  for(let dy=-Math.round(halfH*scale);dy<=Math.round(halfH*scale);dy++){
   for(let dx=-Math.round(halfW*scale);dx<=Math.round(halfW*scale);dx++){
    const sx=Math.round(x+dx/scale),sy=Math.round(y+dy/scale+slope*dx/scale);
    const ox=Math.round(cx+dx),oy=Math.round(height/2+dy);
    if(sx<0||sx>=im.w||sy<0||sy>=im.h||ox<0||ox>=width||oy<0||oy>=height)continue;
    if(im.diff[sy*im.w+sx]>=threshold){const p=(oy*width+ox)*4;pixels[p]=pixels[p+1]=pixels[p+2]=0}
   }
  }
 }
 return {pixels,width,height};
}
function ocrCellEvidence(result,words,label,slope,xs,valid){
 const parts=ocrWords(result.tsv);
 return xs.map((x,i)=>{
  const rowY=label.cy+slope*(x-label.cx);
  const orig=words.filter(w=>Math.abs(w.cx-x)<label.h*.8&&Math.abs(w.cy-rowY)<label.h*.65&&w.conf>=75&&/^\d{1,2}$/.test(w.text)&&valid(+w.text));
  const cell=parts.filter(w=>Math.floor(w.cx/155)===i&&w.w<130&&/^\d{1,2}$/.test(w.text)&&valid(+w.text));
  return {cell:cell.length===1?+cell[0].text:null,orig:orig.length===1?+orig[0].text:null,confidence:orig.length===1?orig[0].conf:0};
 });
}
function ocrValidSI(v,n){return v.length===n&&v.every(x=>x>=1&&x<=18)&&new Set(v).size===n}
function ocrValidPar(v,n){return v.length===n&&v.every(x=>x>=3&&x<=6)}
async function ocrReadRow(im,words,label,slope,xs,recognize,type){
 const n=xs.length,valid=type==='si'?x=>x>=1&&x<=18:x=>x>=3&&x<=6;
 const passes=[],vote=xs.map(()=>new Map());
 const add=(i,value,weight)=>{if(value!==null)vote[i].set(value,(vote[i].get(value)||0)+weight)};
 const choose=i=>{
  const sorted=[...vote[i]].sort((a,b)=>b[1]-a[1]);return sorted.length&&sorted[0][1]>=2&&(!sorted[1]||sorted[0][1]>sorted[1][1])?sorted[0][0]:null;
 };
 for(const delta of type==='si'?[28,20,34]:[20,28,34]){
  const result=await recognize(ocrRowImage(im,label,slope,xs,delta));
  const e=ocrCellEvidence(result,words,label,slope,xs,valid);
  e.forEach((v,i)=>{add(i,v.cell,1);if(!passes.length)add(i,v.orig,v.confidence>=85?2.5:1.5)});
  passes.push(e);
 }
 let v=xs.map((_,i)=>choose(i));
 let bad=v.map((x,i)=>(x===null||(type==='si'&&v.indexOf(x)!==v.lastIndexOf(x)))?i:-1).filter(i=>i>=0);
 // A small number of disputed cells can be read separately, not inferred.
 if(bad.length<=6)for(const i of bad){
  for(const delta of [20,28]){
   const r=await recognize(ocrRowImage(im,label,slope,[xs[i]],delta));
   const t=(r.text||'').trim();
   if(/^\d{1,2}$/.test(t)&&valid(+t))add(i,+t,1.5);
  }
 }
 v=xs.map((_,i)=>choose(i));
 const validator=type==='si'?ocrValidSI:ocrValidPar;
 if(validator(v,n))return v;
 // Retain the earlier complete reading only when it agrees with all decisive votes.
 for(const e of passes){const candidate=e.map(x=>x.cell??x.orig);if(validator(candidate,n)&&candidate.every((x,i)=>v[i]===null||v[i]===x))return candidate}
 return type==='par'?v:null;
}
async function ocrGeometry(words,rgba,w,h,n,recognize){
 const si=ocrLabel(words,'si'),par=ocrLabel(words,'par');
 if(!si||!par||Math.abs(si.cy-par.cy)<si.h*.8)return {};
 const im=ocrContrast(rgba,w,h,si.h), ss=ocrSlope(words,si),ps=ocrSlope(words,par);
 let sis=null,pars=null,parPartial=null,lastGeometry=null;
 for(const threshold of [24,32,18,38]){
  const xs=ocrRowGroups(im,si,ss,threshold);
  if(xs.length!==n)continue;
  if(lastGeometry&&xs.every((x,i)=>Math.abs(x-lastGeometry[i])<=1.5))continue;
  lastGeometry=xs;
  if(!sis)sis=await ocrReadRow(im,words,si,ss,xs,recognize,'si');
  if(!pars){
   const parGroups=ocrRowGroups(im,par,ps,threshold);
   const px=xs.map(x=>{const near=parGroups.filter(y=>Math.abs(y-x)<par.h*.8);return near.length===1?near[0]:x});
   const first=await ocrReadRow(im,words,par,ps,px,recognize,'par');
   if(ocrValidPar(first||[],n))pars=first;
   else{
    const centers=px.map(x=>({x,y:par.cy+ps*(x-par.cx)}));
    const next=await ocrCellSegments(rgba,w,h,centers,par.h,recognize);
    const partial=ocrCombinePar(first,next);
    if(ocrValidPar(partial,n))pars=partial;
    else if(!parPartial||ocrKnown(partial)>ocrKnown(parPartial))parPartial=partial;
   }
  }
  if(sis&&pars)break;
 }
 return {sis,pars,parPartial};
}
// Vertical scorecards: locate columns by their printed labels, use hole-number
// anchors to reconstruct the table rows, and read isolated Par/Index cells.
function ocrVerticalHeader(words){
 const labels=(re)=>words.filter(w=>re.test(w.text.replace(/[:.]$/,''))&&w.h>=6);
 const holes=labels(/^(?:loch|löcher|hole|holes|bahn)$/i),indexes=labels(/^(?:index|hcp|hdi|handicap|si|s\.i\.?|vorgabe)$/i),pars=labels(/^(?:par|por)$/i);
 let best=null,score=-Infinity;
 for(const hole of holes)for(const si of indexes)for(const par of pars){
  if(si.cx<=hole.cx+hole.h*1.1||par.cx<=hole.cx+hole.h*1.1||Math.abs(par.cx-si.cx)<hole.h*.9)continue;
  const aligned=w=>Math.abs(w.cy-hole.cy)<=hole.h*1.3+Math.abs(w.cx-hole.cx)*.065;
  if(!aligned(si)||!aligned(par))continue;
  const s=[hole,si,par].reduce((a,w)=>a+w.conf-Math.abs(w.h-hole.h)*1.8,0);
  if(s>score){score=s;best={hole,si,par}}
 }
 return best;
}
function ocrMedian(v){const s=v.slice().sort((a,b)=>a-b);return s.length?s[Math.floor(s.length/2)]:null}
function ocrFitLine(points){
 if(points.length<2)return null;
 const x=points.reduce((a,p)=>a+p[0],0)/points.length,y=points.reduce((a,p)=>a+p[1],0)/points.length;
 const q=points.reduce((a,p)=>a+(p[0]-x)**2,0);
 if(q<1e-6)return null;
 const b=points.reduce((a,p)=>a+(p[0]-x)*(p[1]-y),0)/q;
 return {a:y-b*x,b};
}
function ocrFitCurve(points){
 // Fit a quadratic to accommodate perspective; use linear if singular.
 if(points.length<3)return null;
 const mean=points.reduce((a,p)=>a+p[0],0)/points.length;
 let m=Array.from({length:3},()=>[0,0,0,0]);
 for(const [t,y] of points){const x=t-mean,p=[1,x,x*x];for(let i=0;i<3;i++){for(let j=0;j<3;j++)m[i][j]+=p[i]*p[j];m[i][3]+=p[i]*y}}
 for(let i=0;i<3;i++){
  let best=i;for(let j=i+1;j<3;j++)if(Math.abs(m[j][i])>Math.abs(m[best][i]))best=j;
  [m[i],m[best]]=[m[best],m[i]];if(Math.abs(m[i][i])<1e-6)return null;
  const d=m[i][i];m[i]=m[i].map(v=>v/d);
  for(let j=0;j<3;j++)if(j!==i){const k=m[j][i];m[j]=m[j].map((v,c)=>v-k*m[i][c])}
 }
 return t=>m[0][3]+m[1][3]*(t-mean)+m[2][3]*(t-mean)**2;
}
function ocrVerticalRows(words,header,n,w,h){
 const L=header.hole,fontsize=L.h;
 const pool=words.filter(a=>/^\d{1,2}$/.test(a.text)&&+a.text>=1&&+a.text<=n&&a.conf>=45&&a.cy>L.y+L.h&&Math.abs(a.cx-L.cx)<Math.max(fontsize*1.85,w*.055)&&a.h<fontsize*1.9).map(a=>({...a,num:+a.text}));
 // Fit both ordinary 18-row cards and cards with a subtotal row after hole 9.
 let best=null;
 for(const gap of n===18?[0,1]:[0]){
  const slot=num=>num-1+(num>9?gap:0);
  for(const a of pool)for(const b of pool){
   if(b.num-a.num<Math.min(4,n-1))continue;
   const step=(b.cy-a.cy)/(slot(b.num)-slot(a.num));
   if(step<fontsize*1.25||step>h*.3)continue;
   const start=a.cy-step*slot(a.num);
   if(start<L.cy+fontsize*.5||start>L.cy+step*2.8||start+step*slot(n)>h+step*.45)continue;
   const hits=new Map();
   for(const z of pool){const err=Math.abs(z.cy-start-step*slot(z.num));if(err>step*.46)continue;
    const quality=1-err/(step*.58)+z.conf/400;
    if(!hits.has(z.num)||hits.get(z.num).quality<quality)hits.set(z.num,{z,quality});
   }
   const score=[...hits.values()].reduce((s,x)=>s+x.quality,0);
   if(hits.size>=Math.max(4,Math.ceil(n*.38))&&(!best||score>best.score))best={gap,slot,step,hits,score,start};
  }
 }
 if(!best)return null;
 const anchors=[...best.hits.values()].map(x=>x.z);
 const curve=ocrFitCurve(anchors.map(a=>[best.slot(a.num),a.cy]))||((t)=>best.start+t*best.step);
 const ys=Array.from({length:n},(_,i)=>curve(best.slot(i+1)));
 if(ys[0]<L.cy+fontsize*.5||ys.at(-1)>h||ys.some((y,i)=>i&&y-ys[i-1]<best.step*.5))return null;
 const line=ocrFitLine(anchors.map(a=>[a.cy,a.cx]));
 const font=ocrMedian(anchors.map(a=>a.h))||fontsize;
 return {ys,anchors,font,step:best.step,holeX:y=>line?line.a+line.b*y:L.cx,holeSlope:line?.b||0};
}
function ocrVerticalColumns(words,header,rows,w){
 const H=header.hole, S=header.si,P=header.par;
 const poolFor=(label,valid)=>{
  const out=[];
  for(const a of words){
   if(!/^\d{1,2}$/.test(a.text)||!valid(+a.text)||a.conf<55||a.cy<=label.cy||Math.abs(a.cx-label.cx)>Math.max(rows.font*1.8,w*.05)||a.h>rows.font*1.8)continue;
   const index=rows.ys.reduce((best,y,i)=>Math.abs(a.cy-y)<Math.abs(a.cy-rows.ys[best])?i:best,0);
   if(Math.abs(a.cy-rows.ys[index])>rows.step*.46)continue;
   out.push({...a,index,base:rows.ys[index]});
  }
  const unique=new Map();
  for(const a of out){const old=unique.get(a.index);if(!old||a.conf>old.conf)unique.set(a.index,a)}
  return [...unique.values()];
 };
 const siWords=poolFor(S,x=>x>=1&&x<=18),parWords=poolFor(P,x=>x>=3&&x<=6);
 // Perspective changes the horizontal and vertical displacement across columns.
 const sX=ocrFitLine([[S.cy,S.cx],...siWords.map(a=>[a.cy,a.cx])]);
 const sY=ocrFitLine([[H.cy,S.cy-H.cy],...siWords.map(a=>[a.base,a.cy-a.base])]);
 function pred(label,own){
  const f=(label.cx-H.cx)/(S.cx-H.cx);
  const ownX=own.length>=2?ocrFitLine([[label.cy,label.cx],...own.map(a=>[a.cy,a.cx])]):null;
  const ownY=own.length>=3?ocrFitLine([[H.cy,label.cy-H.cy],...own.map(a=>[a.base,a.cy-a.base])]):null;
  return rows.ys.map(y=>{
   const sy=sY?sY.a+sY.b*y:S.cy-H.cy;
   const yy=y+(ownY?ownY.a+ownY.b*y:sy*f);
   const hx=rows.holeX(yy),sx=sX?sX.a+sX.b*yy:S.cx;
   const xx=ownX?ownX.a+ownX.b*yy:hx+(sx-hx)*f;
   return {x:xx,y:yy};
  });
 }
 return {si:pred(S,siWords),par:pred(P,parWords)};
}
function ocrVerticalMontage(im,centers,font,threshold){
 const cell=155,height=90,width=cell*centers.length,pixels=new Uint8ClampedArray(width*height*4).fill(255);
 const scale=43/font,halfW=font*1.04,halfH=font*.71;
 for(let i=0;i<centers.length;i++)for(let dy=-Math.round(halfH*scale);dy<=Math.round(halfH*scale);dy++)for(let dx=-Math.round(halfW*scale);dx<=Math.round(halfW*scale);dx++){
  const sx=Math.round(centers[i].x+dx/scale),sy=Math.round(centers[i].y+dy/scale),ox=Math.round(i*cell+cell/2+dx),oy=Math.round(height/2+dy);
  if(sx<0||sx>=im.w||sy<0||sy>=im.h||ox<0||ox>=width||oy<0||oy>=height)continue;
  const k=(oy*width+ox)*4;if(im.diff[sy*im.w+sx]>=threshold)pixels[k]=pixels[k+1]=pixels[k+2]=0;
 }
 return {pixels,width,height};
}
async function ocrVerticalRead(im,words,centers,font,recognize,type){
 const n=centers.length,ok=type==='si'?x=>x>=1&&x<=18:x=>x>=3&&x<=6,validate=type==='si'?ocrValidSI:ocrValidPar;
 const votes=centers.map(()=>new Map());
 const add=(i,v,weight)=>{if(v!==null)votes[i].set(v,(votes[i].get(v)||0)+weight)};
 function decide(i){const z=[...votes[i]].sort((a,b)=>b[1]-a[1]);return z.length&&z[0][1]>=2&&(!z[1]||z[0][1]>z[1][1])?z[0][0]:null}
 centers.forEach((p,i)=>{
  const near=words.filter(a=>/^\d{1,2}$/.test(a.text)&&ok(+a.text)&&a.conf>=75&&Math.abs(a.cx-p.x)<font*.7&&Math.abs(a.cy-p.y)<font*.7);
  if(near.length){near.sort((a,b)=>b.conf-a.conf);if(!near.some(a=>a.text!==near[0].text&&a.conf>=85))add(i,+near[0].text,near[0].conf>=85?2.3:1.5)}
 });
 for(const threshold of [20,30,38]){
  const result=await recognize(ocrVerticalMontage(im,centers,font,threshold));
  const parts=ocrWords(result.tsv);
  for(let i=0;i<n;i++){
   const v=parts.filter(a=>Math.floor(a.cx/155)===i&&a.w<130&&/^\d{1,2}$/.test(a.text)&&ok(+a.text));
   if(v.length===1)add(i,+v[0].text,1);
  }
 }
 let val=centers.map((_,i)=>decide(i));
 let disputed=val.map((x,i)=>x===null||(type==='si'&&val.indexOf(x)!==val.lastIndexOf(x))?i:-1).filter(i=>i>=0);
 if(disputed.length<=8)for(const i of disputed)for(const threshold of [20,30]){
  const r=await recognize(ocrVerticalMontage(im,[centers[i]],font,threshold));
  const t=(r.text||'').trim();if(/^\d{1,2}$/.test(t)&&ok(+t))add(i,+t,1.5);
 }
 val=centers.map((_,i)=>decide(i));
 return validate(val,n)?val:type==='par'?val:null;
}
async function ocrVerticalGeometry(words,rgba,w,h,n,recognize){
 const header=ocrVerticalHeader(words);if(!header)return {};
 const rows=ocrVerticalRows(words,header,n,w,h);if(!rows)return {};
 const cols=ocrVerticalColumns(words,header,rows,w);
 const im=ocrContrast(rgba,w,h,rows.font);
 let sis=await ocrVerticalRead(im,words,cols.si,rows.font,recognize,'si');
 if(!sis){
  const recovered=await ocrCellSegments(rgba,w,h,cols.si,rows.font,recognize,'si');
  if(ocrValidSI(recovered,n))sis=recovered;
 }
 const first=await ocrVerticalRead(im,words,cols.par,rows.font,recognize,'par');
 if(ocrValidPar(first||[],n))return {sis,pars:first};
 // Normalize each cropped Par glyph independently, using the same table coordinates.
 const next=await ocrCellSegments(rgba,w,h,cols.par,rows.font,recognize);
 const combined=ocrCombinePar(first,next);
 return {sis,pars:ocrValidPar(combined,n)?combined:null,parPartial:combined};
}
// Guided mode: two tapped endpoints define each nine-hole series of cells.
// It needs no header or whole-page OCR, and can read rows or columns.
function ocrGuideSegments(points,w,h,n,target='both'){
 const types=target==='par'?['par']:target==='si'?['si']:['par','si'];
 if(points.length!==n/9*types.length*2)return null;
 const out=[];
 for(let i=0;i<points.length;i+=2){
  const a={x:points[i].x*w,y:points[i].y*h},b={x:points[i+1].x*w,y:points[i+1].y*h};
  const dx=b.x-a.x,dy=b.y-a.y,step=Math.hypot(dx,dy)/8,horizontal=Math.abs(dx)>=Math.abs(dy);
  if(step<6||step>Math.max(w,h)*.18)return null;
  const centers=Array.from({length:9},(_,j)=>({x:a.x+dx*j/8,y:a.y+dy*j/8}));
  out.push({centers,step,horizontal,type:types[(i/2)%types.length],offset:Math.floor(i/2/types.length)*9,font:step*(horizontal?.28:.37)});
 }
 return out;
}
function ocrGuideGlyph(im,p,seg,threshold){
 const x0=Math.max(0,Math.round(p.x-seg.step*(seg.horizontal?.42:.43))),x1=Math.min(im.w-1,Math.round(p.x+seg.step*(seg.horizontal?.42:.43)));
 const y0=Math.max(0,Math.round(p.y-seg.step*(seg.horizontal?.30:.42))),y1=Math.min(im.h-1,Math.round(p.y+seg.step*(seg.horizontal?.30:.42)));
 const w=x1-x0+1,h=y1-y0+1;
 if(w<3||h<3)return null;
 const labels=new Int16Array(w*h),queue=new Int32Array(w*h),components=[];
 let label=0;
 for(let sy=0;sy<h;sy++)for(let sx=0;sx<w;sx++){
  const start=sy*w+sx;
  if(labels[start]||im.diff[(y0+sy)*im.w+x0+sx]<threshold)continue;
  label++;let head=0,tail=1,minX=sx,maxX=sx,minY=sy,maxY=sy;
  labels[start]=label;queue[0]=start;
  while(head<tail){const c=queue[head++],x=c%w,y=Math.floor(c/w);
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
    const k=yy*w+xx;if(!labels[k]&&im.diff[(y0+yy)*im.w+x0+xx]>=threshold){labels[k]=label;queue[tail++]=k}
   }
  }
  const cw=maxX-minX+1,ch=maxY-minY+1,cy=(minY+maxY)/2,cx=(minX+maxX)/2;
  if(tail>=Math.max(4,seg.font*.38)&&ch>=seg.font*.28&&ch<=seg.font*1.85&&cw<=seg.font*1.8&&!(cw>ch*3)&&Math.abs(cy-h/2)<h*.42)components.push({label,minX,maxX,minY,maxY,cx,cy,area:tail,ch,cw});
 }
 if(!components.length)return null;
 components.sort((a,b)=>b.area-a.area);
 const leader=components[0];
 // Keep a neighboring second digit only if its glyph crosses the same baseline.
 let keep=components.filter(c=>c===leader||(Math.abs(c.cy-leader.cy)<=Math.max(c.ch,leader.ch)*.47&&Math.abs(c.cx-leader.cx)<=seg.font*1.2&&c.area>=leader.area*.15));
 if(seg.type==='par'&&keep.length>1)keep=keep.filter(c=>c===leader||Math.abs(c.cx-leader.cx)<leader.cw*.55);
 const left=Math.min(...keep.map(c=>c.minX)),right=Math.max(...keep.map(c=>c.maxX)),top=Math.min(...keep.map(c=>c.minY)),bottom=Math.max(...keep.map(c=>c.maxY));
 if(bottom-top+1<seg.font*.32||right-left+1>seg.font*2.25)return null;
 return {labels,w,h,keep:new Set(keep.map(c=>c.label)),left,right,top,bottom};
}
function ocrGuideMontage(im,seg,threshold,indices){
 const selected=indices||seg.centers.map((_,i)=>i),cell=155,height=100,width=cell*selected.length,pixels=new Uint8ClampedArray(width*height*4).fill(255);
 for(let i=0;i<selected.length;i++){
  const g=ocrGuideGlyph(im,seg.centers[selected[i]],seg,threshold);
  if(!g)continue;
  const glyphW=g.right-g.left+1,glyphH=g.bottom-g.top+1,scale=Math.min(48/glyphH,105/glyphW,5);
  const ow=Math.max(1,Math.round(glyphW*scale)),oh=Math.max(1,Math.round(glyphH*scale)),ox=i*cell+Math.round((cell-ow)/2),oy=Math.round((height-oh)/2);
  for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){
   const sx=g.left+Math.min(glyphW-1,Math.floor(x/scale)),sy=g.top+Math.min(glyphH-1,Math.floor(y/scale));
   if(g.keep.has(g.labels[sy*g.w+sx])){const k=((oy+y)*width+ox+x)*4;pixels[k]=pixels[k+1]=pixels[k+2]=0}
  }
 }
 return {pixels,width,height};
}
async function ocrGuideRead(rgba,w,h,seg,recognize){
 const im=ocrContrast(rgba,w,h,Math.max(7,seg.font)),valid=seg.type==='si'?x=>x>=1&&x<=18:x=>x>=3&&x<=6;
 const votes=seg.centers.map(()=>new Map());
 const add=(i,v,weight)=>{if(v!==null)votes[i].set(v,(votes[i].get(v)||0)+weight)};
 const pick=i=>{const z=[...votes[i]].sort((a,b)=>b[1]-a[1]);return z.length&&z[0][1]>=2&&(!z[1]||z[0][1]>z[1][1])?z[0][0]:null};
 for(const threshold of [18,25,34]){
  const r=await recognize(ocrGuideMontage(im,seg,threshold),threshold===18?7:11),parts=ocrWords(r.tsv);
  for(let i=0;i<9;i++){const matches=parts.filter(a=>Math.floor(a.cx/155)===i&&a.w<135&&/^\d{1,2}$/.test(a.text)&&valid(+a.text));if(matches.length===1)add(i,+matches[0].text,matches[0].conf>=90?1.25:1)}
 }
 let vals=seg.centers.map((_,i)=>pick(i));
 const disputed=vals.map((x,i)=>x===null||(seg.type==='si'&&vals.indexOf(x)!==vals.lastIndexOf(x))?i:-1).filter(i=>i>=0);
 // Re-read uncertain digits individually with a single-word recognition mode.
 for(const i of disputed)for(const threshold of [18,30]){
  const rr=await recognize(ocrGuideMontage(im,seg,threshold,[i]),threshold===18?7:10),t=(rr.text||'').trim();
  if(/^\d{1,2}$/.test(t)&&valid(+t))add(i,+t,1.5);
 }
 vals=seg.centers.map((_,i)=>pick(i));
 return vals.map((v,i)=>seg.type==='si'&&v!==null&&vals.indexOf(v)!==vals.lastIndexOf(v)?null:v);
}
// A second, cell-normalized read is independent of the original line OCR.
// Missing or conflicting values are not guessed from handicap or hole length.
function ocrKnown(values){return (values||[]).filter(v=>v!==null&&v!==undefined).length}
function ocrCombinePar(first,next){
 return next.map((v,i)=>{const a=first?.[i]??null;return a===null?v:v===null||a===v?a:null});
}
async function ocrCellSegments(rgba,w,h,centers,font,recognize,type='par'){
 const result=[];
 for(let off=0;off<centers.length;off+=9){
  const c=centers.slice(off,off+9);
  const dx=c.at(-1).x-c[0].x,dy=c.at(-1).y-c[0].y;
  const step=ocrMedian(c.slice(1).map((p,i)=>Math.hypot(p.x-c[i].x,p.y-c[i].y)));
  const seg={centers:c,step,horizontal:Math.abs(dx)>=Math.abs(dy),type,font};
  result.push(...await ocrGuideRead(rgba,w,h,seg,recognize));
 }
 return result;
}
function ocrCanvas(image){const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.putImageData(new ImageData(image.pixels,image.width,image.height),0,0);return c}
// Mobile-friendly contrast correction: each pixel is compared to its local paper background.
// Processing never sends the photo to a server.
function ocrEnhance(rgba,w,h){
 const im=ocrContrast(rgba,w,h,Math.max(8,w/95));
 const pixels=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<im.diff.length;i++){const v=255-Math.max(0,Math.min(255,(im.diff[i]-6)*7));const j=i*4;pixels[j]=pixels[j+1]=pixels[j+2]=v;pixels[j+3]=255}
 return {pixels,width:w,height:h};
}
function ocrCropView(){
 if(!ocrPhoto)return '';
 return '<div class="ocr-crop-preview"><img src="'+ocrPhoto+'" alt="Scorekarte, gewählter Ausschnitt"><span class="ocr-crop-dim" id="crop-dim-top" style="top:0;height:'+ocrCropTop+'%"></span><span class="ocr-crop-dim" id="crop-dim-bottom" style="bottom:0;height:'+(100-ocrCropBottom)+'%"></span></div><div class="ocr-crop-sliders"><label for="crop-top">Obere Kante</label><input type="range" id="crop-top" min="0" max="85" step="1" value="'+ocrCropTop+'"><label for="crop-bottom">Untere Kante</label><input type="range" id="crop-bottom" min="15" max="100" step="1" value="'+ocrCropBottom+'"></div><p class="small">Lass die ganze Breite sichtbar. Bei Par und Index nebeneinander müssen auch die Lochüberschrift und alle Lochzeilen im hellen Bereich liegen.</p>'+btn('run-crop','Ausschnitt auslesen','primary')+btn('reset-crop','Ganzes Foto verwenden','secondary');
}
function ocrCropChange(t){
 if(t.id==='crop-top')ocrCropTop=Math.min(+t.value,ocrCropBottom-15);
 else ocrCropBottom=Math.max(+t.value,ocrCropTop+15);
 t.value=t.id==='crop-top'?ocrCropTop:ocrCropBottom;
 const top=$('#crop-dim-top'),bottom=$('#crop-dim-bottom');
 if(top)top.style.height=ocrCropTop+'%';if(bottom)bottom.style.height=(100-ocrCropBottom)+'%';
}
// Convert to an ordinary PNG before handing the pixels to the OCR worker.
async function ocrPng(canvas){
 const blob=await ocrTimeout(new Promise((resolve,reject)=>{
  try{canvas.toBlob(b=>b?resolve(b):reject(Error('Das Bild konnte nicht aufbereitet werden.')), 'image/png')}catch(e){reject(e)}
 }),15000,'Bildaufbereitung dauert zu lange.');
 return blob;
}
function releaseOcrCanvas(c){if(c){c.width=1;c.height=1}}
function guideSteps(n){
 const a=[];
 for(let i=1;i<=n;i+=9)for(const type of (ocrGuideTarget==='par'?['par']:['par','si']))a.push({type,hole:i},{type,hole:i+8});
 return a;
}
function guideMessage(){
 const a=guideSteps(draftCourse.holes.length),step=a[ocrGuidePoints.length];
 return step?'Tippe auf die Zahl: '+(step.type==='par'?'Par':'Index (HCP)')+' bei Loch '+step.hole+'.':'Alle Zahlenbereiche sind markiert. Jetzt auslesen.';
}
function guideDots(){
 return ocrGuidePoints.map((p,i)=>'<span class="guide-dot '+(guideSteps(draftCourse.holes.length)[i]?.type==='par'?'guide-par':'guide-si')+'" style="left:'+(p.x*100)+'%;top:'+(p.y*100)+'%" aria-hidden="true">'+(i+1)+'</span>').join('');
}
function guideView(){
 if(!ocrPhoto||!ocrGuideOpen)return '';
 const count=guideSteps(draftCourse.holes.length).length;
 return '<section class="guide-panel" aria-label="Geführter Fotoimport"><div class="guide-heading"><strong>'+(ocrGuideTarget==='par'?'Nur Par auslesen':'Geführter Fotoimport')+'</strong><span class="pill" id="guide-count">'+ocrGuidePoints.length+' / '+count+'</span></div><p id="guide-message" class="guide-message" aria-live="polite">'+esc(guideMessage())+'</p><p class="small">Markiere jeweils die erste und letzte Zahl; nicht die Lochzahl oder die Überschrift. Wische zum Verschieben des Fotos.</p><div class="guide-zoom"><button data-action="guide-zoom" data-delta="-1" class="btn secondary smallbtn" aria-label="Foto verkleinern">−</button><span id="guide-zoom-label">'+ocrGuideZoom+'×</span><button data-action="guide-zoom" data-delta="1" class="btn secondary smallbtn" aria-label="Foto vergrössern">+</button></div><div class="guide-scroll" id="guide-scroll"><div class="guide-picture" id="guide-picture" style="width:'+(ocrGuideZoom*100)+'%"><img src="'+ocrPhoto+'" id="guide-image" draggable="false" alt="Scorekarte. Tippe die angegebene Par- oder Index-Zahl an."><div class="guide-dots" id="guide-dots">'+guideDots()+'</div></div></div><div class="guide-actions">'+btn('guide-undo','Letzte Markierung zurück','secondary smallbtn')+btn('guide-clear','Neu markieren','ghost smallbtn')+'</div><button class="btn primary" data-action="guide-read" id="guide-read" '+(ocrGuidePoints.length===count&&!ocrBusy?'':'disabled')+'>Markierte Zahlen auslesen</button><button class="btn ghost" data-action="guide-close">Markieren beenden</button></section>';
}
function paintGuide(){
 const msg=$('#guide-message'),count=$('#guide-count'),dots=$('#guide-dots'),read=$('#guide-read');
 if(msg)msg.textContent=guideMessage();if(count)count.textContent=ocrGuidePoints.length+' / '+guideSteps(draftCourse.holes.length).length;if(dots)dots.innerHTML=guideDots();
 if(read)read.disabled=ocrGuidePoints.length!==guideSteps(draftCourse.holes.length).length||ocrBusy;
}
function guideMark(e){
 if(!ocrGuideOpen||ocrBusy||ocrGuidePoints.length>=guideSteps(draftCourse.holes.length).length)return;
 const r=e.target.getBoundingClientRect();if(!r.width||!r.height)return;
 const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
 if(ocrGuidePoints.length%2){const a=ocrGuidePoints.at(-1);if(Math.hypot(a.x-x,a.y-y)<.035){toast('Die erste und letzte Zahl müssen auseinanderliegen.');return}}
 ocrGuidePoints.push({x,y});paintGuide();
}
function changeGuideZoom(delta){
 const v=$('#guide-scroll'),p=$('#guide-picture'),label=$('#guide-zoom-label');if(!v||!p)return;
 const old=ocrGuideZoom;ocrGuideZoom=Math.max(1,Math.min(4,ocrGuideZoom+delta));if(old===ocrGuideZoom)return;
 const cx=(v.scrollLeft+v.clientWidth/2)/old,cy=(v.scrollTop+v.clientHeight/2)/old;
 p.style.width=(100*ocrGuideZoom)+'%';v.scrollLeft=cx*ocrGuideZoom-v.clientWidth/2;v.scrollTop=cy*ocrGuideZoom-v.clientHeight/2;if(label)label.textContent=ocrGuideZoom+'×';
}
function guideStart(target='both'){
 if(ocrBusy)return;
 if(ocrGuideTarget!==target)ocrGuidePoints=[];
 ocrGuideTarget=target;ocrMethod='guided';ocrCropOpen=false;
 if(!ocrPhoto){render();$('#photo-file')?.click();return}
 ocrGuideOpen=true;ocrStatus='Markiere die Zahlen im Foto. Das Bild bleibt auf deinem Gerät.';render();$('#guide-message')?.scrollIntoView({block:'center',behavior:'smooth'});
}
function versionMarkup(){
 return '<button class="version-button" data-action="version-check" title="Installierte Version · auf Aktualisierung prüfen" aria-label="Version '+APP_VERSION+' – auf Aktualisierung prüfen">V'+APP_VERSION+'<span data-update-dot '+(latestAppVersion&&latestAppVersion!==APP_VERSION?'':'hidden')+'> ↑</span></button>';
}
function versionNotice(){
 return '<button class="update-notice" data-action="version-check" data-update-notice '+(latestAppVersion&&latestAppVersion!==APP_VERSION?'':'hidden')+'>Neue Version verfügbar · Jetzt aktualisieren</button>';
}
async function checkAppVersion(manual=false){
 if(!location.href||!navigator.onLine){if(manual)toast('Version '+APP_VERSION+' · offline');return}
 try{
  const url=new URL('index.html',document.baseURI);url.searchParams.set('hs-version-check',Date.now().toString());
  const res=await fetch(url,{cache:'no-store'});if(!res.ok)throw Error('Version nicht erreichbar');
  const html=await res.text(),match=html.match(/<meta\s+name="hs-score-version"\s+content="([\d.]+)"\s*\/?\s*>/i);
  if(!match)throw Error('Versionsinfo fehlt');
  latestAppVersion=match[1];const available=latestAppVersion!==APP_VERSION;
  document.querySelectorAll('[data-update-dot],[data-update-notice]').forEach(el=>el.hidden=!available);
  if(manual){
   const msg=available?'Version '+latestAppVersion+' ist verfügbar. Jetzt laden?':'Version '+APP_VERSION+' ist aktuell. App trotzdem neu laden?';
   if(confirm(msg+((screen==='courseEditor'||screen==='setup')?' Nicht gespeicherte Eingaben gehen dabei verloren.':'')+' Gespeicherte Runden und Golfplätze bleiben erhalten.')){
    try{const reg=await navigator.serviceWorker?.getRegistration();await Promise.race([reg?.update(),new Promise(r=>setTimeout(r,3000))])}catch(e){}
    const target=new URL('.',document.baseURI);target.searchParams.set('hs-reload',String(Date.now()));location.replace(target.href);
   }
  }
 }catch(e){if(manual)toast('Version '+APP_VERSION+' · Onlineprüfung nicht verfügbar.')}
}
function ocrTimeout(p,ms,message){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer))}
async function runOcr(guided=false){
 if(!ocrPhoto||ocrBusy)return;
 const marks=guided?ocrGuidePoints.map(p=>({...p})):null,target=ocrGuideTarget;
 const token=++ocrToken;ocrBusy=true;ocrGuideOpen=false;ocrCropOpen=false;ocrStatus='Fotoimport 1.5: wird vorbereitet …';render();let worker,canvas,stage='OCR-Dateien laden',expired=false;
 const progress=message=>{if(token!==ocrToken)return;ocrStatus=message;const el=$('#ocr-status');if(el)el.textContent=message};
 const check=()=>{if(token!==ocrToken)throw Error('Erkennung abgebrochen.')};
 try{
  if(!window.Tesseract)await ocrTimeout(new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='ocr/tesseract.min.js';s.onload=resolve;s.onerror=()=>reject(Error('ocr/tesseract.min.js konnte nicht geladen werden.'));document.head.append(s)}),20000,'OCR-Programm konnte nicht geladen werden.');
  const base=new URL('ocr/',document.baseURI).href;
  worker=await ocrTimeout(Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.js',langPath:base,workerBlobURL:false,gzip:true,errorHandler:err=>console.warn('OCR',err),logger:m=>{if(token===ocrToken&&stage==='OCR-Dateien laden')progress('Fotoimport 1.5: wird vorbereitet … '+Math.round((m.progress||0)*100)+' %')}}).then(w=>{if(expired||token!==ocrToken){w.terminate().catch(()=>{});throw Error('Erkennung abgebrochen.')}return w}),60000,'OCR konnte nicht gestartet werden. Bitte Internetverbindung und OCR-Dateien prüfen.');
  check();
  stage='Foto öffnen';progress('Foto wird aufbereitet …');
  const img=await ocrTimeout(new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Dieses Bildformat kann nicht geöffnet werden. Bitte JPEG oder PNG wählen.'));i.src=ocrPhoto}),20000,'Das Foto konnte nicht geöffnet werden.');
  check();
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,top=guided?0:Math.round(ih*ocrCropTop/100),bottom=guided?ih:Math.round(ih*ocrCropBottom/100),ch=Math.max(1,bottom-top);
  if(!iw||ih<1)throw Error('Das Foto ist leer.');
  const scale=Math.min(Math.max(1,1513/iw),2500/Math.max(iw,ch),Math.sqrt(3500000/(iw*ch)),2.5);
  canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(iw*scale));canvas.height=Math.max(1,Math.round(ch*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Bildspeicher nicht verfügbar. Bitte einen kleineren Ausschnitt wählen.');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,top,iw,ch,0,0,canvas.width,canvas.height);
  const w=canvas.width,h=canvas.height,rgba=ctx.getImageData(0,0,w,h).data,n=draftCourse.holes.length;
  if(guided){
   releaseOcrCanvas(canvas);canvas=null;
   const segments=ocrGuideSegments(marks,w,h,n,target);
   if(!segments)throw Error('Bitte die erste und letzte Zahl jeder Neunergruppe erneut markieren.');
   const found={par:Array(n).fill(null),si:Array(n).fill(null)};
   let segmentNo=0;
   for(const seg of segments){
    check();progress('Markierte Zahlen werden gelesen … '+(++segmentNo)+' / '+segments.length);
    const vals=await ocrGuideRead(rgba,w,h,seg,async(im,mode)=>{
     check();const c=ocrCanvas(im);let blob;
     try{blob=await ocrPng(c)}finally{releaseOcrCanvas(c)}
     await worker.setParameters({tessedit_pageseg_mode:String(mode),preserve_interword_spaces:'1',tessedit_char_whitelist:'0123456789 '});
     return (await ocrTimeout(worker.recognize(blob,{}, {text:true,tsv:true}),40000,'Zahlen konnten nicht gelesen werden.')).data;
    });
    vals.forEach((v,i)=>found[seg.type][seg.offset+i]=v);
   }
   check();
   // Indices must be unique. Uncertain values stay empty for review.
   const duplicates=new Set(found.si.filter((v,i)=>v!==null&&found.si.indexOf(v)!==i));
   found.si=found.si.map(v=>duplicates.has(v)?null:v);
   let count=0;
   draftCourse.holes=draftCourse.holes.map((hole,i)=>{
    const par=found.par[i],si=found.si[i];if(par!==null)count++;if(si!==null)count++;
    return {...hole,par:par??hole.par,si:si??hole.si};
   });
   ocrText='PAR '+found.par.map(v=>v??'?').join(' ')+(target==='par'?'':'\nHCP '+found.si.map(v=>v??'?').join(' '));
   const total=target==='par'?n:n*2;
   ocrBusy=false;ocrGuideOpen=false;ocrStatus=count+' von '+total+(target==='par'?' Par-Werten':' Zahlen')+' erkannt. '+(target==='par'?'Der Index bleibt unverändert. ':'')+'Bitte überprüfe die Scorekarte'+(count<total?' und ergänze die fehlenden Werte.':'.');
   render();$('#par-total')?.scrollIntoView({block:'center',behavior:'smooth'});return;
  }
  const raw=await ocrPng(canvas);releaseOcrCanvas(canvas);canvas=null;
  stage='Scorekarte lesen';progress('Kontrast wird verbessert …');
  const enhancedCanvas=ocrCanvas(ocrEnhance(rgba,w,h));
  let enhanced;
  try{enhanced=await ocrPng(enhancedCanvas)}finally{releaseOcrCanvas(enhancedCanvas)}
  check();
  async function read(blob,mode,digits=false){
   check();await worker.setParameters({tessedit_pageseg_mode:String(mode),preserve_interword_spaces:'1',tessedit_char_whitelist:digits?'0123456789 ':''});
   return (await ocrTimeout(worker.recognize(blob,{}, {text:true,tsv:true}),60000,'Die Texterkennung dauert zu lange. Bitte einen kleineren Ausschnitt wählen.')).data;
  }
  async function recognizeCell(im,mode=7){
   const c=ocrCanvas(im);let blob;
   try{blob=await ocrPng(c)}finally{releaseOcrCanvas(c)}
   return read(blob,mode,true);
  }
  async function geometry(data,other){
   const words=ocrWords(data.tsv);
   if(other){const more=ocrWords(other.tsv);for(const type of ['par','si'])if(!ocrLabel(words,type)&&ocrLabel(more,type))words.push(ocrLabel(more,type))}
   if(!ocrLabel(words,'si')||!ocrLabel(words,'par'))return {};
   progress('Einzelne Par- und Index-Felder werden gelesen …');
   return ocrGeometry(words,rgba,w,h,n,recognizeCell);
  }
  let pars=null,sis=null,parPartial=null,sourceText='';
  const merge=v=>{if(!pars&&v.pars)pars=v.pars;if(!sis&&v.sis)sis=v.sis;if(v.parPartial&&ocrKnown(v.parPartial)>ocrKnown(parPartial))parPartial=v.parPartial};
  progress('Par und Index werden gesucht …');
  const sharp=await read(enhanced,11);
  sourceText=sharp.text||'';
  const sharpWords=ocrWords(sharp.tsv);
  let plain=null;
  const readPlain=async()=>{if(!plain){progress('Originalfoto wird zusätzlich gelesen …');plain=await read(raw,11)}return plain};
  // A shared header signals a vertical table. Combine both OCR passes before
  // estimating the rows; raw and contrast-corrected images reveal different cells.
  if(ocrVerticalHeader(sharpWords)){
   const rawResult=await readPlain();
   progress('Loch-, Index- und Par-Spalten werden gelesen …');
   merge(await ocrVerticalGeometry([...ocrWords(rawResult.tsv),...sharpWords],rgba,w,h,n,recognizeCell));
  }else{
   merge(await geometry(sharp));
   if(!pars||!sis){
    const rawResult=await readPlain(),combined=[...ocrWords(rawResult.tsv),...sharpWords];
    if(ocrVerticalHeader(combined)){
     progress('Loch-, Index- und Par-Spalten werden gelesen …');
     merge(await ocrVerticalGeometry(combined,rgba,w,h,n,recognizeCell));
    }else merge(await geometry(rawResult,sharp));
    if(!sourceText)sourceText=rawResult.text||'';
   }
  }
  // Keep support for horizontal labels, 9-hole cards and vertical scorecards.
  if(!pars||!sis){
   progress('Tabellenzeilen werden geprüft …');
   const plain=await read(enhanced,6);
   merge(parseOcr(plain.text||'',n));sourceText=plain.text||sourceText;
   if(!pars||!sis){const original=await read(raw,6);merge(parseOcr(original.text||'',n));if(!sourceText)sourceText=original.text||''}
  }
  check();
  const parValues=pars||parPartial,parCount=ocrKnown(parValues);
  ocrText=[parCount?'PAR '+parValues.map(v=>v??'?').join(' '):'',sis?'HCP '+sis.join(' '):''].filter(Boolean).join('\n')||sourceText;
  draftCourse.holes=draftCourse.holes.map((hole,i)=>({...hole,par:parValues?.[i]??hole.par,si:sis?.[i]??hole.si}));
  ocrBusy=false;ocrCropOpen=false;
  ocrStatus=(sis?'Index vollständig erkannt. ':'Index nicht vollständig erkannt. ')+parCount+' von '+n+' Par-Werten erkannt. '+(parCount<n?'Mit «Nur Par auslesen» kannst du die Par-Werte separat nachlesen. ':'')+'Bitte kontrolliere die Werte unten.';
  render();if(sis||parCount)toast('Erkannte Werte übernommen. Bitte kontrollieren.');
 }catch(e){expired=true;console.warn('Fotoimport:',stage,e);if(token===ocrToken){ocrStatus='Fotoimport: '+(e.message||String(e)||'Unbekannter Fehler')+' Wähle bei Bedarf einen kleineren Ausschnitt.';ocrBusy=false;ocrGuideOpen=guided;ocrCropOpen=false;render()}}
 finally{releaseOcrCanvas(canvas);if(worker)await worker.terminate().catch(()=>{})}
}
function parseOcr(text,n){
 const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const numbers=s=>(s.match(/\b\d{1,3}\b/g)||[]).map(Number);
 const parRows=[],siRows=[];
 for(let i=0;i<lines.length;i++){const l=lines[i];
  const a=l.match(/(?:^|\s)(?:par)\b[:\s|]*(.*)/i),b=l.match(/(?:^|\s)(?:hcp|hdi|handicap|s\.?\s*i\.?|stroke\s*index|index|vorgabe)\b[:\s|]*(.*)/i);
  if(a){const v=numbers(a[1]).filter(x=>x>=3&&x<=6);if(v.length)parRows.push(v);if(n===18&&v.length===9&&/^[\d\s|]+$/.test(lines[i+1]||'')){const more=numbers(lines[i+1]).filter(x=>x>=3&&x<=6);if(more.length===9)parRows.push(v.concat(more))}}
  if(b){const v=numbers(b[1]).filter(x=>x>=1&&x<=18);if(v.length)siRows.push(v);if(n===18&&v.length===9&&/^[\d\s|]+$/.test(lines[i+1]||'')){const more=numbers(lines[i+1]).filter(x=>x>=1&&x<=18);if(more.length===9)siRows.push(v.concat(more))}}
 }
 function gather(rows,valid){for(const r of rows)if(r.length===n&&valid(r))return r;for(let i=0;i<rows.length;i++){let a=[];for(let j=i;j<rows.length&&a.length<n;j++){a=a.concat(rows[j]);if(a.length===n&&valid(a))return a}}return null}
 let pars=gather(parRows,r=>r.every(v=>v>=3&&v<=6)),sis=gather(siRows,r=>new Set(r).size===n);
 // Vertical cards: a row begins with its hole number. Intervening length
 // columns contain distances (>18); reject ambiguous rows with extra scores.
 const header=lines.find(l=>/\b(?:hole|loch|bahn)\b/i.test(l)&&/\bpar\b/i.test(l)&&/\b(?:hcp|handicap|si|index|vorgabe)\b/i.test(l));
 if(header){
  const order=[...header.matchAll(/\b(hole|loch|bahn|par|hcp|handicap|si|index|vorgabe)\b/gi)].map(m=>m[0].toLowerCase());
  const hi=order.findIndex(x=>['hole','loch','bahn'].includes(x)),pi=order.indexOf('par'),ii=order.findIndex(x=>['hcp','handicap','si','index','vorgabe'].includes(x));
  if(hi===0&&pi>=0&&ii>=0){
   const vert=Array(n).fill(null);let conflict=false;
   for(const line of lines.slice(lines.indexOf(header)+1)){
    if(!/^\s*[| ]*\d{1,2}\b/.test(line))continue;
    const nums=(line.match(/\b\d{1,4}\b/g)||[]).map(Number);
    const relevant=nums.filter(x=>x>=1&&x<=18);
    if(relevant.length!==3||nums[0]!==relevant[0])continue;
    const hole=relevant[hi],p=relevant[pi],si=relevant[ii];
    if(hole<1||hole>n||p<3||p>6||si<1||si>18)continue;
    if(vert[hole-1]&&(vert[hole-1].p!==p||vert[hole-1].s!==si)){conflict=true;continue}
    vert[hole-1]={p,s:si};
   }
   if(!conflict&&vert.every(Boolean)&&new Set(vert.map(x=>x.s)).size===n){if(!pars)pars=vert.map(x=>x.p);if(!sis)sis=vert.map(x=>x.s)}
  }
 }
 return {pars,sis};
}
function applyOcr(manual=true){if(manual)ocrText=$('#ocr-text')?.value??ocrText;let n=draftCourse.holes.length;let {pars,sis}=parseOcr(ocrText,n);if(!pars&&!sis){const alt=parseOcr(ocrText,n===18?9:18);if(alt.pars&&alt.sis){ocrStatus='Erkennung passt zu '+(n===18?9:18)+' Löchern. Bitte wähle die richtige Lochanzahl und klicke erneut auf Übernehmen.';render();return}ocrStatus='Keine eindeutigen Par- oder HCP-Zeilen erkannt. Korrigiere den Text (z. B. „PAR 4 3 5 …“ und „HCP 1 7 3 …“) oder trage die Werte unten von Hand ein.';render();return}draftCourse.holes=draftCourse.holes.map((h,i)=>({...h,par:pars?pars[i]:h.par,si:sis?sis[i]:h.si}));ocrStatus=(pars&&sis?'Par und HCP erkannt.':pars?'Par erkannt. HCP bitte ergänzen.':'HCP erkannt. Par bitte ergänzen.')+' Bitte alle Werte unten mit der Scorekarte vergleichen und korrigieren.';render();toast('Erkannte Werte übernommen. Bitte kontrollieren.')}
function validImportedRound(r){return r&&typeof r.id==='string'&&typeof r.date==='string'&&r.course&&Array.isArray(r.course.holes)&&typeof r.course.name==='string'&&typeof r.course.tee==='string'&&!validateCourse(r.course)&&Array.isArray(r.players)&&r.players.length>=1&&r.players.length<=4&&r.players.every(p=>typeof p.name==='string'&&Number.isFinite(p.hcp)&&Number.isInteger(p.ph))&&Array.isArray(r.scores)&&r.scores.length===r.players.length&&r.scores.every(row=>Array.isArray(row)&&row.length===r.course.holes.length&&row.every(s=>s===null||s==='X'||Number.isInteger(s)&&s>=1&&s<=99))}
async function importBackup(file){try{const v=JSON.parse(await file.text());if(!v||!Array.isArray(v.courses)||!Array.isArray(v.rounds)||v.courses.some(c=>!c||typeof c.id!=='string'||typeof c.name!=='string'||typeof c.tee!=='string'||!Array.isArray(c.holes)||validateCourse(c))||v.rounds.some(r=>!validImportedRound(r)))throw Error('invalid');let c=0,r=0;for(const x of v.courses)if(!state.courses.some(y=>y.id===x.id)){state.courses.push(x);c++}for(const x of v.rounds)if(!state.rounds.some(y=>y.id===x.id)){state.rounds.push(x);r++}save();render();toast(c+' Plätze und '+r+' Runden importiert')}catch(e){toast('Ungültige Sicherungsdatei. Es wurden keine Daten importiert.')}}
document.addEventListener('input',e=>{const t=e.target,d=t.dataset;if(d.course&&draftCourse)draftCourse[d.course]=t.value;if(d.hole!==undefined&&draftCourse){draftCourse.holes[+d.hole][d.prop]=t.value;refreshPar()}if(d.player!==undefined&&setup)setup.players[+d.player][d.prop]=t.value;if(d.setup&&setup)setup[d.setup]=t.value;if(t.id==='ocr-text')ocrText=t.value;if(t.id==='crop-top'||t.id==='crop-bottom')ocrCropChange(t);if(t.id==='archive-search'){archiveSearch=t.value;const q=archiveSearch.toLowerCase().trim(),rs=state.rounds.slice().sort(dateSort).filter(r=>!q||(r.course.name+' '+r.players.map(p=>p.name).join(' ')+' '+fmtDate(r.date)).toLowerCase().includes(q));$('#round-list').innerHTML=rs.length?'<div class="list">'+rs.map(roundRow).join('')+'</div>':empty('Keine Runden gefunden','Passe die Suche an.',btn('clear-search','Suche löschen','secondary'),'list')}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='photo-file'&&t.files[0])loadImage(t.files[0]);if(t.id==='backup-file'&&t.files[0])importBackup(t.files[0]);if(t.id==='round-course'&&setup){setup.courseId=t.value;render()}});
document.addEventListener('click',e=>{if(e.target.id==='guide-image'){guideMark(e);return}const b=e.target.closest('[data-action]');if(!b||b.disabled)return;let a=b.dataset.action,d=b.dataset;switch(a){
case'home':case'courses':case'archive':case'backup':screenTo(a);break;
case'add-course':openCourse(null);break;
case'edit-course':openCourse(course(d.id));break;
case'hole-count':{const n=+d.count;draftCourse.holes=blankHoles(n).map((h,i)=>draftCourse.holes[i]||h);ocrGuidePoints=[];render();break}
case'manual':case'photo':courseMode=a;render();break;
case'save-course':saveCourse();break;
case'delete-course':if(confirm('Diesen Platz löschen? Gespeicherte Runden bleiben erhalten.')){state.courses=state.courses.filter(c=>c.id!==draftCourse.id);save();screenTo('courses');toast('Golfplatz gelöscht')}break;
case'new-round':openSetup();break;
case'new-round-course':openSetup(d.id);break;
case'player-count':setup.count=+d.count;render();break;
case'start-round':startRound();break;
case'continue-active':openRound(active());break;
case'continue-round':case'show-round':openRound(state.rounds.find(r=>r.id===d.id));break;
case'go-hole':changeHole(+d.index);break;
case'prev-hole':changeHole(holeIndex-1);break;
case'next-hole':changeHole(holeIndex+1);break;
case'tap-score':{const r=round(),p=+d.playerIndex,s=r.scores[p][holeIndex];if(s===null)setScore(p,r.course.holes[holeIndex].par);else openScoreDialog(p);break}
case'close-score-dialog':$('#score-dialog')?.close();break;
case'save-direct-score':{const v=Number($('#score-other')?.value);if(!Number.isInteger(v)||v<1||v>99){$('#score-direct-error').textContent='Bitte eine ganze Zahl zwischen 1 und 99 eingeben.';break}setScore(+d.playerIndex,v);break}
case'score':setScore(+d.playerIndex,d.value==='X'?'X':+d.value);break;
case'clear-score':setScore(+d.playerIndex,null);break;
case'adjust-score':{const r=round(),s=r.scores[+d.playerIndex][holeIndex],base=typeof s==='number'?s:r.course.holes[holeIndex].par;setScore(+d.playerIndex,Math.min(99,Math.max(1,base+(+d.delta))));break}
case'show-summary':screenTo('result');break;
case'back-to-play':screenTo('play');break;
case'finish-round':finish();break;
case'reopen-round':{const r=round();r.finished=false;r.updated=Date.now();state.activeId=r.id;save();screenTo('play');break}
case'delete-round':if(confirm('Diese Runde endgültig löschen?')){state.rounds=state.rounds.filter(r=>r.id!==currentId);if(state.activeId===currentId)state.activeId=null;save();screenTo('archive');toast('Runde gelöscht')}break;
case'print':window.print();break;
case'export-csv':csv();break;
case'export-backup':download('Harrys_Golf_Sicherung_'+today()+'.json',JSON.stringify({...state,version:1},null,2),'application/json');toast('Sicherungsdatei erstellt');break;
case'choose-backup':$('#backup-file').click();break;
case'clear-search':archiveSearch='';render();break;
case'toggle-crop':if(!ocrBusy){ocrCropOpen=!ocrCropOpen;render()}break;
case'reset-crop':if(!ocrBusy){ocrCropTop=0;ocrCropBottom=100;runOcr()}break;
case'guide-start':guideStart('both');break;
case'guide-par':guideStart('par');break;
case'guide-undo':ocrGuidePoints.pop();paintGuide();break;
case'guide-clear':ocrGuidePoints=[];paintGuide();break;
case'guide-close':ocrGuideOpen=false;render();break;
case'guide-zoom':changeGuideZoom(+d.delta);break;
case'guide-read':runOcr(true);break;
case'version-check':checkAppVersion(true);break;
case'run-crop':case'run-ocr':ocrMethod='auto';runOcr();break;
case'parse-ocr':applyOcr();break;
}});
render();
if(location.href){setTimeout(()=>checkAppVersion(false),1000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkAppVersion(false)})}
