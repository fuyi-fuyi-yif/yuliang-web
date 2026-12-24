import {cents,signed} from './core.js';

export const policies={annuity:'大都会年金',annuityAIA:'友邦年金'};

export function premiums(tx,start,end){
  const totals={annuity:0,annuityAIA:0};
  for(const t of tx){
    if(t.date>=start&&t.date<=end&&Object.hasOwn(totals,t.category))totals[t.category]+=signed(t);
  }
  return totals;
}

// 起算日当天已结算的年金从增量中抵消。保单现金价值不随保费等额变化。
export function insurance(data,tx,end){
  const start=data.premiumStart||data.date;
  if(!/^20\d{2}-\d{2}-\d{2}$/.test(start)||isNaN(Date.parse(start))||
    new Date(start).toISOString().slice(0,10)!==start||start>end)throw Error('请检查年金起算日');
  const changes=premiums(tx,start,end);
  for(const key of Object.keys(changes)){
    const offset=data.premiumOffset?.[key]??0;
    if(!Number.isSafeInteger(offset)||Math.abs(offset)>1e15)throw Error('年金期初数据无效');
    changes[key]-=offset;
  }
  const initial=cents(data.paid||'0');
  const split=!!data.aiaPaid||!initial;
  const baseAia=cents(data.aiaPaid||'0');
  if(baseAia>initial)throw Error('友邦期初保费不能超过年金合计');
  const aia=split?baseAia+changes.annuityAIA:null;
  const met=split?initial-baseAia+changes.annuity:null;
  const paid=initial+changes.annuity+changes.annuityAIA;
  const actual=data.value!==''&&data.value!=null;
  const amount=actual?cents(data.value):Math.max(0,paid);
  return {paid,aia,met,amount,actual,changes,start,initial};
}

// 保障类缴费仅用于现金流展示，不并入年金估值。
export function coverType(t){
  const name=(t.merchant||"").trim();
  if(/检查|体检/.test(name))return '';
  if(t.category==='taxInsurance')return '减税保险';
  if(t.category==='pension'&&/保险|保费/.test(name))return '减税保险';
  if(t.category==='premiumMedical')return '医疗险';
  if(t.category==='criticalIllness')return '重疾险';
  return '';
}
export function insurancePayment(t){
  return Object.hasOwn(policies,t.category)||!!coverType(t);
}
export function coverageTotals(tx,year){
  const totals=new Map();
  for(const t of tx){
    if(!t.date.startsWith(year+'-')||t.kind==='transfer')continue;
    const label=coverType(t);
    if(label)totals.set(label,(totals.get(label)||0)+signed(t));
  }
  return [...totals];
}
