import test from 'node:test';
import assert from 'node:assert/strict';
import {matches,primaryOptions,subOptions,sectionOf,grouped} from './types.js';

test('衣物大类汇总历史预算和新增支出，不修改细项',()=>{
  const rows=[{id:'summer',budget:200,spent:100},{id:'shoes',budget:300,spent:-20},{id:'clothes',budget:0,spent:50}];
  assert.deepEqual(grouped(rows),[{id:'clothes',name:'衣物鞋袜',budget:500,spent:130}]);
  assert.equal(rows[0].spent,100);
  assert.equal(primaryOptions(rows).filter(c=>c.id==='clothes').length,1);
  assert(!primaryOptions(rows).some(c=>c.id==='summer'));
  assert(subOptions([],'clothes').some(c=>c.id==='shoes'));
  assert(matches({category:'summer'},'clothes'));
  assert(!matches({category:'summer'},'clothes','shoes'));
});
test('保险年金过滤按实际缴费识别，排除体检且按重疾分类识别旧记录',()=>{
  const key=':insurance';
  assert(matches({category:'annuityAIA'},key));
  assert(matches({category:'pension',merchant:'减税保险'},key,'pension'));
  assert(!matches({category:'premiumMedical',merchant:'保险前检查'},key));
  const critical={category:'criticalIllness',merchant:'保险'};
  assert(matches(critical,key,'criticalIllness'));
  assert(!matches({...critical,merchant:'重疾险体检'},key,'criticalIllness'));
});
test('二级分类和证券快捷入口均可回填',()=>{
  for(const id of ['cmbBuy','annuity','premiumMedical','shoes','gas','taobao','weekday']){
    const key=sectionOf(id);
    assert(subOptions([{id,name:'测试'}],key).some(c=>c.id===id));
    assert(matches({category:id},key,id));
  }
});
