import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitCategories} from './obligations.js';
const categories=['pension','annuity','mortgage','food'].map(id=>({id,annual:12000}));
const state={
  plans:{2026:{categories,paidYear:{pension:12000,annuity:12000},paidMonths:{'2026-12':{mortgage:2400}}},2027:{categories}},
  mortgageSchedule:{from:'2026-12',amount:2400},remainingPlan:{pensionPaidThroughYear:true},
  transactions:[
    {date:'2026-11-01',category:'pension',merchant:'减税保险',kind:'expense',amount:300},
    {date:'2026-12-01',category:'premiumMedical',merchant:'保险前检查',kind:'expense',amount:560}
  ]
};
test('养老金与减税保险独立，年度确认不补造流水，检查费留在本月',()=>{
  const {annual,daily}=splitCategories(state,'2026-12',categories);
  assert.deepEqual(annual.map(r=>[r.id,r.paid,r.monthly]),[['annuity',12000,0],['pension',12000,0],['tax',300,0]]);
  assert.deepEqual(daily.map(r=>r.id),['food','premiumMedical']);
  assert.equal(daily[1].spent,560);
  assert.equal(state.transactions.length,2);
});
test('月供与本月已还状态跨年分离，年度确认不延续至下一年',()=>{
  const current=splitCategories(state,'2026-12',categories),next=splitCategories(state,'2027-01',categories);
  assert.equal(current.loan.paid,2400);
  assert.equal(next.loan.budget,2400);
  assert.equal(next.loan.confirmed,false);
  assert.equal(next.loan.paid,0);
  assert(next.annual.every(row=>!row.paid&&!row.complete));
});

test('年度缴清标记跨月保留，具体年费不再重复占日常预算',()=>{
  const fees=['heat','taobao','spotify','subscriptions'].map(id=>({id,annual:300}));
  const year={...state.plans[2026],categories:[...categories,...fees]};
  const result=splitCategories({...state,plans:{2026:year}},'2026-01',fees);
  assert.deepEqual(result.daily.map(row=>row.id),['subscriptions']);
  assert.deepEqual(result.annual.filter(row=>row.confirmed).map(row=>row.id),['annuity','pension']);
  assert(!result.annual.some(row=>row.id==='spotify'));
});
