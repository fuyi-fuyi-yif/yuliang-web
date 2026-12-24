import {coverType,insurancePayment,policies} from './insurance.js';
import {trading} from './broker.js';

const details={
  spring:'春秋衣物',summer:'夏装',winter:'冬装',shoes:'鞋子',underwear:'内衣袜子',clothesOther:'其他衣物',
  water:'水费',electricity:'电费',gas:'燃气',bilibili:'B站大会员',taobao:'淘宝88VIP',ximalaya:'喜马拉雅'
};
export const defaults={
  ...details,
  clothes:'衣物鞋袜',utilities:'水电燃气',subscriptions:'会员订阅',
  property:'物业费',heat:'采暖费',pension:'个人养老金',taxInsurance:'减税保险',
  premiumMedical:'高端医疗险',criticalIllness:'重疾险',...policies
};
const families={
  clothes:['spring','summer','winter','shoes','underwear','clothesOther'],
  utilities:['water','electricity','gas'],
  subscriptions:['spotify','bilibili','taobao','ximalaya']
};
const aliases=new Map(Object.entries(families).flatMap(([id,items])=>items.map(item=>[item,id])));
export const typeOf=id=>aliases.get(id)??id;
export function matches(t,key,sub=""){
  if(key===':insurance'&&sub==='taxInsurance')return coverType(t)==='减税保险';
  if(key==='pension'&&coverType(t)==='减税保险')return false;
  if(key===':insurance'&&sub==='criticalIllness')return coverType(t)==='重疾险';
  if(sub&&sub!==t.category)return false;
  if(key===':insurance')return insurancePayment(t);
  return !key||sectionOf(t.category)===key||typeOf(t.category)===key;
}
export function grouped(items){
  const result=new Map();
  for(const item of items){
    const id=typeOf(item.id);
    if(!Object.hasOwn(families,id)){result.set(id,item);continue;}
    const row=result.get(id)??{id,name:defaults[id],budget:0,spent:0};
    row.budget+=item.budget??0;
    row.spent+=item.spent??0;
    result.set(id,row);
  }
  return [...result.values()];
}
export function choices(existing){
  const items=grouped(existing);
  for(const [id,name] of Object.entries({...defaults,...trading,free:'自由消费'})){
    if(!Object.hasOwn(details,id)&&!items.some(c=>c.id===id))items.push({id,name});
  }
  return items;
}

export const sections={
  ':daily':['日常生活','food','weekday','weekend','transport','supplies','haircut'],
  ':housing':['住房与家居','mortgage','property','heat','home','telecom'],
  ':health':['健康与休闲','gym','medical','travel'],
  ':insurance':['保险与年金','criticalIllness','premiumMedical','taxInsurance',...Object.keys(policies)],
  ':trades':['证券投资',...Object.keys(trading)]
};
export function sectionOf(id){
  return Object.keys(sections).find(key=>sections[key].slice(1).includes(id))??typeOf(id);
}
export function primaryOptions(existing){
  const all=new Map();
  for(const item of choices(existing)){
    const id=sectionOf(item.id);
    all.set(id,{id,name:sections[id]?.[0]??item.name});
  }
  return [...all.values()];
}
export function subOptions(existing,key){
  if(Object.hasOwn(sections,key))return choices(existing).filter(c=>sectionOf(c.id)===key);
  if(!Object.hasOwn(families,key))return [];
  return families[key].map(id=>existing.find(c=>c.id===id)||
    (details[id]?{id,name:details[id]}:null)).filter(Boolean);
}
