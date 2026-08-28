const demoMatches = [
  {id:1,league:'Spanyolország · La Liga',time:'21:00',home:'Real Madrid',away:'Barcelona',homeShort:'RMA',awayShort:'FCB',odds:[1.95,3.70,3.45],goals:{line:'2.5 felett',p:62,odd:1.62},corners:{line:'9.5 felett',p:58,odd:1.84},cards:{line:'4.5 felett',p:56,odd:1.70},formH:['W','W','D','W','L'],formA:['W','W','W','D','W'],stats:{goals:'2.2 / 1.8',corners:'6.4 / 5.8',cards:'2.4 / 2.6'},demo:true},
  {id:2,league:'Anglia · Premier League',time:'18:30',home:'Arsenal',away:'Chelsea',homeShort:'ARS',awayShort:'CHE',odds:[1.72,4.10,4.80],goals:{line:'2.5 felett',p:66,odd:1.68},corners:{line:'8.5 felett',p:64,odd:1.76},cards:{line:'3.5 felett',p:61,odd:1.80},formH:['W','W','W','D','W'],formA:['W','D','L','W','W'],stats:{goals:'2.4 / 1.7',corners:'6.8 / 4.9',cards:'1.9 / 2.3'},demo:true},
  {id:3,league:'Olaszország · Serie A',time:'19:00',home:'Inter',away:'AC Milan',homeShort:'INT',awayShort:'MIL',odds:[1.80,3.60,4.50],goals:{line:'2.5 felett',p:57,odd:1.92},corners:{line:'9.5 alatt',p:63,odd:1.74},cards:{line:'5.5 felett',p:60,odd:1.85},formH:['W','W','D','W','W'],formA:['W','L','W','D','W'],stats:{goals:'2.0 / 1.6',corners:'5.9 / 5.4',cards:'2.7 / 2.9'},demo:true}
];
let matches = structuredClone(demoMatches);
let apiMode = 'loading';
let favorites = JSON.parse(localStorage.getItem('predictor-favs')||'[]');
let currentView = 'overview';
const main = document.getElementById('mainContent');
const modal = document.getElementById('modal');
const modalBody = document.getElementById('modalBody');
const drawer = document.getElementById('drawer');

const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
function initials(name){return String(name||'').split(/\s+/).map(x=>x[0]).join('').slice(0,3).toUpperCase()}
function apiToUi(m){return {...m,homeShort:initials(m.home),awayShort:initials(m.away),odds:[0,0,0],goals:{line:'Elemzés',p:0,odd:0},corners:{line:'Elemzés',p:0,odd:0},cards:{line:'Elemzés',p:0,odd:0},formH:[],formA:[],stats:{goals:'—',corners:'—',cards:'—'},demo:false}}
function sourceBadge(){return apiMode==='live'?'<span class="api-badge live">● VALÓDI API ADAT</span>':apiMode==='error'?'<span class="api-badge">API HIBA</span>':apiMode==='demo'?'<span class="api-badge">DEMO MÓD</span>':'<span class="api-badge">KAPCSOLÓDÁS…</span>'}
function formClass(x){return x==='W'?'w':x==='D'?'d':'l'}
function marketCard(label,icon,obj,color,matchId,type,isDemo){const p=isDemo?`${obj.p}%`:'API';const odd=isDemo&&obj.odd?obj.odd.toFixed(2):'Részletek';return `<div class="market" data-market="${type}" data-id="${matchId}"><div class="market-title">${icon} ${label}</div><div class="market-line">${esc(obj.line)}</div><div class="prob ${color}">${p}</div><div class="progress"><span style="width:${isDemo?obj.p:35}%"></span></div><div class="odds">${odd}</div></div>`}
function logoOrBadge(url,short){return url?`<img class="team-logo" src="${esc(url)}" alt="">`:`<div class="team-badge">${esc(short)}</div>`}
function matchRow(m){const active=favorites.includes(m.id)?'active':'';const score=m.live?`<span class="live-score">${m.score.home ?? 0}–${m.score.away ?? 0}</span>`:'';return `<div class="match-item" data-open="${m.id}"><div><strong>${esc(m.time)}</strong><div class="muted" style="font-size:11px">${esc((m.league.split('·')[1]||m.league).trim())}</div></div><div class="mini-teams">${score}${esc(m.home)}<br>${esc(m.away)}</div><div class="odds-box">${m.demo?m.odds[0].toFixed(2):'›'}</div><button class="fav ${active}" data-fav="${m.id}">☆</button></div>`}
function overview(){const m=matches[0];if(!m)return `<section class="card section"><h2>${apiMode==='loading'?'Aktuális meccsek betöltése…':apiMode==='error'?'Az API átmenetileg nem elérhető.':'Nincs több aktuális mai meccs.'}</h2>${sourceBadge()}${apiError?`<p class="muted">${esc(apiError)}</p>`:''}</section>`;return `<div class="source-line">${sourceBadge()}</div><section class="section hero"><div class="league-row"><div class="league">🌍 ${esc(m.league)}</div><div class="muted">${m.live?'ÉLŐ':'Ma '+esc(m.time)}</div></div><div class="teams"><div class="team">${logoOrBadge(m.homeLogo,m.homeShort)}<div class="team-name">${esc(m.home)}</div></div><div class="vs">${m.live?`${m.score.home ?? 0}:${m.score.away ?? 0}`:'VS'}</div><div class="team">${logoOrBadge(m.awayLogo,m.awayShort)}<div class="team-name">${esc(m.away)}</div></div></div><div class="market-grid">${marketCard('Gólok','⚽',m.goals,'green',m.id,'goals',m.demo)}${marketCard('Szögletek','⚑',m.corners,'orange',m.id,'corners',m.demo)}${marketCard('Lapok','▰',m.cards,'yellow',m.id,'cards',m.demo)}</div></section>
<section class="card"><div class="card-title">▥ FORMA / ADATFORRÁS</div>${m.demo?`<div class="form-row"><div><div class="form-list">${m.formH.map(x=>`<span class="form-pill ${formClass(x)}">${x}</span>`).join('')}</div><div style="text-align:center;margin-top:8px;font-weight:800">${esc(m.home)}</div></div><div class="muted">VS</div><div><div class="form-list">${m.formA.map(x=>`<span class="form-pill ${formClass(x)}">${x}</span>`).join('')}</div><div style="text-align:center;margin-top:8px;font-weight:800">${esc(m.away)}</div></div></div>`:`<p class="muted">A napi meccsek közvetlenül az API-FOOTBALL-ból érkeznek. Koppints valamelyik piacra a predikció és az elérhető oddsok lekéréséhez.</p>`}</section>
<section class="card"><div class="card-head"><div class="card-title">▣ MAI MECCSEK</div><button class="ghost-btn" data-view="matches">ÖSSZES</button></div><div class="match-list">${matches.slice(1,8).map(matchRow).join('')}</div></section>`}
function matchesView(){return `<section class="section"><div class="source-line">${sourceBadge()}</div><div class="card"><div class="card-title">MAI MECCSEK · ${matches.length}</div><div class="match-list">${matches.map(matchRow).join('')}</div></div></section>`}
function tipsView(){if(apiMode==='live')return `<section class="section card"><div class="card-title">TOP TIPPEK</div><h2>Meccsenkénti API elemzés</h2><p class="muted">A predikció és az odds külön lekérésre kerül, hogy ne fogyasszuk feleslegesen az API-kvótát. Nyiss meg egy meccset vagy piacot.</p><div class="match-list">${matches.slice(0,12).map(matchRow).join('')}</div></section>`;const tips=matches.flatMap(m=>[['Gólok',m.goals],['Szögletek',m.corners],['Lapok',m.cards]].map(([name,o])=>({m,name,...o}))).sort((a,b)=>b.p-a.p).slice(0,8);return `<section class="section card"><div class="card-title">TOP TIPPEK · DEMO MODELL</div><div class="match-list">${tips.map(t=>`<div class="match-item"><div><strong>${t.p}%</strong><div class="muted" style="font-size:11px">${t.name}</div></div><div><strong>${esc(t.m.home)} – ${esc(t.m.away)}</strong><div class="muted">${esc(t.line)}</div></div><div class="odds-box">${t.odd.toFixed(2)}</div><button class="primary-btn" data-market="${t.name==='Gólok'?'goals':t.name==='Szögletek'?'corners':'cards'}" data-id="${t.m.id}">Nézd</button></div>`).join('')}</div></section>`}
function favoriteView(){const favs=matches.filter(m=>favorites.includes(m.id));return `<section class="section card"><div class="card-title">KEDVENC MECCSEK</div>${favs.length?`<div class="match-list">${favs.map(matchRow).join('')}</div>`:`<div class="empty">Még nincs kedvenc meccsed.</div>`}</section>`}
function analysisView(){return `<section class="section card"><div class="card-title">API + ELEMZÉSI RÉTEG</div><h2>API-FOOTBALL v3</h2><p class="muted">A backend a napi fixture-öket, élő meccseket, predikciót és oddsokat kéri le. A kulcs szerveroldalon marad, ezért nem látszik a böngészőben.</p><div class="detail-grid"><div class="detail-box"><div class="muted">Adat mód</div><strong>${apiMode==='live'?'VALÓDI API':'DEMO FALLBACK'}</strong></div><div class="detail-box"><div class="muted">Időzóna</div><strong>Europe/Bucharest</strong></div><div class="detail-box"><div class="muted">Élő frissítés</div><strong>15 mp cache</strong></div><div class="detail-box"><div class="muted">API kulcs</div><strong>${apiMode==='live'?'BEÁLLÍTVA':'HIÁNYZIK'}</strong></div></div></section>`}
function generic(title,text){return `<section class="section card"><div class="card-title">${title}</div><h2>${title}</h2><p class="muted">${text}</p></section>`}
async function liveView(){main.innerHTML=`<section class="section card"><div class="card-title">ÉLŐ</div><p class="muted">Élő meccsek betöltése…</p></section>`;try{const r=await fetch('/api/live');if(!r.ok)throw new Error();const d=await r.json();const live=d.matches.map(apiToUi);main.innerHTML=`<section class="section card"><div class="card-title">● ÉLŐ MECCSEK · ${live.length}</div>${live.length?`<div class="match-list">${live.map(matchRow).join('')}</div>`:'<div class="empty">Jelenleg nincs élő meccs az adatforrásban.</div>'}</section>`;bindDynamic()}catch{main.innerHTML=generic('ÉLŐ','Az élő API csak beállított API_FOOTBALL_KEY mellett működik.') }}
function render(view){currentView=view;document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===view));document.querySelectorAll('.tab').forEach(el=>el.classList.toggle('active',el.dataset.view===view));if(view==='overview')main.innerHTML=overview();else if(view==='matches')main.innerHTML=matchesView();else if(view==='tips')main.innerHTML=tipsView();else if(view==='favorites')main.innerHTML=favoriteView();else if(view==='analysis')main.innerHTML=analysisView();else if(view==='live'){liveView();return}else if(view==='strategies')main.innerHTML=generic('STRATÉGIÁK','Bankroll-kezelési sablonok, value bet és kombinációs stratégiák helye.');else main.innerHTML=generic('BEÁLLÍTÁSOK','API állapot, értesítések, ligák és piacok személyre szabása.');bindDynamic()}
function bindDynamic(){document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>render(b.dataset.view));document.querySelectorAll('[data-fav]').forEach(b=>b.onclick=e=>{e.stopPropagation();const id=Number(b.dataset.fav);favorites=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];localStorage.setItem('predictor-favs',JSON.stringify(favorites));showToast(favorites.includes(id)?'Hozzáadva a kedvencekhez':'Eltávolítva');render(currentView)});document.querySelectorAll('[data-market]').forEach(b=>b.onclick=()=>openMarket(Number(b.dataset.id),b.dataset.market));document.querySelectorAll('[data-open]').forEach(row=>row.onclick=e=>{if(e.target.closest('[data-fav]'))return;openMarket(Number(row.dataset.open),'goals')})}
function fmtValues(m){if(!m?.values?.length)return 'Nincs elérhető odds';return m.values.slice(0,8).map(v=>`<span class="odd-pill">${esc(v.value)} <b>${v.odd.toFixed(2)}</b></span>`).join('')}
function metric(label,value,sub=''){
  return `<div class="detail-box"><div class="muted">${esc(label)}</div><strong>${esc(value)}</strong>${sub?`<div class="muted small">${esc(sub)}</div>`:''}</div>`;
}
function goalMarketRows(model){
  return (model.markets||[]).map(x=>{
    const v=x.value||{};
    const odd=v.odd?` @ ${v.odd.toFixed(2)}`:'';
    const value=v.isValue?`<span class="value-tag">VALUE +${v.ev.toFixed(1)}%</span>`:'';
    return `<div class="goal-row"><div><strong>${esc(x.label)}</strong>${odd}<div class="muted small">Modell valószínűség</div></div><div class="goal-prob">${x.probability}% ${value}</div></div>`;
  }).join('');
}
async function openMarket(id,type){
  const m=matches.find(x=>x.id===id);if(!m)return;
  modal.classList.add('open');modal.setAttribute('aria-hidden','false');
  if(m.demo){
    const o=m[type];
    modalBody.innerHTML=`<div class="signal">● DEMO JELZÉS</div><h2>${esc(m.home)} – ${esc(m.away)}</h2><div class="detail-grid"><div class="detail-box"><div class="muted">Piac</div><strong>${esc(o.line)}</strong></div><div class="detail-box"><div class="muted">Valószínűség</div><strong style="color:var(--orange)">${o.p}%</strong></div><div class="detail-box"><div class="muted">Odds</div><strong>${o.odd.toFixed(2)}</strong></div></div><p class="muted">Demo adat. Indítsd a backendet API_FOOTBALL_KEY kulccsal a valódi elemzéshez.</p>`;
    return;
  }

  if(type==='goals'){
    modalBody.innerHTML=`<div class="signal">● SAJÁT GÓLMODELL</div><h2>${esc(m.home)} – ${esc(m.away)}</h2><p class="muted">Hazai/idegenbeli támadó és védekező gólátlagok elemzése…</p>`;
    try{
      const r=await fetch(`/api/fixture/${id}/goals`);
      const d=await r.json();
      if(!r.ok)throw new Error(d.error||'Gólmodell hiba');
      const g=d.model;
      const best=g.bestValue;
      modalBody.innerHTML=`
        <div class="signal">● ${esc(g.version)} · SAJÁT MODELL</div>
        <h2>${esc(m.home)} – ${esc(m.away)}</h2>
        <div class="hero-prediction">
          <div><div class="muted">Várható gól</div><strong>${g.expectedGoals.home} – ${g.expectedGoals.away}</strong></div>
          <div><div class="muted">Legvalószínűbb eredmény</div><strong>${g.likelyScore.home} – ${g.likelyScore.away}</strong></div>
          <div><div class="muted">Adatbizalom</div><strong>${g.confidence}%</strong></div>
        </div>
        <div class="detail-grid">
          ${metric('Over 1.5',`${g.probabilities.over15}%`)}
          ${metric('Over 2.5',`${g.probabilities.over25}%`)}
          ${metric('Over 3.5',`${g.probabilities.over35}%`)}
          ${metric('BTTS – Igen',`${g.probabilities.btts}%`)}
          ${metric(`${m.home} 0.5+`,`${g.probabilities.home05}%`)}
          ${metric(`${m.away} 0.5+`,`${g.probabilities.away05}%`)}
        </div>
        <h3>Gólpiacok</h3>
        <div class="goal-market-list">${goalMarketRows(g)}</div>
        ${best?`<div class="value-box"><div class="muted">LEGJOBB VALUE JELZÉS</div><strong>${esc(best.label)} @ ${best.value.odd.toFixed(2)}</strong><div>Modell: ${best.probability}% · Piaci implied: ${best.value.implied}% · EV: +${best.value.ev.toFixed(1)}%</div></div>`:''}
        <h3>Modell bemeneti adatok</h3>
        <div class="detail-grid">
          ${metric('Hazai rúgott / hazai',g.inputs.homeFor)}
          ${metric('Hazai kapott / hazai',g.inputs.homeAgainst)}
          ${metric('Vendég rúgott / idegen',g.inputs.awayFor)}
          ${metric('Vendég kapott / idegen',g.inputs.awayAgainst)}
        </div>
        <p class="muted small">${esc(g.method)}. Minta: ${g.inputs.playedHome} hazai és ${g.inputs.playedAway} idegenbeli bajnoki mérkőzés. A százalékok becslések, nem garantált fogadási eredmények.</p>`;
    }catch(e){
      modalBody.innerHTML=`<h2>Nem sikerült a gólmodell</h2><p class="muted">${esc(e.message)}</p><p class="muted small">Egyes ligáknál az ingyenes API nem ad teljes csapatstatisztikát.</p>`;
    }
    return;
  }

  modalBody.innerHTML=`<div class="signal">● API LEKÉRÉS</div><h2>${esc(m.home)} – ${esc(m.away)}</h2><p class="muted">Predikció és odds betöltése…</p>`;
  try{
    const r=await fetch(`/api/fixture/${id}/analysis`);const d=await r.json();if(!r.ok)throw new Error(d.error||'API hiba');const p=d.prediction;const market=d.markets?.[type];
    modalBody.innerHTML=`<div class="signal">● VALÓDI API ELEMZÉS</div><h2>${esc(m.home)} – ${esc(m.away)}</h2><p class="muted">${p?.advice?esc(p.advice):'A szolgáltató ehhez a meccshez nem adott szöveges tanácsot.'}</p><div class="detail-grid"><div class="detail-box"><div class="muted">Hazai</div><strong>${p?.probabilities?.home ?? '—'}%</strong></div><div class="detail-box"><div class="muted">Döntetlen</div><strong>${p?.probabilities?.draw ?? '—'}%</strong></div><div class="detail-box"><div class="muted">Vendég</div><strong>${p?.probabilities?.away ?? '—'}%</strong></div><div class="detail-box"><div class="muted">Várható gól</div><strong>${esc(p?.underOver || p?.goals?.home+'–'+p?.goals?.away || '—')}</strong></div></div><h3>${type==='corners'?'Szöglet':'Lap'} oddsok</h3><div class="odds-wrap">${fmtValues(market)}</div><p class="muted small">Bookmaker: ${esc(market?.bookmaker || 'nincs adat')}. Az API-predikció nem garantált fogadási eredmény.</p>`;
  }catch(e){modalBody.innerHTML=`<h2>Nem sikerült az elemzés</h2><p class="muted">${esc(e.message)}</p>`;}
}
function showToast(msg){let t=document.querySelector('.toast');if(!t){t=document.createElement('div');t.className='toast';document.body.appendChild(t)}t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1800)}
async function loadApi(){
  apiMode='loading';
  apiError='';
  render(currentView);
  try{
    const s=await fetch('/api/status',{cache:'no-store'});
    if(!s.ok) throw new Error('Nem sikerült ellenőrizni az API kapcsolatot.');
    const status=await s.json();
    apiConfigured=Boolean(status.configured);
    if(!apiConfigured){
      apiMode='demo';
      matches=structuredClone(demoMatches);
      render(currentView);
      return;
    }
    const r=await fetch('/api/today',{cache:'no-store'});
    const d=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(d.error||'Nem sikerült betölteni a mai meccseket.');
    matches=(d.matches||[]).map(apiToUi).sort((x,y)=>(x.timestamp||0)-(y.timestamp||0)).slice(0,60);
    apiMode='live';
    apiError='';
    render(currentView);
    showToast(`${matches.length} aktuális meccs betöltve`);
  }catch(e){
    apiError=e?.message||'Ismeretlen API hiba';
    // Ha az API kulcs be van állítva, SOHA ne töltsük vissza a régi demo meccseket.
    if(apiConfigured===false){
      apiMode='demo';
      matches=structuredClone(demoMatches);
    }else{
      apiMode='error';
      // A már betöltött valódi lista maradjon meg; ha még nincs, üres lista jelenjen meg.
      if(!Array.isArray(matches)) matches=[];
    }
    render(currentView);
  }
}
document.getElementById('menuBtn').onclick=()=>{drawer.classList.add('open');drawer.setAttribute('aria-hidden','false')};document.getElementById('closeDrawer').onclick=()=>drawer.classList.remove('open');drawer.onclick=e=>{if(e.target===drawer)drawer.classList.remove('open')};document.querySelectorAll('.drawer-link').forEach(b=>b.onclick=()=>{drawer.classList.remove('open');render(b.dataset.view)});document.getElementById('modalClose').onclick=()=>modal.classList.remove('open');modal.onclick=e=>{if(e.target===modal)modal.classList.remove('open')};document.getElementById('notifBtn').onclick=()=>showToast('Nincs új értesítés');document.getElementById('profileBtn').onclick=()=>showToast('Profil megnyitása');
render('overview');loadApi();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}))}
