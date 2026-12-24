import {signed} from './core.js';
import {coverType,insurancePayment} from './insurance.js';
import {annualRows} from './yearly.js';

const special=new Set(['mortgage','pension','annuity','annuityAIA','premiumMedical','criticalIllness']);
const sum=tx=>tx.reduce((n,t)=>n+signed(t),0);
export function splitCategories(state,month,rows){
  const year=month.slice(0,4),plan=state.plans[year];
  const all=state.transactions.filter(t=>t.date.startsWith(year+'-')&&t.kind!=='transfer');
  const current=all.filter(t=>t.date.startsWith(month));
  const daily=rows.filter(r=>!special.has(r.id));
  for(const id of ['premiumMedical','criticalIllness']){
    const extra=current.filter(t=>t.category===id&&!insurancePayment(t));
    if(extra.length)daily.push({id,name:'非保费支出 · '+(plan?.categories.find(c=>c.id===id)?.name||'检查'),spent:sum(extra),budget:0,extra:true});
  }
  const mortgage=plan?.categories.find(c=>c.id==='mortgage');
  const recorded=current.filter(t=>t.category==='mortgage');
  const confirmed=plan?.paidMonths?.[month]?.mortgage;
  const payment=Number.isSafeInteger(confirmed)&&confirmed>0?confirmed:null;
  const schedule=state.mortgageSchedule;
  const due=schedule&&month>=schedule.from&&Number.isSafeInteger(schedule.amount)&&schedule.amount>0
    ?schedule.amount:Math.round((mortgage?.annual||0)/12);
  const loan=mortgage||recorded.length||payment?{
    paid:payment??sum(recorded),recorded:recorded.length>0,
    budget:due,confirmed:payment!==null
  }:null;
  const annual=annualRows(state,month);
  const pension=plan?.categories.find(c=>c.id==='pension');
  const deposits=all.filter(t=>t.category==='pension'&&!coverType(t));
  if(pension||deposits.length)annual.push({
    id:'pension',name:'个人养老金',budget:pension?.annual||0,
    paid:sum(deposits),monthly:sum(deposits.filter(t=>t.date.startsWith(month))),
    complete:year==='2026'&&!!state.remainingPlan?.pensionPaidThroughYear
  });
  const tax=all.filter(t=>coverType(t)==='减税保险');
  if(tax.length)annual.push({id:'tax',name:'减税保险',budget:0,paid:sum(tax),monthly:sum(tax.filter(t=>t.date.startsWith(month)))});
  for(const row of annual){
    const value=plan?.paidYear?.[row.id];
    if(Number.isSafeInteger(value)&&value>0&&row.paid<value){
      row.paid=value;
      row.confirmed=true;
    }
  }
  return {daily,loan,annual};
}
