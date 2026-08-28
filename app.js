
const S={view:'home',matches:[],live:[],loading:true,error:'',configured:null,favs:new Set(JSON.parse(localStorage.getItem('predictorFavs')||'[]')),filter:'all',selected:null,analysis:null,analysisLoading:false,analysisTab:'goals'};

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtTime=m=>m.live?`${m.elapsed||0}'`:m.time;
const isLive=m=>['1H','HT','2H','ET','BT','P','SUSP','INT'].includes(m.status);
const statusLabel=()=>S.loading?'KAPCSOLÓDÁS…':S.error?'API HIBA':S.configured?'VALÓDI API ADAT':'NINCS API KULCS';
const statusClass=()=>S.error?'err':S.configured?'live':'';

function persistFavs(){localStorage.setItem('predictorFavs',JSON.stringify([...S.favs]))}
function toggleFav(id){S.favs.has(id)?S.favs.delete(id):S.favs.add(id);persistFavs();render()}
function teamBadge(m,side){const logo=side==='home'?m.homeLogo:m.awayLogo;const name=side==='home'?m.home:m.away;return `<div class="badge">${logo?`<img src="${esc(logo)}" alt="">`:`<span class="badgeFallback">${esc(name.slice(0,2).toUpperCase())}</span>`}</div>`}
function matchRow(m){return `<div class="matchrow" data-open="${m.id}">
  <div><div class="time ${m.live?'liveTxt':''}">${esc(fmtTime(m))}</div><div class="miniLeague">${esc((m.league||'').slice(0,13))}</div></div>
  <div class="names"><div>${esc(m.home)}</div><div>${esc(m.away)}</div></div>
  <button class="fav ${S.favs.has(m.id)?'on':''}" data-fav="${m.id}">${S.favs.has(m.id)?'★':'☆'}</button>
</div>`}
function marketCard(k,v,p){return `<div class="market"><div class="k">${k}</div><div class="v">${v}</div><div class="p">${p}</div></div>`}
function hero(m){if(!m)return `<div class="card empty"><strong>Nincs több aktuális mai meccs.</strong>A befejezett mérkőzéseket a Predictor automatikusan elrejti.</div>`;
return `<section class="hero" data-open="${m.id}">
 <div class="heroTop"><span class="league">${esc(m.league)}</span><span>${m.live?`ÉLŐ · ${m.elapsed||0}'`:`Ma ${esc(m.time)}`}</span></div>
 <div class="teams">
   <div class="team">${teamBadge(m,'home')}<div class="teamName">${esc(m.home)}</div></div>
   <div class="vs">VS</div>
   <div class="team">${teamBadge(m,'away')}<div class="teamName">${esc(m.away)}</div></div>
 </div>
 <div class="marketgrid">
   ${marketCard('GÓLOK','O2.5','SAJÁT MODELL')}
   ${marketCard('SZÖGLET','O9.5','ELEMZÉS')}
   ${marketCard('LAPOK','O4.5','ELEMZÉS')}
 </div>
</section>`}
function header(){return `<header class="topbar">
 <div class="brandrow"><div class="brand"><div class="logo">P</div><div><h1>Predictor Pro</h1><small>FOOTBALL ANALYTICS</small></div></div><div class="actions"><button class="iconbtn" id="refresh">↻</button><button class="iconbtn">◉</button></div></div>
 <div class="statusbar"><span class="statuspill ${statusClass()}">● ${statusLabel()}</span><button class="refreshbtn" id="refresh2">FRISSÍTÉS</button></div>
</header>`}
function home(){
 const data=S.matches;
 return `${header()}
 ${S.loading?`<div class="skeleton"></div><div class="skeleton"></div>`:hero(data[0])}
 <section class="section">
  <div class="sectionTitle"><h2>AKTUÁLIS MECCSEK</h2><button data-view="matches">ÖSSZES</button></div>
  <div class="chips"><button class="chip ${S.filter==='all'?'active':''}" data-filter="all">Összes</button><button class="chip ${S.filter==='live'?'active':''}" data-filter="live">Élő</button><button class="chip ${S.filter==='fav'?'active':''}" data-filter="fav">Kedvencek</button></div>
  <div class="card matchlist">${renderList(data.slice(1,9))}</div>
 </section>
 <section class="section"><div class="sectionTitle"><h2>TOP TIPPEK</h2><button data-view="tips">MIND</button></div>
 <div class="card tipcard"><div class="tiphead"><div><div class="tiptitle">Saját Predictor modell</div><div class="sub">Gólmodellek már aktívak · szöglet/lap elemzés meccsenként</div></div><div class="score">PRO</div></div>
 <div class="tipmeta"><div class="metric"><span>GÓL</span><strong>Poisson</strong></div><div class="metric"><span>VALUE</span><strong>EV%</strong></div><div class="metric"><span>ADAT</span><strong>LIVE</strong></div></div></div></section>
 ${S.error?`<section class="section notice">${esc(S.error)}<br>A Predictor nem tölt be régi demo meccseket hiba esetén.</section>`:''}
 `}
function renderList(arr){if(S.loading)return `<div class="empty">Meccsek betöltése…</div>`;let a=arr;if(S.filter==='live')a=a.filter(isLive);if(S.filter==='fav')a=a.filter(m=>S.favs.has(m.id));return a.length?a.map(matchRow).join(''):`<div class="empty"><strong>Nincs találat.</strong>Ebben a nézetben most nincs aktuális meccs.</div>`}
function matchesView(){
 return `${header()}<section class="section"><div class="sectionTitle"><h2>MAI AKTUÁLIS MECCSEK · ${S.matches.length}</h2></div><div class="chips">
 <button class="chip ${S.filter==='all'?'active':''}" data-filter="all">Összes</button><button class="chip ${S.filter==='live'?'active':''}" data-filter="live">Élő</button><button class="chip ${S.filter==='fav'?'active':''}" data-filter="fav">Kedvencek</button></div>
 <div class="card matchlist">${renderList(S.matches)}</div></section>`}
function liveView(){return `${header()}<section class="section"><div class="sectionTitle"><h2>ÉLŐ MECCSEK · ${S.live.length}</h2></div><div class="card matchlist">${S.live.length?S.live.map(matchRow).join(''):`<div class="empty"><strong>Nincs élő meccs.</strong>Amint indul mérkőzés, itt jelenik meg.</div>`}</div></section>`}
function favView(){const a=S.matches.filter(m=>S.favs.has(m.id));return `${header()}<section class="section"><div class="sectionTitle"><h2>KEDVENCEK · ${a.length}</h2></div><div class="card matchlist">${a.length?a.map(matchRow).join(''):`<div class="empty"><strong>Még nincs kedvenc.</strong>A csillaggal elmentheted a meccseket.</div>`}</div></section>`}
function tipsView(){
 return `${header()}<section class="section"><div class="sectionTitle"><h2>TOP TIPPEK</h2></div>
 <div class="card panel"><h3>Value-alapú rangsor</h3><div class="sub">A pontos százalékok és value csak a kiválasztott meccs elemzése után készülnek el.</div>
 <div class="notice" style="margin-top:14px">A Predictor valószínűséget becsül, nem garantál fogadási eredményt. Az oddsokat és a modell százalékát külön kezeli.</div></div></section>`}

function modelBox(label,value,pct){return `<div class="modelBox"><div class="label">${label}</div><div class="value">${value}</div>${pct!=null?`<div class="bar"><i style="width:${Math.max(0,Math.min(100,pct))}%"></i></div>`:''}</div>`}
function analysisView(){
 const m=S.selected;if(!m)return home();
 const a=S.analysis;
 return `${header()}<section class="section hero">
  <div class="heroTop"><span class="league">${esc(m.league)}</span><span>${m.live?`ÉLŐ · ${m.elapsed||0}'`:`${esc(m.time)}`}</span></div>
  <div class="teams"><div class="team">${teamBadge(m,'home')}<div class="teamName">${esc(m.home)}</div></div><div class="vs">VS</div><div class="team">${teamBadge(m,'away')}<div class="teamName">${esc(m.away)}</div></div></div>
 </section>
 <div class="tabs"><button class="tab ${S.analysisTab==='goals'?'active':''}" data-atab="goals">⚽ GÓLOK</button><button class="tab ${S.analysisTab==='corners'?'active':''}" data-atab="corners">🚩 SZÖGLET</button><button class="tab ${S.analysisTab==='cards'?'active':''}" data-atab="cards">🟨 LAPOK</button></div>
 ${S.analysisLoading?`<div class="skeleton"></div><div class="skeleton"></div>`:analysisPanel(a)}
 `}
function analysisPanel(a){
 if(!a)return `<div class="card empty"><strong>Nincs elemzés.</strong>Nyomj a frissítésre.</div>`;
 if(S.analysisTab==='goals'){
   const g=a.goalModel;
   if(!g)return `<div class="card empty">Ehhez a meccshez nincs elegendő adat a gólmodellhez.</div>`;
   return `<div class="card panel"><h3>Saját gólmodell</h3><div class="sub">Poisson + csapaterősség + hazai/idegenbeli forma</div>
   <div class="modelGrid">
    ${modelBox('Várható gól',`${g.lambdaHome.toFixed(2)} – ${g.lambdaAway.toFixed(2)}`)}
    ${modelBox('Over 1.5',`${g.over15.toFixed(0)}%`,g.over15)}
    ${modelBox('Over 2.5',`${g.over25.toFixed(0)}%`,g.over25)}
    ${modelBox('Over 3.5',`${g.over35.toFixed(0)}%`,g.over35)}
    ${modelBox('BTTS – Igen',`${g.btts.toFixed(0)}%`,g.btts)}
    ${modelBox('Legvalószínűbb',g.mostLikelyScore)}
   </div>
   ${a.goalValue?`<div class="notice" style="margin-top:14px">Value jelzés: ${esc(a.goalValue.label)} · EV ${a.goalValue.ev.toFixed(1)}%</div>`:''}
   </div>`;
 }
 const x=S.analysisTab==='corners'?a.cornerInfo:a.cardInfo;
 return `<div class="card panel"><h3>${S.analysisTab==='corners'?'Szöglet':'Lap'} elemzés</h3>
 <div class="sub">API-piac + meccs kontextus, lekérés csak igény szerint az API-limit védelméért.</div>
 <div class="modelGrid">${modelBox('Kiemelt piac',esc(x?.market||'Nincs adat'))}${modelBox('Odds',esc(x?.odds||'—'))}${modelBox('Implied',x?.implied?`${x.implied.toFixed(0)}%`:'—',x?.implied||null)}${modelBox('Forrás',esc(x?.source||'API'))}</div>
 <div class="notice" style="margin-top:14px">A szöglet- és lapmodell következő verzióban saját utolsó 5/10 meccses statisztikai mintát is kap. A jelenlegi verzió nem talál ki nem létező százalékokat.</div></div>`;
}

function nav(){return `<nav class="bottomnav">
 <button class="navbtn ${S.view==='home'?'active':''}" data-view="home"><b>⌂</b>Kezdőlap</button>
 <button class="navbtn ${S.view==='matches'?'active':''}" data-view="matches"><b>▦</b>Meccsek</button>
 <button class="navbtn ${S.view==='live'?'active':''}" data-view="live"><b>◉</b>Élő</button>
 <button class="navbtn ${S.view==='tips'?'active':''}" data-view="tips"><b>◎</b>Tippek</button>
 <button class="navbtn ${S.view==='fav'?'active':''}" data-view="fav"><b>☆</b>Kedvencek</button>
 </nav>`}
function render(){
 let body=S.view==='home'?home():S.view==='matches'?matchesView():S.view==='live'?liveView():S.view==='tips'?tipsView():S.view==='fav'?favView():analysisView();
 $('#app').innerHTML=`<main class="shell">${body}</main>${nav()}`;bind();
}
function bind(){
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{S.view=b.dataset.view;S.selected=null;render();if(S.view==='live')loadLive()});
 document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{S.filter=b.dataset.filter;render()});
 document.querySelectorAll('[data-fav]').forEach(b=>b.onclick=e=>{e.stopPropagation();toggleFav(Number(b.dataset.fav))});
 document.querySelectorAll('[data-open]').forEach(el=>el.onclick=e=>{if(e.target.closest('[data-fav]'))return;openMatch(Number(el.dataset.open))});
 document.querySelectorAll('[data-atab]').forEach(b=>b.onclick=()=>{S.analysisTab=b.dataset.atab;render()});
 const r=$('#refresh'),r2=$('#refresh2');if(r)r.onclick=loadMatches;if(r2)r2.onclick=loadMatches;
}
async function api(path){
 const r=await fetch(path,{cache:'no-store',headers:{'cache-control':'no-cache'}});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.error||`HTTP ${r.status}`);
 return d;
}
async function loadMatches(){
 S.loading=true;S.error='';render();
 try{
   const st=await api('/api/status');S.configured=!!st.configured;
   if(!S.configured){S.matches=[];S.error='Az API_FOOTBALL_KEY nincs beállítva a szerveren.';return}
   const d=await api('/api/matches/current');
   S.matches=(d.matches||[]);
 }catch(e){S.error=e.message;/* fontos: NINCS demo fallback */}
 finally{S.loading=false;render()}
}
async function loadLive(){try{const d=await api('/api/matches/live');S.live=d.matches||[];render()}catch(e){S.error=e.message;render()}}
async function openMatch(id){
 const m=S.matches.find(x=>x.id===id)||S.live.find(x=>x.id===id);if(!m)return;
 S.selected=m;S.view='analysis';S.analysis=null;S.analysisLoading=true;S.analysisTab='goals';render();
 try{S.analysis=await api(`/api/match/${id}/analysis`)}catch(e){S.error=e.message}
 finally{S.analysisLoading=false;render()}
}
render();loadMatches();
