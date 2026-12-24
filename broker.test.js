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
const trade={date:end,category:'cmbTrade',amount:1300000,unitPrice:4200,shares:300,kind:'transfer'};
test('招行单笔转入并买入，仅扣一次现金，剩余资金计入证券余额',()=>{
  validateBroker({transactions:[trade]});
  assert.equal(signed(trade),0);
  assert.deepEqual(brokerView({...data,cn:'0'},[trade],null,end),{
    funded:1300000,used:1260000,available:40000,added:300,shares:300,debit:1300000
  });
  const merged=brokerView(data,[...tx,trade],basis,end);
  assert.equal(merged.available,42000);
  assert.equal(merged.shares,310);
  assert.equal(merged.debit,1300000);
  assert.deepEqual(brokerView(data,[...tx,trade],basis,data.date),brokerView(data,tx,basis,end));
});
test('招行复合交易按分重算，快照当日已记余额与持股不重复扣加',()=>{
  const edited={...trade,unitPrice:4277};
  const view=brokerView({...data,date:end,cn:'310',fundingOffset:1300000,buyOffset:300},[...tx,edited],basis,end);
  assert.equal(view.available,2000+16900);
  assert.equal(view.debit,0);
  assert.equal(view.shares,310);
});
test('招行转入额和股价限正整数分、股数限正整数，校验总价上限',()=>{
  for(const key of ['amount','unitPrice','shares']){
    for(const value of [undefined,0,-1,0.1,'1',Infinity,1e11+1]){
      assert.throws(()=>validateBroker({transactions:[{...trade,[key]:value}]}));
    }
  }
  assert.throws(()=>validateBroker({transactions:[{...trade,unitPrice:1e9}]}),/总额/);
});
