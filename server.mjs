import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const API_KEY = process.env.API_FOOTBALL_KEY || '';
const API_BASE = 'https://v3.football.api-sports.io';
const TZ = 'Europe/Bucharest';

const MIME = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const cache = new Map();

function json(res, status, data){
  res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  res.end(JSON.stringify(data));
}
function localDate(){
  return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
async function api(path, ttl=60_000){
  if(!API_KEY) throw Object.assign(new Error('API_FOOTBALL_KEY nincs beállítva.'),{code:'NO_KEY'});
  const key = path;
  const hit = cache.get(key);
  if(hit && Date.now()-hit.at < ttl) return hit.data;
  const r = await fetch(API_BASE + path, {headers:{'x-apisports-key':API_KEY,'accept':'application/json'}});
  if(!r.ok) throw new Error(`API-FOOTBALL hiba: HTTP ${r.status}`);
  const data = await r.json();
  if(data.errors && Object.keys(data.errors).length) throw new Error(`API-FOOTBALL: ${JSON.stringify(data.errors)}`);
  cache.set(key,{at:Date.now(),data});
  return data;
}
function fixtureToMatch(x){
  const d = new Date(x.fixture.date);
  const time = new Intl.DateTimeFormat('hu-HU',{timeZone:TZ,hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
  return {
    id:x.fixture.id,
    league:`${x.league.country || ''} · ${x.league.name}`,
    leagueLogo:x.league.logo,
    time,
    timestamp:x.fixture.timestamp,
    status:x.fixture.status.short,
    elapsed:x.fixture.status.elapsed,
    home:x.teams.home.name,
    away:x.teams.away.name,
    homeLogo:x.teams.home.logo,
    awayLogo:x.teams.away.logo,
    score:{home:x.goals.home,away:x.goals.away},
    venue:x.fixture.venue?.name || '',
    live:['1H','HT','2H','ET','BT','P','SUSP','INT'].includes(x.fixture.status.short)
  };
}
function pickMarket(bookmakers, names){
  for(const bookmaker of bookmakers || []){
    for(const bet of bookmaker.bets || []){
      if(names.some(n => bet.name?.toLowerCase().includes(n))){
        const values=(bet.values||[]).map(v=>({value:v.value,odd:Number(v.odd)})).filter(v=>Number.isFinite(v.odd));
        if(values.length) return {name:bet.name,bookmaker:bookmaker.name,values};
      }
    }
  }
  return null;
}
function probabilityFromPrediction(pred){
  const pct = v => Number(String(v||'0').replace('%','')) || 0;
  return {home:pct(pred?.percent?.home),draw:pct(pred?.percent?.draw),away:pct(pred?.percent?.away)};
}

function num(v, fallback=0){
  const n=Number(v);
  return Number.isFinite(n)?n:fallback;
}
function clamp(v,min,max){ return Math.max(min,Math.min(max,v)); }
function poissonPmf(k,lambda){
  let fact=1;
  for(let i=2;i<=k;i++) fact*=i;
  return Math.exp(-lambda)*Math.pow(lambda,k)/fact;
}
function poissonCdf(k,lambda){
  let sum=0;
  for(let i=0;i<=k;i++) sum+=poissonPmf(i,lambda);
  return sum;
}
function pct01(v){ return Math.round(clamp(v,0,1)*1000)/10; }
function parseAvg(v,fallback){
  const n=Number(v);
  return Number.isFinite(n) && n>=0 ? n : fallback;
}
function bestScore(lambdaHome,lambdaAway){
  let best={home:0,away:0,p:0};
  for(let h=0;h<=6;h++) for(let a=0;a<=6;a++){
    const p=poissonPmf(h,lambdaHome)*poissonPmf(a,lambdaAway);
    if(p>best.p) best={home:h,away:a,p};
  }
  return {...best,probability:pct01(best.p)};
}
function findOdd(market,label){
  if(!market?.values) return null;
  const norm=x=>String(x||'').toLowerCase().replace(/\s+/g,' ').trim();
  const target=norm(label);
  const exact=market.values.find(v=>norm(v.value)===target);
  if(exact) return exact.odd;
  const loose=market.values.find(v=>norm(v.value).includes(target));
  return loose?.odd || null;
}
function valueInfo(probabilityPct, odd){
  if(!odd || odd<=1) return {odd:null,implied:null,edge:null,ev:null,isValue:false};
  const p=probabilityPct/100;
  const implied=1/odd;
  const edge=p-implied;
  const ev=p*odd-1;
  return {
    odd:Number(odd.toFixed(2)),
    implied:pct01(implied),
    edge:Math.round(edge*1000)/10,
    ev:Math.round(ev*1000)/10,
    isValue:ev>0.03
  };
}
function buildGoalModel(homeStats,awayStats,goalMarket){
  const hs=homeStats?.response || {};
  const as=awayStats?.response || {};
  const hf=hs.goals?.for?.average || {};
  const ha=hs.goals?.against?.average || {};
  const af=as.goals?.for?.average || {};
  const aa=as.goals?.against?.average || {};

  const homeFor=parseAvg(hf.home,parseAvg(hf.total,1.35));
  const homeAgainst=parseAvg(ha.home,parseAvg(ha.total,1.20));
  const awayFor=parseAvg(af.away,parseAvg(af.total,1.10));
  const awayAgainst=parseAvg(aa.away,parseAvg(aa.total,1.35));

  // Saját v1 modell: támadó átlag + ellenfél védekezési átlag, enyhe hazai pálya súllyal.
  const lambdaHome=clamp((homeFor*0.58 + awayAgainst*0.42)*1.04,0.25,3.6);
  const lambdaAway=clamp((awayFor*0.58 + homeAgainst*0.42)*0.98,0.20,3.4);
  const lambdaTotal=lambdaHome+lambdaAway;

  const over15=pct01(1-poissonCdf(1,lambdaTotal));
  const over25=pct01(1-poissonCdf(2,lambdaTotal));
  const over35=pct01(1-poissonCdf(3,lambdaTotal));
  const under25=pct01(poissonCdf(2,lambdaTotal));
  const btts=pct01((1-Math.exp(-lambdaHome))*(1-Math.exp(-lambdaAway)));
  const home05=pct01(1-Math.exp(-lambdaHome));
  const away05=pct01(1-Math.exp(-lambdaAway));
  const home15=pct01(1-poissonCdf(1,lambdaHome));
  const away15=pct01(1-poissonCdf(1,lambdaAway));

  const playedHome=num(hs.fixtures?.played?.home,0);
  const playedAway=num(as.fixtures?.played?.away,0);
  const sample=Math.min(playedHome,playedAway);
  const confidence=Math.round(clamp(52 + sample*3,55,92));

  const markets=[
    {key:'over15',label:'Over 1.5',probability:over15, value:valueInfo(over15,findOdd(goalMarket,'Over 1.5'))},
    {key:'over25',label:'Over 2.5',probability:over25, value:valueInfo(over25,findOdd(goalMarket,'Over 2.5'))},
    {key:'under25',label:'Under 2.5',probability:under25, value:valueInfo(under25,findOdd(goalMarket,'Under 2.5'))},
    {key:'over35',label:'Over 3.5',probability:over35, value:valueInfo(over35,findOdd(goalMarket,'Over 3.5'))},
    {key:'btts',label:'BTTS – Igen',probability:btts, value:{odd:null,implied:null,edge:null,ev:null,isValue:false}}
  ];
  const ranked=[...markets].sort((a,b)=>b.probability-a.probability);
  const valueBets=markets.filter(x=>x.value.isValue).sort((a,b)=>(b.value.ev||0)-(a.value.ev||0));
  return {
    version:'Goal Model v1.0',
    method:'Home/away attacking and defensive goal averages + independent Poisson distribution',
    expectedGoals:{home:Number(lambdaHome.toFixed(2)),away:Number(lambdaAway.toFixed(2)),total:Number(lambdaTotal.toFixed(2))},
    inputs:{homeFor:Number(homeFor.toFixed(2)),homeAgainst:Number(homeAgainst.toFixed(2)),awayFor:Number(awayFor.toFixed(2)),awayAgainst:Number(awayAgainst.toFixed(2)),playedHome,playedAway},
    probabilities:{over15,over25,under25,over35,btts,home05,away05,home15,away15},
    likelyScore:bestScore(lambdaHome,lambdaAway),
    confidence,
    markets,
    bestProbability:ranked[0],
    bestValue:valueBets[0] || null
  };
}

async function handleApi(req,res,url){
  try{
    if(url.pathname==='/api/status') return json(res,200,{ok:true,provider:'API-FOOTBALL v3',configured:Boolean(API_KEY),timezone:TZ});
    if(url.pathname==='/api/today'){
      const date=url.searchParams.get('date') || localDate();
      const data=await api(`/fixtures?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(TZ)}`, 5*60_000);
      return json(res,200,{source:'api-football',date,results:data.results,matches:data.response.map(fixtureToMatch)});
    }
    if(url.pathname==='/api/live'){
      const data=await api('/fixtures?live=all',15_000);
      return json(res,200,{source:'api-football',results:data.results,matches:data.response.map(fixtureToMatch)});
    }

    const goalsDetail=url.pathname.match(/^\/api\/fixture\/(\d+)\/goals$/);
    if(goalsDetail){
      const id=goalsDetail[1];
      const fx=await api(`/fixtures?id=${id}`,30_000);
      const raw=fx.response?.[0];
      if(!raw) return json(res,404,{error:'A meccs nem található.'});
      const leagueId=raw.league?.id;
      const season=raw.league?.season;
      const homeId=raw.teams?.home?.id;
      const awayId=raw.teams?.away?.id;
      if(!leagueId || !season || !homeId || !awayId) return json(res,422,{error:'Nincs elég adat a gólmodellhez.'});
      const [homeStats,awayStats,odds] = await Promise.all([
        api(`/teams/statistics?league=${leagueId}&season=${season}&team=${homeId}`,30*60_000),
        api(`/teams/statistics?league=${leagueId}&season=${season}&team=${awayId}`,30*60_000),
        api(`/odds?fixture=${id}`,10*60_000).catch(()=>({response:[]}))
      ]);
      const bookmakers=odds.response?.[0]?.bookmakers || [];
      const goalMarket=pickMarket(bookmakers,['goals over/under','over/under']);
      const model=buildGoalModel(homeStats,awayStats,goalMarket);
      return json(res,200,{source:'predictor-own-model',match:fixtureToMatch(raw),bookmaker:goalMarket?.bookmaker||null,model});
    }
    const detail=url.pathname.match(/^\/api\/fixture\/(\d+)\/analysis$/);
    if(detail){
      const id=detail[1];
      const [fx,pred,odds] = await Promise.all([
        api(`/fixtures?id=${id}`,30_000),
        api(`/predictions?fixture=${id}`,10*60_000).catch(()=>({response:[]})),
        api(`/odds?fixture=${id}`,10*60_000).catch(()=>({response:[]}))
      ]);
      if(!fx.response?.[0]) return json(res,404,{error:'A meccs nem található.'});
      const p=pred.response?.[0];
      const oddRoot=odds.response?.[0];
      const bookmakers=oddRoot?.bookmakers || [];
      const markets={
        matchWinner:pickMarket(bookmakers,['match winner','1x2']),
        goals:pickMarket(bookmakers,['goals over/under','over/under']),
        corners:pickMarket(bookmakers,['corners over under','corner']),
        cards:pickMarket(bookmakers,['cards over under','card'])
      };
      return json(res,200,{
        source:'api-football',
        match:fixtureToMatch(fx.response[0]),
        prediction:p?{
          winner:p.predictions?.winner?.name || null,
          advice:p.predictions?.advice || null,
          probabilities:probabilityFromPrediction(p.predictions),
          goals:p.predictions?.goals || null,
          underOver:p.predictions?.under_over || null,
          teams:p.teams || null,
          comparison:p.comparison || null
        }:null,
        markets
      });
    }
    return json(res,404,{error:'Ismeretlen API végpont.'});
  }catch(err){
    if(err.code==='NO_KEY') return json(res,503,{error:'API key missing',code:'NO_KEY',help:'Állítsd be az API_FOOTBALL_KEY környezeti változót.'});
    console.error(err);
    return json(res,502,{error:err.message || 'Külső API hiba'});
  }
}

const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,`http://${req.headers.host}`);
  if(url.pathname.startsWith('/api/')) return handleApi(req,res,url);
  let rel=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
  rel=normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
  const path=join(ROOT,rel);
  if(!path.startsWith(ROOT)) {res.writeHead(403);return res.end('Forbidden');}
  try{
    const s=await stat(path); if(!s.isFile()) throw new Error('not file');
    const body=await readFile(path);
    res.writeHead(200,{'content-type':MIME[extname(path)]||'application/octet-stream'});res.end(body);
  }catch{res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});res.end('Not found');}
});
server.listen(PORT,()=>console.log(`Predictor: http://localhost:${PORT} | API key: ${API_KEY?'OK':'nincs (demo fallback)'}`));
