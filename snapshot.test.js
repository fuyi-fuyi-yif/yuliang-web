import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSnapshot} from './assets.js';
import {brokerView} from './broker.js';
import {balances} from './balances.js';
import {insurance} from './insurance.js';

const date='2025-01-01';
const data={format:'yuliang-assets-1',date,cash:'100',home:'',other:'',cn:'2',cnPrice:'10',us:'',usPrice:'',fx:'',card:'',loan:'',debt:'',mortgage:'',paid:'10',value:''};
const book={transactions:[
  {category:'annuity',date,kind:'expense',amount:1000},
  {category:'cmbTrade',date,kind:'transfer',amount:2100,unitPrice:1000,shares:2}
]};
test('恢复起算快照不重复计入同日年金、持股与支出',()=>{
  const snapshot=prepareSnapshot(data,book);
  const account=brokerView(snapshot,book.transactions,null,date);
  assert.equal(account.shares,2);
  assert.equal(account.debit,0);
  assert.equal(balances(snapshot,book.transactions,date).cash,10000);
  assert.equal(insurance(snapshot,book.transactions,date).paid,1000);
  const added={transactions:[...book.transactions,{date,kind:'expense',category:'food',amount:500}]};
  assert.deepEqual(prepareSnapshot(snapshot,added),snapshot);
  assert.equal(balances(snapshot,added.transactions,date).cash,9500);
});
test('无效资产快照必须在恢复之前拒绝',()=>{
  for(const bad of [{format:'other'},{cash:'wrong'},{buyOffset:-1},{offset:0.1},{date:'2025-02-30'},{autoLoan:'true'}])
    assert.throws(()=>prepareSnapshot({...data,...bad},book));
});
