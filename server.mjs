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
