/* Shared deterministic strategy math. No network access and no order execution. */
(function(root){
  "use strict";
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  function ema(values,period){const alpha=2/(period+1);let current=values[0];for(const value of values)current=alpha*value+(1-alpha)*current;return current}
  function rsi(values,period=2){const changes=[];for(let i=1;i<values.length;i++)changes.push(values[i]-values[i-1]);const recent=changes.slice(-period),gains=recent.reduce((s,x)=>s+Math.max(x,0),0)/period,losses=recent.reduce((s,x)=>s+Math.max(-x,0),0)/period;if(losses===0)return gains?100:50;return 100-100/(1+gains/losses)}
  function analyzeBars(bars){
    if(!Array.isArray(bars)||bars.length<200)throw new Error("At least 200 valid bars are required.");
    const clean=bars.map(b=>({open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.volume||0)}));
    for(const b of clean){if(![b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)||![b.open,b.high,b.low,b.close].every(x=>x>0)||b.volume<0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high))throw new Error("Invalid OHLCV data passed to strategy engine.");}
    const closes=clean.map(b=>b.close),last=closes.at(-1),trs=clean.map((b,i)=>{const prev=i?clean[i-1].close:b.close;return Math.max(b.high-b.low,Math.abs(b.high-prev),Math.abs(b.low-prev))});
    const atr=mean(trs.slice(-14)),sma200=mean(closes.slice(-200)),ema20=ema(closes,20),ema50=ema(closes,50),rsi2=rsi(closes,2),prior=clean.slice(-21,-1),priorHigh=Math.max(...prior.map(x=>x.high)),priorLow=Math.min(...prior.map(x=>x.low));
    const trend=ema20>ema50&&last>sma200?"LONG":ema20<ema50&&last<sma200?"SHORT":"FLAT";
    const breakout=last>priorHigh?"LONG":last<priorLow?"SHORT":"FLAT";
    const reversion=last>sma200&&rsi2<10?"LONG":last<sma200&&rsi2>90?"SHORT":"FLAT";
    const votes=[trend,breakout,reversion].filter(x=>x!=="FLAT"),long=votes.filter(x=>x==="LONG").length,short=votes.filter(x=>x==="SHORT").length;
    return {reference_close:last,atr,rsi2,ema20,ema50,sma200,trend,breakout,reversion,consensus:long>=2?"LONG":short>=2?"SHORT":"NO_TRADE"};
  }
  const api={analyzeBars};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.NorthstarEngine=api;
})(typeof globalThis!=="undefined"?globalThis:this);
