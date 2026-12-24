import test from 'node:test';
import assert from 'node:assert/strict';
import {insurance} from './insurance.js';

const opening = () => ({
  date: '2025-01-01', paid: '150', aiaPaid: '50', value: '',
  premiumOffset: {annuity: 0, annuityAIA: 0}
});
const end = '2025-01-31';
const entry = (id, category, amount, kind = 'expense', date = '2025-01-10') =>
  ({id, category, amount, kind, date, merchant: '测试', note: ''});

test('起止日期均计入，跨期记录不计，年金退款按所属保单抵扣', () => {
  const data = opening();
  const tx = [
    entry('old', 'annuity', 10000, 'expense', '2024-12-31'),
    entry('first', 'annuity', 2001, 'expense', data.date),
    entry('refund', 'annuity', 501, 'refund'),
    entry('aia', 'annuityAIA', 3200),
    entry('last', 'annuityAIA', 211, 'refund', end),
    entry('future', 'annuityAIA', 8000, 'expense', '2025-02-01')
  ];
  const {paid, met, aia, amount} = insurance(data, tx, end);
  assert.deepEqual({paid, met, aia, amount}, {paid: 19489, met: 11500, aia: 7989, amount: 19489});
});

test('期初已含两份保费，抵消后不重复累计，改账和删除后重算', () => {
  const data = {...opening(), premiumOffset: {annuity: 1200, annuityAIA: 501}};
  const tx = [
    entry('met', 'annuity', 1200, 'expense', data.date),
    entry('aia', 'annuityAIA', 501, 'expense', data.date)
  ];
  const totals = () => {
    const {paid, met, aia} = insurance(data, tx, end);
    return [paid, met, aia];
  };
  assert.deepEqual(totals(), [15000, 10000, 5000]);
  tx[0].amount = 1250;
  assert.deepEqual(totals(), [15050, 10050, 5000]);
  tx.pop();
  assert.deepEqual(totals(), [14549, 10050, 4499]);
  assert.deepEqual(totals(), [14549, 10050, 4499]);
});

test('现金价值留空时用累计保费，明确填写零或其他金额时只按现金价值计资产', () => {
  const tx = [entry('aia', 'annuityAIA', 101)];
  for (const [value, expected] of [['', 15101], ['0', 0], ['12.34', 1234]]) {
    const result = insurance({...opening(), value}, tx, end);
    assert.equal(result.paid, 15101);
    assert.equal(result.amount, expected);
  }
});

test('普通支出、非年金保险退款和转账均不改变累计保费', () => {
  const tx = [
    entry('food', 'food', 1200),
    entry('medical', 'medical', 300, 'refund'),
    entry('transfer', 'annuityAIA', 4700, 'transfer')
  ];
  const {paid, met, aia} = insurance(opening(), tx, end);
  assert.deepEqual([paid, met, aia], [15000, 10000, 5000]);
});

test('旧记录缺少友邦拆分时，两类年金仍计入总额', () => {
  const data = opening();
  delete data.aiaPaid;
  const tx = [entry('met', 'annuity', 110), entry('aia', 'annuityAIA', 220)];
  const {paid, amount} = insurance(data, tx, end);
  assert.equal(paid, 15330);
  assert.equal(amount, 15330);
});

import {coverageTotals,insurancePayment} from './insurance.js';
test('保障险逐项展示，不混入年金或将体检和个人养老金计作保费',()=>{
 const tx=[
   ['premiumMedical','医疗保险'],['premiumMedical','保险前检查'],['criticalIllness','重疾'],
   ['criticalIllness','保险'],['pension','减税保险'],['pension','个人养老金'],['annuity','年金']
 ].map(([category,merchant],i)=>({...entry(String(i),category,100),merchant}));
 assert.deepEqual(coverageTotals(tx,'2025'),[['医疗险',100],['重疾险',100],['其他保险',100],['减税保险',100]]);
 assert.equal(tx.filter(insurancePayment).length,5);
 assert.equal(insurance(opening(),tx,end).paid,15100);
});
