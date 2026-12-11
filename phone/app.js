"use strict";
const $=id=>document.getElementById(id);
const escapeHTML=value=>String(value).replace(/[&<>]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[ch]));
$("today").textContent=new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
let bars=null;
function parseCsvRows(text){
  const rows=[];let row=[],cell="",quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++}else if(ch==='"')quoted=false;else cell+=ch}
    else if(ch==='"')quoted=true;
    else if(ch===","){row.push(cell);cell=""}
    else if(ch==="\n"){row.push(cell.replace(/\r$/,""));if(row.some(x=>x.trim()!==""))rows.push(row);row=[];cell=""}
    else cell+=ch;
  }
  if(quoted)throw Error("CSV contains an unterminated quoted field.");
  if(cell.length||row.length){row.push(cell.replace(/\r$/,""));if(row.some(x=>x.trim()!==""))rows.push(row)}
  return rows;
}
function csvParse(text){
  const rows=parseCsvRows(text);
  if(rows.length<2)throw Error("CSV must include a header and data rows.");
  const headers=rows[0].map(x=>x.trim().toLowerCase().replace(/[^a-z]/g,""));
  const ix=keys=>headers.findIndex(x=>keys.includes(x));
  const col={date:ix(["date","datetime","timestamp","time"]),open:ix(["open"]),high:ix(["high"]),low:ix(["low"]),close:ix(["close","adjclose"]),volume:ix(["volume"])};
  if(col.date<0)throw Error("CSV needs a Date or Timestamp column.");
  if([col.open,col.high,col.low,col.close].some(x=>x<0))throw Error("CSV needs Open, High, Low and Close columns.");
  const parsed=rows.slice(1).map((cells,i)=>{
    const rawDate=(cells[col.date]||"").trim(),time=Date.parse(rawDate);
    const n=k=>Number((cells[col[k]]||"").replace(/,/g,"").trim());
    return {sourceDate:rawDate,time,open:n("open"),high:n("high"),low:n("low"),close:n("close"),volume:col.volume<0?0:n("volume"),row:i+2};
  });
  if(parsed.some(b=>!b.sourceDate||!Number.isFinite(b.time)))throw Error("Every row must contain a recognizable date or timestamp.");
  parsed.sort((a,b)=>a.time-b.time);
  for(let i=1;i<parsed.length;i++)if(parsed[i].time===parsed[i-1].time)throw Error("Duplicate bar timestamp detected: "+parsed[i].sourceDate);
  const invalid=parsed.filter(b=>![b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||!Number.isFinite(b.volume)||b.volume<0);
  if(invalid.length)throw Error(invalid.length+" invalid OHLCV row(s) found. Correct the file rather than silently skipping bars.");
  return parsed;
}
function analyze(b){const r=globalThis.NorthstarEngine.analyzeBars(b);return{last:r.reference_close,atr:r.atr,rsi:r.rsi2,lastDate:b.at(-1).sourceDate,consensus:r.consensus,rows:[["EMA20/EMA50 + SMA200",r.trend,"Trend alignment filtered by 200-bar regime."],["20-bar Donchian breakout",r.breakout,"Close compared with the prior 20 bars, excluding current bar."],["RSI(2) mean reversion",r.reversion,"RSI(2) "+r.rsi2.toFixed(1)+"; filtered by 200-bar regime."]]}}
$("csv").addEventListener("change",async e=>{try{
  const f=e.target.files[0];if(!f)return;
  bars=csvParse(await f.text());
  if(bars.length<200)throw Error("Only "+bars.length+" valid rows; 200 required.");
  $("file-status").textContent=f.name+" · "+bars.length+" bars · latest "+bars.at(-1).sourceDate+" · session only";
  $("run").disabled=false;$("market").textContent="Data loaded";$("error").textContent="";
}catch(x){bars=null;$("run").disabled=true;$("file-status").textContent="Import failed";$("error").textContent=x.message}});
$("run").addEventListener("click",()=>{try{
  const r=analyze(bars),s=($("symbol").value||"ASSET").toUpperCase().replace(/[^A-Z0-9.-]/g,"");
  $("result-title").textContent=s+" analysis";$("consensus").textContent=r.consensus;$("consensus").style.color=r.consensus==="LONG"?"#9af0c6":"#ffbd75";
  $("strategy").innerHTML=r.rows.map(x=>'<div class="strategy-row"><b>'+x[0]+'</b><strong>'+x[1]+'</strong><p>'+x[2]+'</p></div>').join("")+'<p class="disclaimer">Reference close '+r.last.toFixed(4)+' · ATR(14) '+r.atr.toFixed(4)+' · last row '+escapeHTML(r.lastDate)+'. Data freshness and bar completion are not independently verified.</p>';
  $("results").hidden=false;$("signals").textContent=r.consensus==="NO TRADE"?"0":"1";$("market").textContent="Scan complete";$("results").scrollIntoView({behavior:"smooth"});
}catch(x){$("error").textContent=x.message}});

const API_BASE="https://northstar-api-production-8956d7e5.up.railway.app";
const tokenInput=$("api-token"),apiStatus=$("api-status"),apiDetails=$("api-details");
tokenInput.value=sessionStorage.getItem("northstar_api_token")||"";
const money=v=>Number.isFinite(Number(v))?"$"+Number(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
async function apiGet(path,token){const r=await fetch(API_BASE+path,{headers:{Authorization:"Bearer "+token},cache:"no-store"});const data=await r.json();if(!r.ok)throw Error(data.detail||path+" returned "+r.status);return data}
async function refreshDashboard(token){
 const [sys,policy,ledger,risk,broker]=await Promise.all([
  apiGet("/system/status",token),apiGet("/policy",token),apiGet("/ledger",token),apiGet("/risk/status",token),apiGet("/broker/status",token)
 ]);
 const b=ledger.balances||{};
 $("dash-active").textContent=money(b.active_capital);
 $("dash-tax").textContent=money(b.tax_vault);
 $("dash-portfolio").textContent=money(b.portfolio_cash);
 $("dash-risk").textContent=risk.trading_allowed?"AVAILABLE":"PAUSED / NOT SEEDED";
 $("dash-api").textContent=sys.api||"Online";
 $("dash-db").textContent=sys.database_connected?"Connected":"Unavailable";
 $("dash-storage").textContent=(sys.storage_provider||"unknown").toUpperCase();
 $("dash-worker").textContent=(sys.research_scheduler||"unknown").toUpperCase();
 $("dash-broker").textContent=broker.connection_state==="connected"?"Connected":"Not connected";
 $("dash-state").textContent=sys.database_connected?"SYSTEM VERIFIED":"DATABASE ISSUE";
 $("dash-state").style.color=sys.database_connected?"#9af0c6":"#ff9298";
 $("dash-updated").textContent="Updated "+new Date().toLocaleTimeString()+" · "+(risk.reason||"Risk state clear")+". Live execution: locked.";
 apiDetails.textContent="Permitted assets: "+(policy.permitted_assets||[]).join(", ")+". Single-leg long options only. No short selling or margin borrowing.";
 return sys;
}

async function loadLatestMarketData(token){
 const status=$("cloud-scan-status"),equityOut=$("cloud-scan-results");
 const cryptoStatus=$("crypto-scan-status"),cryptoOut=$("crypto-scan-results");
 try{
  const response=await fetch(API_BASE+"/scanner/latest",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw Error(data.detail||"Latest scan data unavailable ("+response.status+")");
  const equity=data.latest?.equity_daily_fallback,crypto=data.latest?.crypto_15m;
  if(equity){
   const rows=equity.candidates||[];
   status.textContent="Latest saved daily fallback · "+(equity.available_count||0)+"/"+(equity.universe_count||0)+" symbols · "+new Date(equity.completed_at).toLocaleString();
   equityOut.innerHTML=rows.length?rows.slice(0,12).map(x=>'<div class="strategy-row"><b>'+escapeHTML(x.symbol)+' · '+escapeHTML(x.consensus)+'</b><strong>'+escapeHTML(x.agreement_count)+'/3</strong><p>Daily close '+money(x.reference_close)+' · '+escapeHTML((x.last_bar||"").slice(0,10))+' · Stooq daily data</p></div>').join(""):"No directional equity candidates in the latest saved scan.";
  }else{status.textContent="No saved equity scan yet. Daily fallback only. Robinhood 30-minute intraday bridge pending.";equityOut.textContent="Stooq daily historical fallback only. The requested 30-minute Robinhood intraday feed is not connected yet; no intraday equity data is being presented."}
  if(crypto){
   const rows=crypto.candidates||[];
   cryptoStatus.textContent="Latest saved crypto scan · "+(crypto.available_count||0)+"/"+(crypto.universe_count||0)+" pairs · "+new Date(crypto.completed_at).toLocaleString();
   cryptoOut.innerHTML=rows.length?rows.slice(0,12).map(x=>'<div class="strategy-row"><b>'+escapeHTML(x.symbol)+' · '+escapeHTML(x.consensus)+'</b><strong>'+escapeHTML(x.agreement_count)+'/3</strong><p>15m close '+money(x.reference_close)+' · '+escapeHTML((x.last_bar||"").slice(0,16))+' UTC · Coinbase research feed</p></div>').join(""):"No directional crypto candidates in the latest saved scan.";
  }else{cryptoStatus.textContent="No saved crypto scan yet. Scheduled every 15 minutes on weekdays, 9:00 a.m.–4:00 p.m. Eastern.";cryptoOut.textContent="Crypto uses 15-minute public Coinbase candles. Robinhood's connected tool currently exposes live crypto quotes, not historical candle bars to the Railway backend."}
 }catch(e){
  status.textContent="Latest scan data unavailable: "+e.message;
  cryptoStatus.textContent="Latest scan data unavailable: "+e.message;
 }
}

async function connect(){
 const token=tokenInput.value.trim();
 if(!token){apiStatus.textContent="Paste the temporary access key first.";return}
 apiStatus.textContent="Verifying API, database, ledger and risk controls…";apiDetails.textContent="";
 try{
  const sys=await refreshDashboard(token);
  sessionStorage.setItem("northstar_api_token",token);
  await loadLatestMarketData(token);
  apiStatus.textContent=sys.database_connected?"CONNECTED · API + DATABASE VERIFIED":"API CONNECTED · DATABASE CHECK FAILED";
 }catch(e){
  sessionStorage.removeItem("northstar_api_token");
  apiStatus.textContent="Connection check failed: "+e.message;
  apiDetails.textContent="No trading actions are available. Check the access key and backend configuration.";
 }
}
$("connect-api").addEventListener("click",connect);
$("refresh-dashboard").addEventListener("click",async()=>{
 const token=sessionStorage.getItem("northstar_api_token");
 if(!token){$("dash-state").textContent="CONNECT FIRST";return}
 $("dash-updated").textContent="Refreshing server data…";
 try{await refreshDashboard(token);await loadLatestMarketData(token);$("dash-updated").textContent="Dashboard refreshed "+new Date().toLocaleTimeString()+" · execution remains locked."}
 catch(e){$("dash-updated").textContent="Refresh failed: "+e.message}
});
if(tokenInput.value)connect();

setInterval(async()=>{
 const token=sessionStorage.getItem("northstar_api_token");
 if(!token||document.hidden)return;
 try{await loadLatestMarketData(token)}catch(_){}
},60000);



$("cloud-scan").addEventListener("click",async()=>{
 const token=sessionStorage.getItem("northstar_api_token");
 const status=$("cloud-scan-status"),out=$("cloud-scan-results"),button=$("cloud-scan");
 if(!token){status.textContent="Connect the backend first; the scanner requires your temporary access key.";return}
 button.disabled=true;status.textContent="Scanning up to 30 symbols using free daily history…";out.textContent="";
 try{
  const response=await fetch(API_BASE+"/scanner/run",{method:"POST",headers:{Authorization:"Bearer "+token},cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw Error(data.detail||"Scanner returned "+response.status);
  const candidates=data.candidates||[];
  status.textContent="Completed "+data.available_count+" of "+data.universe_count+" symbols · "+data.candidate_count+" directional research candidates · "+new Date(data.completed_at).toLocaleTimeString();
  out.innerHTML=candidates.length?candidates.slice(0,12).map(x=>'<div class="strategy-row"><b>'+escapeHTML(x.symbol)+' · '+escapeHTML(x.consensus)+'</b><strong>'+escapeHTML(x.agreement_count)+'/3</strong><p>Daily close '+money(x.reference_close)+' · '+escapeHTML(x.last_bar.slice(0,10))+' · research only</p></div>').join(""):"No directional candidates passed the initial signal screen. No trade is the valid outcome.";
  out.innerHTML+='<p class="disclaimer">Free daily bars only; not real-time. Signals are not backtest-qualified and cannot trigger orders. '+escapeHTML((data.limitations||[]).join(" "))+'</p>';
 }catch(e){status.textContent="Scan failed: "+e.message}
 finally{button.disabled=false}
});


async function northstarAuthorizedGet(path){
 const token=sessionStorage.getItem("northstar_api_token");
 if(!token)throw new Error("Connect the backend first.");
 const response=await fetch(API_BASE+path,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
 const data=await response.json();
 if(!response.ok)throw new Error(data.detail||"Request failed ("+response.status+")");
 return data;
}

$("crypto-scan").addEventListener("click",async()=>{
 const status=$("crypto-scan-status"),out=$("crypto-scan-results"),button=$("crypto-scan");
 button.disabled=true;status.textContent="Scanning eight spot pairs using hourly candles…";out.textContent="";
 try{
  const token=sessionStorage.getItem("northstar_api_token");
  if(!token)throw Error("Connect the backend first.");
  const response=await fetch(API_BASE+"/scanner/crypto/run",{method:"POST",headers:{Authorization:"Bearer "+token},cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw Error(data.detail||"Crypto scan failed ("+response.status+")");
  status.textContent="Completed "+data.available_count+" of "+data.universe_count+" pairs · "+data.candidate_count+" research candidates · "+new Date(data.completed_at).toLocaleTimeString();
  const rows=data.candidates||[];
  out.innerHTML=rows.length?rows.map(x=>'<div class="strategy-row"><b>'+escapeHTML(x.symbol)+' · '+escapeHTML(x.consensus)+'</b><strong>'+escapeHTML(x.agreement_count)+'/3</strong><p>Hourly close '+money(x.reference_close)+' · '+escapeHTML(x.last_bar.slice(0,16))+' UTC · research only</p></div>').join(""):"No directional crypto candidates passed. No trade is the valid outcome.";
  out.innerHTML+='<p class="disclaimer">Coinbase public hourly candles, not Robinhood execution quotes. No orders are placed.</p>';
 }catch(e){status.textContent="Crypto scan unavailable: "+e.message}
 finally{button.disabled=false}
});

$("scan-history-refresh").addEventListener("click",async()=>{
 const out=$("scan-history");
 out.textContent="Loading…";
 try{
  const data=await northstarAuthorizedGet("/scanner/history?limit=20");
  const runs=data.runs||[];
  out.innerHTML=runs.length?runs.map(x=>'<div class="strategy-row"><b>'+escapeHTML(x.kind)+'</b><strong>'+escapeHTML(x.candidate_count)+'</strong><p>'+escapeHTML(x.completed_at)+'</p></div>').join(""):"No saved scan runs yet.";
 }catch(e){out.textContent="History unavailable: "+e.message}
});


$("research-refresh").addEventListener("click",async()=>{
 const button=$("research-refresh"),status=$("research-status"),out=$("research-results");
 button.disabled=true;status.textContent="Collecting public headlines and macro observations…";out.textContent="";
 try{
  const token=sessionStorage.getItem("northstar_api_token");
  if(!token)throw Error("Connect the backend first.");
  const response=await fetch(API_BASE+"/research/collect",{method:"POST",headers:{Authorization:"Bearer "+token},cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw Error(data.detail||"Research collection failed ("+response.status+")");
  status.textContent=data.headline_count+" headlines · "+data.macro_series_count+"/4 macro series · saved to database · "+new Date(data.completed_at).toLocaleTimeString();
  const headlines=(data.feeds||[]).flatMap(f=>(f.items||[]).map(item=>({source:f.url,title:item.title,published:item.published,link:item.link}))).slice(0,15);
  out.innerHTML=headlines.map(x=>'<div class="strategy-row"><b>'+escapeHTML(x.title)+'</b><p>'+escapeHTML(x.source)+' · '+escapeHTML(x.published||"Date unavailable")+'</p></div>').join("")||"No feed headlines returned. Check source availability.";
  out.innerHTML+='<p class="disclaimer">Headlines are unverified external information. Macro observations are public FRED data. Run ID: '+escapeHTML(data.run_id)+'</p>';
 }catch(e){status.textContent="Research collection unavailable: "+e.message}
 finally{button.disabled=false}
});
