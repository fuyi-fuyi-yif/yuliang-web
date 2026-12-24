import {signed,money,today} from './core.js';
import {insurancePayment} from './insurance.js';
export function monthGrid(month,rows){
  const first=new Date(month+'-01T00:00:00Z');
  const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  const days=Array.from({length:count},(_,i)=>({date:month+'-'+String(i+1).padStart(2,'0'),spent:0,insurance:0,transfers:0,count:0}));
  for(const t of rows){
    if(!t.date.startsWith(month))continue;
    const day=days[Number(t.date.slice(-2))-1];
    day.count++;
    if(t.kind==='transfer')day.transfers+=t.amount;
    else if(insurancePayment(t))day.insurance+=signed(t);
    else day.spent+=signed(t);
  }
  return {days,offset:(first.getUTCDay()+6)%7};
}
// Fixed thresholds in cents keep the same color meaningful across months.
export function heatLevel(cents){
  return [0,5000,10000,20000,50000,100000].filter(limit=>cents>limit).length;
}
function compact(n){
  const v=Math.abs(n);
  return (n<0?'+':'')+(v>=1000000?(v/1000000).toFixed(1)+'万':v>=100000?String(Math.round(v/100)):String(v/100));
}
const el=id=>document.getElementById(id);
export function calendar(month,rows,selected,insuranceOnly=false){
  const {days,offset}=monthGrid(month,rows);
  const now=today();
  const day=days.find(d=>d.date===selected);
  const grid=el('days');
  grid.innerHTML='<span></span>'.repeat(offset)+days.map((d,i)=>{
    const value=insuranceOnly?d.insurance:d.spent;
    const text=value?compact(value):'';
    const label=[d.date,'消费 '+money(d.spent)+' 元',d.insurance?'保费 '+money(d.insurance):'',d.transfers?'转账 '+money(d.transfers):''].join(' ');
    return '<button type="button" data-date="'+d.date+'" aria-label="'+label+'" aria-pressed="'+(d===day)+'" class="'+
      ['level'+heatLevel(d.spent),d.date===now?'now':'',d.spent<0?'credit':'',d.date>now?'later':''].join(' ')+'"><b>'+(i+1)+'</b><span>'+text+'</span><i>'+
      (d.insurance?'<em class="gold"></em>':'')+(d.transfers?'<em class="blue"></em>':'')+(d.count&&!d.insurance&&!d.transfers&&!d.spent?'<em></em>':'')+'</i></button>';
  }).join('');
  const visible=day?rows.filter(t=>t.date===selected):rows;
  const focus=day?[day]:days;
  const sum=k=>focus.reduce((s,d)=>s+d[k],0);
  el('periodTitle').textContent=day?Number(month.slice(5))+'月'+Number(selected.slice(-2))+'日':'全月明细';
  el('periodTotal').textContent=insuranceOnly?'保险与年金 ¥'+money(sum('insurance')):'消费 ¥'+money(sum('spent'));
  el('listSummary').textContent=[visible.length+' 笔',!insuranceOnly&&sum('insurance')?'保险与年金 ¥'+money(sum('insurance')):'',sum('transfers')?'转账 ¥'+money(sum('transfers')):''].filter(Boolean).join('  ·  ');
  el('allDays').setAttribute('aria-pressed',String(!day));
  return visible;
}
