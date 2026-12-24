import {money,signed} from './core.js';
import {insurancePayment} from './insurance.js';
const paths={
  overview:'M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z',
  list:'M5 3h14v18l-3-2-4 2-4-2-3 2z M9 8h6M9 12h5',
  assets:'M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8Z',
  settings:'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  food:'M4 3v6q3 4 6 0V3M7 3v18M19 21V3q-5 2-5 11h5',
  home:'M3 11l9-8 9 8M5 10v11h5v-7h4v7h5V10',
  bag:'M4 8h16l1 13H3zM9 10V6a3 3 0 0 1 6 0v4',
  travel:'M5 17V6q0-3 7-3t7 3v11H5ZM5 11h14M8 14h1M15 14h1M8 17l-2 4M16 17l2 4',
  shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM9 11l2 2 4-4',
  chart:'M3 4v16h18M6 15l5-6 4 3 6-8m-5 0h5v5',
  more:'M4 8h16v12H4zM4 8V5l13-2v5m3 4h-5v4h5'
};
export function icon(key){
  return '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
}
export function badge(id){
  const key=({weekday:'food',food:'food',weekend:'bag',home:'home',supplies:'home',transport:'travel',annuity:'chart',annuityAIA:'chart',criticalIllness:'shield',premiumMedical:'shield',cmbTrade:'chart',cmbBuy:'chart',cmbFunding:'chart',free:'bag'})[id];
  const safe=Object.hasOwn(paths,key)?key:'more';
  return '<i class="badge '+safe+'">'+icon(safe)+'</i>';
}
export function monthlySummary(tx,month){
  const days=Array(new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate()).fill(0);
  let premiums=0;
  for(const t of tx){
    if(!t.date.startsWith(month))continue;
    if(insurancePayment(t))premiums+=signed(t);
    else days[+t.date.slice(-2)-1]+=signed(t);
  }
  return {days,premiums,spent:days.reduce((a,b)=>a+b,0)};
}
export function dashboard(tx,month){
  const {days,premiums,spent}=monthlySummary(tx,month);
  const set=(id,s)=>document.getElementById(id).textContent=s;
  set('monthLabel',month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月');
  set('consumption','¥'+money(spent));
  set('premiums','¥'+money(premiums));
  const max=Math.max(0,...days);
  const peak=days.indexOf(max)+1;
  set('peak',max?peak+' 日最高  ¥'+money(max):'暂无正向支出');
  const chart=document.getElementById('daily');
  chart.replaceChildren();
  days.forEach((v,i)=>{
    const bar=document.createElement('button');
    bar.type='button';
    bar.setAttribute('aria-label',(i+1)+' 日净消费 ¥'+money(v));
    bar.title=bar.getAttribute('aria-label');
    bar.className=v===max&&max?'peak':v<0?'credit':'';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 10 70');
    svg.setAttribute('preserveAspectRatio','none');
    const height=v?Math.max(5,68*Math.abs(v)/Math.max(...days.map(Math.abs))):2;
    svg.innerHTML='<rect width="7" x="1.5" y="'+(70-height)+'" height="'+height+'" rx="2" fill="'+(v?'currentColor':'#e1ebe6')+'"/>';
    bar.append(svg);
    bar.onclick=()=>{
      chart.querySelector('.selected')?.classList.remove('selected');bar.classList.add('selected');
      set('peak',bar.title);
    };
    chart.append(bar);
  });
  set('lastDay',days.length+'日');
}
