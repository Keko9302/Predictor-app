
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=fileURLToPath(new URL('.',import.meta.url));
const PORT=Number(process.env.PORT||8787);
const API_KEY=process.env.API_FOOTBALL_KEY||'';
const API_BASE='https://v3.football.api-sports.io';
const TZ='Europe/Bucharest';
const cache=new Map();

const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};

function sendJson(res,status,data){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, max-age=0'});res.end(JSON.stringify(data))}
function localDate(offsetDays=0){
 const d=new Date(Date.now()+offsetDays*86400000);
 return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
}
async function api(path,ttl=60000){
 if(!API_KEY)throw Object.assign(new Error('Hiányzik az API_FOOTBALL_KEY'),{status:503});
 const now=Date.now(),hit=cache.get(path);
 if(hit&&now-hit.at<ttl)return hit.data;
 const r=await fetch(API_BASE+path,{headers:{'x-apisports-key':API_KEY}});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(new Error(`API-FOOTBALL HTTP ${r.status}`),{status:502});
 if(data.errors&&Object.keys(data.errors).length)throw Object.assign(new Error('API-FOOTBALL: '+JSON.stringify(data.errors)),{status:502});
 cache.set(path,{at:now,data});return data;
}
function toMatch(x){
 const d=new Date(x.fixture.date);
 const time=new Intl.DateTimeFormat('hu-HU',{timeZone:TZ,hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
 const st=x.fixture.status.short;
 const live=['1H','HT','2H','ET','BT','P','SUSP','INT'].includes(st);
 return {id:x.fixture.id,league:`${x.league.country||''} · ${x.league.name||''}`.replace(/^ · /,''),leagueLogo:x.league.logo||'',time,timestamp:x.fixture.timestamp,status:st,elapsed:x.fixture.status.elapsed||null,live,home:x.teams.home.name,away:x.teams.away.name,homeId:x.teams.home.id,awayId:x.teams.away.id,homeLogo:x.teams.home.logo||'',awayLogo:x.teams.away.logo||'',goals:x.goals};
}
const VISIBLE=new Set(['TBD','NS','1H','HT','2H','ET','BT','P','SUSP','INT']);
const LIVE=new Set(['1H','HT','2H','ET','BT','P','SUSP','INT']);

async function currentMatches(){
 const dates=[localDate(0),localDate(1)];
 const batches=await Promise.all(dates.map(d=>api(`/fixtures?date=${encodeURIComponent(d)}&timezone=${encodeURIComponent(TZ)}`,120000)));
 const now=Math.floor(Date.now()/1000);
 let fx=batches.flatMap(x=>x.response||[]);
 fx=fx.filter(x=>VISIBLE.has(x.fixture.status.short));
 // Extra guard: NS/TBD fixture must not be stale in the past by more than 15 minutes.
 fx=fx.filter(x=>LIVE.has(x.fixture.status.short)||x.fixture.timestamp>=now-900);
 const seen=new Set();
 return fx.filter(x=>!seen.has(x.fixture.id)&&seen.add(x.fixture.id)).sort((a,b)=>a.fixture.timestamp-b.fixture.timestamp).map(toMatch);
}

function poisson(k,l){let f=1;for(let i=2;i<=k;i++)f*=i;return Math.exp(-l)*Math.pow(l,k)/f}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function overProb(lambda,line){
 const maxUnder=Math.floor(line);
 let under=0;for(let k=0;k<=maxUnder;k++)under+=poisson(k,lambda);
 return (1-under)*100;
}
function bttsProb(lh,la){return (1-Math.exp(-lh))*(1-Math.exp(-la))*100}
function mostLikely(lh,la){let best={p:-1,h:0,a:0};for(let h=0;h<=6;h++)for(let a=0;a<=6;a++){const p=poisson(h,lh)*poisson(a,la);if(p>best.p)best={p,h,a}}return `${best.h}–${best.a}`}

async function teamForm(teamId){
 const d=await api(`/fixtures?team=${teamId}&last=10&timezone=${encodeURIComponent(TZ)}`,10*60_000);
 const completed=(d.response||[]).filter(x=>['FT','AET','PEN'].includes(x.fixture.status.short)).slice(-10);
 let gf=0,ga=0,homeGF=0,homeGA=0,awayGF=0,awayGA=0,hc=0,ac=0;
 for(const x of completed){
   const isHome=x.teams.home.id===teamId;
   const a=x.goals.home??0,b=x.goals.away??0;
   if(isHome){gf+=a;ga+=b;homeGF+=a;homeGA+=b;hc++} else {gf+=b;ga+=a;awayGF+=b;awayGA+=a;ac++}
 }
 const n=Math.max(1,completed.length);
 return {n,gf:gf/n,ga:ga/n,homeGF:hc?homeGF/hc:null,homeGA:hc?homeGA/hc:null,awayGF:ac?awayGF/ac:null,awayGA:ac?awayGA/ac:null};
}
function buildGoalModel(h,a){
 const homeAttack=h.homeGF??h.gf, homeDefense=h.homeGA??h.ga;
 const awayAttack=a.awayGF??a.gf, awayDefense=a.awayGA??a.ga;
 const lh=clamp((homeAttack+awayDefense)/2*1.08,.25,3.5);
 const la=clamp((awayAttack+homeDefense)/2*.96,.20,3.2);
 const total=lh+la;
 return {lambdaHome:lh,lambdaAway:la,over15:overProb(total,1.5),over25:overProb(total,2.5),over35:overProb(total,3.5),btts:bttsProb(lh,la),mostLikelyScore:mostLikely(lh,la)};
}
function findMarket(odds,keywords){
 const books=odds?.response?.[0]?.bookmakers||[];
 for(const b of books)for(const bet of b.bets||[]){
   const name=(bet.name||'').toLowerCase();
   if(keywords.some(k=>name.includes(k))){
     const vals=bet.values||[];
     let pick=vals.find(v=>/over 9\.5|over 4\.5/i.test(v.value))||vals.find(v=>/over/i.test(v.value))||vals[0];
     if(pick?.odd)return {market:`${bet.name} · ${pick.value}`,odds:Number(pick.odd),implied:100/Number(pick.odd),source:b.name||'Bookmaker'};
   }
 }
 return null;
}
function goalValue(model,odds){
 const books=odds?.response?.[0]?.bookmakers||[];
 for(const b of books)for(const bet of b.bets||[]){
   if(!/goals over\/under|over\/under/i.test(bet.name||''))continue;
   const pick=(bet.values||[]).find(v=>/over 2\.5/i.test(v.value));
   if(pick?.odd){
     const odd=Number(pick.odd),p=model.over25/100,ev=(p*odd-1)*100;
     return {label:`Over 2.5 @ ${odd.toFixed(2)}`,ev};
   }
 }
 return null;
}

async function analysis(id){
 const f=await api(`/fixtures?id=${id}`,30000);
 const raw=f.response?.[0];if(!raw)throw Object.assign(new Error('Meccs nem található'),{status:404});
 const [hf,af,odds]=await Promise.all([
   teamForm(raw.teams.home.id),teamForm(raw.teams.away.id),
   api(`/odds?fixture=${id}`,10*60_000).catch(()=>({response:[]}))
 ]);
 const goalModel=buildGoalModel(hf,af);
 return {
   match:toMatch(raw),goalModel,goalValue:goalValue(goalModel,odds),
   cornerInfo:findMarket(odds,['corner']),
   cardInfo:findMarket(odds,['card','booking'])
 };
}

async function serveStatic(req,res,url){
 let p=decodeURIComponent(url.pathname);
 if(p==='/'||p==='')p='/index.html';
 const safe=normalize(p).replace(/^(\.\.[/\\])+/, '');
 const file=join(ROOT,safe);
 if(!file.startsWith(ROOT))return sendJson(res,403,{error:'Forbidden'});
 try{
   const s=await stat(file);if(!s.isFile())throw new Error();
   const data=await readFile(file);
   res.writeHead(200,{'content-type':MIME[extname(file)]||'application/octet-stream','cache-control':'no-cache, no-store, must-revalidate'});
   res.end(data);
 }catch{sendJson(res,404,{error:'Not found'})}
}

const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
 try{
   if(url.pathname==='/api/status')return sendJson(res,200,{ok:true,configured:Boolean(API_KEY),provider:'API-FOOTBALL v3',timezone:TZ,version:'4.0'});
   if(url.pathname==='/api/matches/current'){const matches=await currentMatches();return sendJson(res,200,{matches,count:matches.length,dates:[localDate(0),localDate(1)]})}
   if(url.pathname==='/api/matches/live'){
     const d=await api('/fixtures?live=all',15000);const matches=(d.response||[]).filter(x=>LIVE.has(x.fixture.status.short)).sort((a,b)=>a.fixture.timestamp-b.fixture.timestamp).map(toMatch);
     return sendJson(res,200,{matches,count:matches.length});
   }
   const m=url.pathname.match(/^\/api\/match\/(\d+)\/analysis$/);
   if(m){const data=await analysis(Number(m[1]));return sendJson(res,200,data)}
   return serveStatic(req,res,url);
 }catch(e){console.error(e);sendJson(res,e.status||500,{error:e.message||'Server error'})}
});
server.listen(PORT,'0.0.0.0',()=>console.log(`Predictor Pro v4 listening on ${PORT}`));
