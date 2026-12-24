import {signed} from './core.js';
import {insurancePayment,policies} from './insurance.js';

const coverNames={criticalIllness:'重疾险',premiumMedical:'高端医疗险',...policies};
// 年度预算也包含衣物、旅行等日常开支；仅列实际按年缴费的项目。
const annualNames={...coverNames,property:'物业费',heat:'采暖费',bilibili:'B站大会员',
  taobao:'淘宝88VIP',ximalaya:'喜马拉雅',spotify:'Spotify'};

export const isAnnualFee=id=>Object.hasOwn(annualNames,id);

// 仅汇总选中自然年的真实缴费，全年预算不按月分摊。
export function annualRows(state,month){
  const year=month.slice(0,4);
  const categories=state.plans[year]?.categories??[];
  const rows=new Map();
  function add(id){
    const plan=categories.find(c=>c.id===id);
    const row={id,name:plan?.name||annualNames[id],paid:0,monthly:0,budget:plan?.annual??0};
    rows.set(id,row);
    return row;
  }
  for(const id of Object.keys(annualNames)){
    if(id==='spotify')continue; // 已停订，只有当年出现实际流水时才展示。
    if(state.plans[year]?.completedFees?.[id]===true||categories.some(c=>c.id===id&&c.annual>0))add(id);
  }
  for(const t of state.transactions){
    if(!t.date.startsWith(year+'-')||t.kind==='transfer'||
      !isAnnualFee(t.category))continue;
    if(Object.hasOwn(coverNames,t.category)&&!insurancePayment(t))continue;
    const row=rows.get(t.category)??add(t.category);
    const amount=signed(t);
    row.paid+=amount;
    if(t.date.startsWith(month+'-'))row.monthly+=amount;
  }
  return [...rows.values()];
}
