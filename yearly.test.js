import test from 'node:test';
import assert from 'node:assert/strict';
import {annualRows} from './yearly.js';

const entry=(category,amount,date,kind='expense',merchant='保险')=>({category,amount,date,kind,merchant});

test('年缴预算不平摊，年度净缴费独立于选中月份，排除体检、转账、养老金及跨年流水',()=>{
  const state={plans:{2026:{categories:[
    {id:'criticalIllness',name:'重疾保障',annual:12000},
    {id:'premiumMedical',name:'高端医疗险',annual:4500},
    {id:'annuity',annual:0},
    {id:'food',annual:3000}
  ]}},transactions:[
    entry('criticalIllness',8000,'2026-04-01'),
    entry('criticalIllness',5000,'2026-12-31'),
    entry('criticalIllness',1000,'2026-12-03','refund'),
    entry('premiumMedical',100,'2026-12-02','expense','保险前检查'),
    entry('premiumMedical',200,'2026-12-03','transfer'),
    entry('premiumMedical',200,'2025-12-31'),
    entry('premiumMedical',200,'2027-01-01'),
    entry('pension',500,'2026-01-01','expense','减税保险')
  ]};
  assert.deepEqual(annualRows(state,'2026-12'),[
    {id:'criticalIllness',name:'重疾保障',paid:12000,monthly:4000,budget:12000},
    {id:'premiumMedical',name:'高端医疗险',paid:0,monthly:0,budget:4500}
  ]);
  assert.equal(annualRows(state,'2026-01')[0].paid,12000);
  assert.equal(annualRows(state,'2026-01')[0].monthly,0);
});

test('无年度预算也保留两份年金，跨月全额退款仍可查看当月净额',()=>{
  const state={plans:{},transactions:[
    entry('annuity',500,'2026-01-01'),
    entry('annuity',500,'2026-03-01','refund'),
    entry('annuityAIA',800,'2026-03-05')
  ]};
  assert.deepEqual(annualRows(state,'2026-03'),[
    {id:'annuity',name:'大都会年金',paid:0,monthly:-500,budget:0},
    {id:'annuityAIA',name:'友邦年金',paid:800,monthly:800,budget:0}
  ]);
});
