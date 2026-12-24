import {today} from './core.js';

const stocks='https://qt.gtimg.cn/q=sh600036,usMU';
const exchange='https://api.frankfurter.dev/v2/rate/USD/CNY';

function quote(value,date,clock=''){
  if(!/^\d+(\.\d{1,6})?$/.test(value)||!(Number(value)>0&&Number(value)<1e8)||
     !/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
     new Date(date).toISOString().slice(0,10)!==date||date>today())return null;
  return {value:String(value),date,clock};
}
export function parseStocks(text){
  const out={};
  for(const [symbol,key,code] of [['sh600036','cnPrice','600036'],['usMU','usPrice','MU.OQ']]){
    const raw=text.split('v_'+symbol+'="')[1]?.split('"')[0].split('~');
    if(!raw||raw[2]!==code||!/^\d+(\.\d{1,2})?$/.test(raw[3]))continue;
    const time=raw[30]?.replace(/[- :]/g,'');
    if(!/^\d{14}$/.test(time))continue;
    const q=quote(raw[3],time.slice(0,4)+'-'+time.slice(4,6)+'-'+time.slice(6,8),time.slice(8,10)+':'+time.slice(10,12));
    if(q)out[key]=q;
  }
  return out;
}
async function request(url){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
    const res=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
    if(!res.ok)throw Error('行情暂不可用');
    if(url===stocks)return parseStocks(await res.text());
    const data=await res.json();
    const fx=data.base==='USD'&&data.quote==='CNY'&&quote(data.rate,data.date);
    return fx&&data.rate<100?{fx}:{};
  }finally{clearTimeout(timer);}
}
export async function fetchPrices(){
  return Object.assign({},...await Promise.all([stocks,exchange].map(url=>request(url).catch(()=>({})))));
}
