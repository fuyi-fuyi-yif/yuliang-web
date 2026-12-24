import test from 'node:test';
import assert from 'node:assert/strict';
import {balances} from './balances.js';
import {parseStocks} from './market.js';

test('余额起算日已入账金额抵消，忽略转账、早期与未来流水，修改删除重算',()=>{
  const asset={date:'2025-01-02',linkCash:true,offset:100,cash:'30'};
  const entries=['01','02','02','03','03','05'].map((day,i)=>({
    date:'2025-01-'+day,amount:100,kind:i===3?'refund':i===4?'transfer':'expense'
  }));
  const cash=()=>balances(asset,entries,'2025-01-04').cash;
  assert.equal(cash(),3000);
  entries[2].amount=200;
  assert.equal(cash(),2900);
  entries.splice(2,1);
  assert.equal(cash(),3100);
  assert.equal(cash(),3100);
});
test('贷款只影响负债，重算不重复扣款',()=>{
  const a={cash:'1',date:'2025-02-01',autoLoan:true,mortgage:'100',day:'6',rate:'3',payment:'10'};
  assert.deepEqual(balances(a,[],'2025-02-06'),{cash:100,adjustment:0,mortgage:9025});
  assert.equal(balances(a,[],'2025-02-06').mortgage,9025);
});
test('行情校验证券代码、日期、金额，不执行返回的脚本',()=>{
  const line=(id,code,p)=>'v_'+id+'="1~x~'+code+'~'+p+'~'.repeat(27)+'20250101120000~";';
  assert.deepEqual(parseStocks(line('usMU','MU.OQ','10.12')+line('sh600036','600036','-1')),
    {usPrice:{value:'10.12',clock:'12:00',date:'2025-01-01'}});
  assert.deepEqual(parseStocks(line('usMU','X','10')), {});
});
