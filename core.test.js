import test from 'node:test';import assert from 'node:assert/strict';import {blank,validate,cents,signed,rows,flexible} from './core.js';
const tx=(over={})=>({id:'a',date:'2026-11-01',merchant:'测试',amount:123,category:'food',kind:'expense',note:'',...over});
test('金额按分解析，不允许负值或超限',()=>{assert.equal(cents('10.01'),1001);assert.equal(cents('0.29'),29);for(const n of ['-1','1.001','1e3','1000000001'])assert.throws(()=>cents(n));});
test('退款抵扣，转账不计入',()=>{assert.equal(signed(tx()),123);assert.equal(signed(tx({kind:'refund'})),-123);assert.equal(signed(tx({kind:'transfer'})),0);});
test('有效备份保留附加字段并独立复制',()=>{const x=blank('2026');x.transactions=[tx()];x.appliedCorrections=['test-marker'];x.custom={flag:true};const y=validate({state:x});assert.deepEqual(y,x);y.transactions[0].amount=10;assert.equal(x.transactions[0].amount,123);});
test('拒绝错误日期、未知分类、重复 ID、零金额',()=>{for(const over of [{date:'2026-02-30'},{date:'2026-13-01'},{category:'missing'},{amount:0},{amount:1.5}]){const x=blank('2026');x.transactions=[tx(over)];assert.throws(()=>validate(x));}const x=blank('2026');x.transactions=[tx(),tx()];assert.throws(()=>validate(x));x.transactions[1].id='b';assert.equal(validate(x).transactions.length,2);});
test('月均整数余数与超支占用自由预算',()=>{const x=blank('2026');x.plans['2026'].income=24000;x.plans['2026'].categories[0].annual=12001;x.transactions=[tx({date:'2026-01-01',amount:1501})];const r=rows(x,'2026-01');assert.equal(r.find(i=>i.id==='food').budget,1001);assert.equal(flexible(r),500);});
test('年底共享专项和两月分配兼容原账本',()=>{const x=blank('2026');x.plans['2026'].categories.push({id:'heat',name:'专项',annual:300,period:'annual'});x.remainingPlan={items:[{id:'heat',name:'专项',amount:300},{id:'weekday',name:'工作日',amount:4400},{id:'free',name:'自由',amount:2000}]};x.transactions=[tx({category:'heat',date:'2026-10-28',amount:300})];assert.equal(rows(x,'2026-11').find(i=>i.id==='heat').spent,300);assert.equal(rows(x,'2026-12').find(i=>i.id==='heat').spent,300);assert.equal(rows(x,'2026-11').find(i=>i.id==='weekday').budget,2100);assert.equal(rows(x,'2026-12').find(i=>i.id==='weekday').budget,2300);assert.equal(rows(x,'2026-11').find(i=>i.id==='pension').budget,100000);});

import {calculate} from './assets.js';
const sample = {
  format:'yuliang-assets-1',date:'2025-01-01',cash:'100',other:'',home:'',
  cn:'5',cnPrice:'1.01',us:'2',usPrice:'1.25',fx:'6.7891',paid:'240',value:'',
  card:'20',loan:'',mortgage:'200',debt:''
};
test('资产折算至分，负债仅从净资产扣除，保费不重复计入',()=>{
  const t=calculate(sample);
  assert.equal(t.total,36202);
  assert.equal(t.net,14202);
  assert.equal(calculate({...sample,value:'80',home:'1000'}).net,98202);
});
test('拒绝缺少汇率、负金额、无效日期和账本文件',()=>{
  for(const change of [{fx:''},{cash:'-1'},{date:'2025-02-30'},{us:'0.5'},{format:''}])
    assert.throws(()=>calculate({...sample,...change}));
});
