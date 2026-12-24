import {test} from 'node:test';
import assert from 'node:assert/strict';
import {budgetValues,reviseBudget} from './budget.js';

const plan={
  income:180000,savings:34000,paidYear:{annuity:10000},
  paidMonths:{'2026-11':{mortgage:13000}},
  categories:[
    {id:'annuity',annual:10000,name:'年金甲',period:'annual'},
    {id:'annuityAIA',annual:20000,name:'年金乙',period:'annual'},
    {id:'food',annual:30000,name:'餐饮',period:'monthly',note:'保留'}
  ]
};
test('修改基础预算时年金只计一次，不改原计划、年缴确认和其他元数据',()=>{
  const original=structuredClone(plan);
  assert.deepEqual(budgetValues(plan),{income:180000,target:64000});
  const next=reviseBudget(plan,'2000','640',new Map([['annuity','109.99'],['food','321.09']]));
  assert.equal(next.savings,33001);
  assert.deepEqual(budgetValues(next),{income:200000,target:64000});
  assert.deepEqual(next.paidYear,plan.paidYear);
  assert.deepEqual(next.paidMonths,plan.paidMonths);
  assert.deepEqual(next.categories[2],{...plan.categories[2],annual:32109});
  assert.deepEqual(plan,original);
});
test('拒绝低于年金总额的储蓄目标和非法金额',()=>{
  assert.throws(()=>reviseBudget(plan,'1800','299.99',new Map()),/储蓄目标/);
  assert.throws(()=>reviseBudget(plan,'1800','640',new Map([['food','-1']])));
  assert.throws(()=>reviseBudget(plan,'1800','640',new Map([['food','']])));
  assert.equal(reviseBudget(plan,'1800','300',new Map()).savings,0);
});
