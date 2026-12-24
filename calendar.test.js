import test from 'node:test';
import assert from 'node:assert/strict';
import {monthGrid,heatLevel} from './calendar.js';
import {monthlySummary} from './dashboard.js';
test('星期一开头，跨年与闰月正确',()=>{
  assert.equal(monthGrid('2024-01',[]).offset,0);
  assert.equal(monthGrid('2024-02',[]).days.length,29);
  assert.equal(monthGrid('2025-02',[]).days.length,28);
  assert.equal(monthGrid('2026-11',[]).offset,6);
  assert.equal(monthGrid('2026-12',[]).days.at(-1).date,'2026-12-31');
});
test('明细合并同日消费、保险、年金及退款，转账独立，概览仍分列保费',()=>{
  const entry=(amount,kind='expense',category='food',date='2026-12-01')=>({date,category,amount,kind});
  const tx=[
    entry(400),entry(20,'refund'),entry(300,'transfer','cmbFunding'),
    entry(600,'expense','annuityAIA'),entry(250,'expense','premiumMedical'),
    entry(50,'refund','premiumMedical'),entry(500,'refund','food','2026-12-02'),
    entry(88,'expense','food','2026-11-30')
  ];
  const {days}=monthGrid('2026-12',tx);
  assert.deepEqual(days[0],{date:'2026-12-01',spent:1180,transfers:300,count:6});
  assert.equal(days[1].spent,-500);
  const m=monthlySummary(tx,'2026-12');
  assert.equal(m.premiums,800);
  assert.equal(m.spent,-120);
  assert.equal(days.reduce((sum,d)=>sum+d.spent,0),m.spent+m.premiums);
});
test('仅有保费或年金的日期也按净支出显示热力，转账不影响色阶',()=>{
  const {days}=monthGrid('2026-12',[
    {date:'2026-12-01',category:'criticalIllness',kind:'expense',amount:100001},
    {date:'2026-12-02',category:'annuity',kind:'expense',amount:10001},
    {date:'2026-12-02',category:'annuity',kind:'refund',amount:5001},
    {date:'2026-12-03',category:'cmbFunding',kind:'transfer',amount:100001}
  ]);
  assert.deepEqual(days.slice(0,3).map(d=>heatLevel(d.spent)),[6,1,0]);
});
test('热力色阶按分计算，零消费和退款留白，跨月标准固定',()=>{
  assert.deepEqual([-1,0,1,5000,5001,10000,10001,20000,20001,50000,50001,100000,100001].map(heatLevel),
    [0,0,1,1,2,2,3,3,4,4,5,5,6]);
});
