import test from 'node:test';
import assert from 'node:assert/strict';
import {monthGrid} from './calendar.js';
import {monthlySummary} from './dashboard.js';
test('星期一开头，跨年与闰月正确',()=>{
  assert.equal(monthGrid('2024-01',[]).offset,0);
  assert.equal(monthGrid('2024-02',[]).days.length,29);
  assert.equal(monthGrid('2025-02',[]).days.length,28);
  assert.equal(monthGrid('2026-11',[]).offset,6);
  assert.equal(monthGrid('2026-12',[]).days.at(-1).date,'2026-12-31');
});
test('日历和概览使用同一口径，跨月、年金及转账不混入消费',()=>{
  const entry=(amount,kind='expense',category='food',date='2026-12-01')=>({date,category,amount,kind});
  const tx=[entry(400),entry(20,'refund'),entry(300,'transfer','cmbFunding'),entry(600,'expense','annuityAIA'),entry(500,'refund','food','2026-12-02'),entry(88,'expense','food','2026-11-30')];
  const {days}=monthGrid('2026-12',tx);
  assert.deepEqual(days[0],{date:'2026-12-01',spent:380,insurance:600,transfers:300,count:4});
  const m=monthlySummary(tx,'2026-12');
  assert.deepEqual(days.map(d=>d.spent),m.days);
  assert.equal(m.premiums,600);assert.equal(m.spent,-120);
});
import {heatLevel} from './calendar.js';
test('热力色阶按分计算，零消费和退款留白，跨月标准固定',()=>{
  assert.deepEqual([-1,0,1,5000,5001,10000,10001,20000,20001,50000,50001,100000,100001].map(heatLevel),
    [0,0,1,1,2,2,3,3,4,4,5,5,6]);
});
