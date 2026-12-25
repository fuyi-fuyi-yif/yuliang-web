import {signed} from './core.js';
import {coverType,insurancePayment} from './insurance.js';
import {grouped} from './types.js';
import {annualRows,isAnnualFee} from './yearly.js';

const order=['annuity','annuityAIA','pension','criticalIllness','premiumMedical','tax','property','heat','bilibili','taobao','ximalaya','spotify'];
export function paymentStatus(row){
  if(row.complete||row.confirmed||row.budget>0&&row.paid>=row.budget)return '已缴清';
  return row.paid>0?'已缴费':'未见缴费';
}
const sum=tx=>tx.reduce((n,t)=>n+signed(t),0);
export function feeEntries(state,year,id){
  return state.transactions.filter(t=>{
    if(!t.date.startsWith(year+'-')||t.kind==='transfer')return false;
    if(id==='tax')return coverType(t)==='减税保险';
    if(t.category!==id)return false;
    if(id==='pension')return !coverType(t);
    return !['premiumMedical','criticalIllness'].includes(id)||insurancePayment(t);
  });
}
export function splitCategories(state,month,rows){
  const year=month.slice(0,4),plan=state.plans[year];
  const all=state.transactions.filter(t=>t.date.startsWith(year+'-')&&t.kind!=='transfer');
  const current=all.filter(t=>t.date.startsWith(month));
  const daily=grouped(rows.filter(r=>r.id!=='mortgage'&&r.id!=='pension'&&r.id!=='taxInsurance'&&!isAnnualFee(r.id)));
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
  const loan=mortgage||recorded.length||payment||due>0?{
    paid:payment??sum(recorded),recorded:recorded.length>0,
    budget:due,confirmed:payment!==null
  }:null;
  const annual=annualRows(state,month);
  const pension=plan?.categories.find(c=>c.id==='pension');
  const deposits=feeEntries(state,year,'pension');
  if(pension||deposits.length)annual.push({
    id:'pension',name:'个人养老金',budget:pension?.annual||0,
    paid:sum(deposits),monthly:sum(deposits.filter(t=>t.date.startsWith(month))),
    complete:year==='2026'&&!!state.remainingPlan?.pensionPaidThroughYear
  });
  const tax=feeEntries(state,year,'tax');
  const taxBudget=plan?.categories.find(c=>c.id==='taxInsurance')?.annual||0;
  const priorTax=feeEntries(state,String(Number(year)-1),'tax');
  if(tax.length||taxBudget||plan&&sum(priorTax)>0)annual.push({id:'tax',name:'减税保险',budget:taxBudget,paid:sum(tax),monthly:sum(tax.filter(t=>t.date.startsWith(month)))});
  for(const row of annual){
    // 用户只确认已缴时不补金额。有实际流水则优先显示净额，包括全额退款。
    if(feeEntries(state,year,row.id).length){
      if(row.complete)row.complete=false;
      continue;
    }
    if(plan?.completedFees?.[row.id]===true)row.complete=true;
    const value=plan?.paidYear?.[row.id];
    if(Number.isSafeInteger(value)&&value>0&&row.paid<value){
      row.paid=value;
      row.confirmed=true;
    }
  }
  annual.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
  return {daily,loan,annual};
}
