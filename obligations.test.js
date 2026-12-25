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

test('仅确认年度缴清时不把预算当作实付，次年不继承缴清状态',()=>{
  const completedFees={property:true,bilibili:true,taobao:true,ximalaya:true};
  const fees=Object.keys(completedFees).map(id=>({id,annual:5000,period:'annual'}));
  const book={plans:{2026:{categories:fees,completedFees},2027:{categories:fees}},transactions:[]};
  for(const month of ['2026-12','2027-01']){
    const {annual}=splitCategories(book,month,fees);
    for(const {id} of fees){
      const row=annual.find(item=>item.id===id);
      assert.ok(row,id);
      assert.equal(row.paid,0,id);
      assert.equal(row.monthly,0,id);
      if(month==='2026-12')assert.equal(row.complete,true,id);
      else assert.ok(!row.complete,id);
    }
  }
});

test('年度方块按真实流水更新，退款抵销，删除后回到原先手工确认',()=>{
  const fees=[{id:'property',annual:5000}];
  const book={plans:{2026:{categories:fees,completedFees:{property:true}}},transactions:[]};
  const row=()=>splitCategories(book,'2026-12',fees).annual[0];
  const t={date:'2026-01-01',kind:'expense',category:'property',amount:5000};
  book.transactions.push(t);
  assert.equal(row().paid,5000);
  t.amount=4000;
  assert.equal(row().paid,4000);
  book.transactions.push({...t,kind:'refund'});
  assert.equal(row().paid,0);
  assert.ok(!row().complete);
  book.transactions=[];
  assert.ok(row().complete);
});

test('次年延续房贷计划及减税保险入口，不预填金额和缴费记录',()=>{
  const next=splitCategories({...state,plans:{2027:{categories:[]}}},'2027-01',[]);
  assert.equal(next.loan.budget,2400);
  assert.equal(next.loan.paid,0);
  const tax=next.annual.find(row=>row.id==='tax');
  assert.equal(tax.paid,0);
  assert.equal(tax.budget,0);
  assert.equal(tax.monthly,0);
});
