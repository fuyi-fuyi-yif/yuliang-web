import test from 'node:test';
import assert from 'node:assert/strict';
import {brokerView,validateBroker} from './broker.js';
import {signed} from './core.js';
const data={date:'2025-02-01',cn:'10',linkCash:true};
const basis={date:data.date,used:18000,shares:10};
const tx=['2025-01-05',data.date].map(date=>({date,category:'cmbFunding',amount:10000,kind:'transfer',reconciled:true}));
const end='2025-03-01';
test('历史入金不重复扣款，期初股数只计一次',()=>{
 const a=brokerView(data,tx,basis,end);
 assert.equal(a.available,2000);
 assert.equal(a.debit,0);
 assert.equal(a.shares,10);
 assert.equal(tx.reduce((v,t)=>v+signed(t),0),0);
});
test('转入、买入、修改及删除按流水重新计算',()=>{
 const next=[...tx,{date:end,category:'cmbFunding',amount:3000,kind:'transfer'},{date:end,category:'cmbBuy',amount:4400,shares:2,kind:'transfer'}];
 const view=()=>brokerView(data,next,basis,end);
 assert.equal(view().debit,3000);
 assert.equal(view().available,600);
 assert.equal(view().shares,12);
 next[3].amount=4100;
 assert.equal(view().available,900);
 next.pop();assert.equal(view().shares,10);
 assert.equal(view().available,5000);
 assert.equal(brokerView(data,next,basis,data.date).available,2000);
});
test('拒绝不规范的买入和转入',()=>{
 for(const bad of [{category:'cmbBuy',kind:'transfer',shares:0},{category:'cmbFunding',kind:'expense'}])
   assert.throws(()=>validateBroker({transactions:[bad]}));
});
