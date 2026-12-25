import {cents,money} from './core.js';
import {policies} from './insurance.js';

const isAnnuity=c=>Object.hasOwn(policies,c.id);
const annuities=plan=>plan.categories.reduce((n,c)=>n+(isAnnuity(c)?c.annual:0),0);

// 表单显示含年金的储蓄总目标，账本内的 savings 只存现金部分。
export function budgetValues(plan){
  return {income:plan.income,target:plan.savings+annuities(plan)};
}
export function reviseBudget(plan,income,target,amounts){
  const next=structuredClone(plan);
  next.income=cents(income.trim());
  for(const item of next.categories){
    if(amounts.has(item.id))item.annual=cents(amounts.get(item.id).trim());
  }
  next.savings=cents(target.trim())-annuities(next);
  if(next.savings<0)throw Error('储蓄目标不能低于年金合计。');
  return next;
}

const groups=[
  ['保障与养老',['criticalIllness','premiumMedical','annuity','annuityAIA','pension']],
  ['住房与水电',['mortgage','property','heat','home','water','electricity','gas','telecom','utilities']],
  ['日常生活',['food','weekday','weekend','supplies','transport','haircut']],
  ['衣物鞋袜',['clothes','spring','summer','winter','shoes','underwear','clothesOther']],
  ['会员订阅',['subscriptions','bilibili','taobao','ximalaya','spotify']],
  ['健康与休闲',['gym','travel','medical']],
  ['其他项目',[]]
];

// 金额的千分位仅用于展示，原始输入始终用于校验和保存。
export function currencyField(input){
  const box=document.createElement('span'),prefix=document.createElement('span'),amount=document.createElement('span');
  box.className='budgetAmount';
  prefix.textContent='¥';
  amount.className='formattedAmount';
  for(const node of [prefix,amount])node.setAttribute('aria-hidden','true');
  box.append(prefix,input,amount);
  return box;
}

export function formatCurrencyField(input,allowEmpty=false){
  const raw=input.value.trim(),output=input.nextElementSibling;
  output.textContent='';
  input.removeAttribute('aria-invalid');
  if(!raw&&allowEmpty)return;
  try{
    output.textContent=money(cents(raw));
    input.setAttribute('aria-invalid','false');
  }catch{
    input.setAttribute('aria-invalid','true');
  }
}

export function setupBudget(container,getState,getYear,commit){
  container.innerHTML=`
    <form class="budgetEditor" novalidate autocomplete="off">
      <div class="budgetTop"><select aria-label="预算年份"></select><small>全年金额 · 元</small></div>
      <div class="budgetBase"></div>
      <p class="budgetInfo"></p>
      <p class="budgetNotice" hidden>11 月和 12 月优先使用现有年底专项计划，修改年度金额不会覆盖专项额度。</p>
      <div class="budgetGroups"></div>
      <div class="budgetActions"><span role="status"></span><button type="submit" class="primary">保存预算</button></div>
    </form>`;
  const form=container.querySelector('form'),picker=form.querySelector('select');
  const base=form.querySelector('.budgetBase'),list=form.querySelector('.budgetGroups');
  const info=form.querySelector('.budgetInfo'),status=form.querySelector('[role=status]');
  const save=form.querySelector('button');
  let year,original,dirty=false,saving=false,income,target;
  const fields=new Map();

  function field(parent,text,value){
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=text;
    input.inputMode='decimal';
    input.value=input.defaultValue=String(value/100);
    label.append(currencyField(input));
    parent.append(label);
    return input;
  }
  function load(y){
    const state=getState();
    year=picker.value=y;
    original=state.plans[y];
    dirty=false;
    status.textContent='';
    base.replaceChildren();
    list.replaceChildren();
    fields.clear();
    const values=budgetValues(original);
    income=field(base,'年收入',values.income);
    target=field(base,'储蓄目标（含年金）',values.target);
    income.name='income';
    target.name='target';
    form.querySelector('.budgetNotice').hidden=year!=='2026'||!state.remainingPlan;
    const sections=groups.map(()=>[]);
    for(const item of original.categories){
      const i=groups.findIndex(([,ids])=>ids.includes(item.id));
      sections[i<0?groups.length-1:i].push(item);
    }
    sections.forEach((items,i)=>{
      if(!items.length)return;
      const part=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent=groups[i][0];
      summary.append(document.createElement('span'));
      part.append(summary);
      for(const item of items){
        const input=field(part,item.name,item.annual);
        input.dataset.budgetId=item.id;
        fields.set(item.id,input);
      }
      list.append(part);
    });
    preview();
  }
  function draft(){
    return reviseBudget(original,income.value,target.value,new Map([...fields].map(([id,input])=>[id,input.value])));
  }
  function preview(){
    let invalid=false;
    for(const input of form.querySelectorAll('input')){
      formatCurrencyField(input);
      if(input.getAttribute('aria-invalid')==='true')invalid=true;
    }
    for(const part of list.children){
      const inputs=[...part.querySelectorAll('input')];
      part.querySelector('summary span').textContent=inputs.some(i=>i.getAttribute('aria-invalid')==='true')?
        '请检查':'¥'+money(inputs.reduce((n,i)=>n+cents(i.value.trim()),0));
    }
    try{
      if(invalid)throw Error('请填写非负金额，最多两位小数。');
      const plan=draft();
      const free=plan.income-plan.savings-plan.categories.reduce((n,c)=>n+c.annual,0);
      info.textContent='年金 ¥'+money(annuities(plan))+' · 现金储蓄 ¥'+money(plan.savings)+'\n'+
        (free<0?'年度缺口 ¥':'年度可支配 ¥')+money(Math.abs(free));
      info.classList.toggle('warn',free<0);
    }catch(err){info.textContent=err.message;info.classList.add('warn');invalid=true;}
    save.disabled=invalid||saving||!dirty;
    status.textContent=invalid?'请检查金额':dirty?'修改尚未保存':'';
  }
  function canLeave(){
    if(saving)return false;
    if(dirty&&!confirm('年度预算尚未保存，放弃本次修改？'))return false;
    if(dirty)load(year);
    return true;
  }
  picker.onchange=()=>{
    const chosen=picker.value;
    if(canLeave())load(chosen);
    else picker.value=year;
  };
  form.oninput=e=>{
    if(e.target.tagName!=='INPUT')return;
    dirty=[...form.querySelectorAll('input')].some(i=>i.value!==i.defaultValue);
    preview();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(saving||!dirty)return;
    try{
      const state=getState();
      if(JSON.stringify(state.plans[year])!==JSON.stringify(original))throw Error('预算已更新，请重新打开后修改。');
      const next=structuredClone(state);
      next.plans[year]=draft();
      saving=true;
      status.textContent='保存中…';
      for(const control of form.elements)control.disabled=true;
      await commit(next);
      original=next.plans[year];
      dirty=false;
      for(const input of form.querySelectorAll('input'))input.defaultValue=input.value;
      status.textContent=year+' 年预算已保存到本机';
    }catch(err){status.textContent=err.message;}
    finally{
      saving=false;
      for(const control of form.elements)control.disabled=false;
      save.disabled=!dirty;
    }
  };
  function open(){
    if(dirty||saving)return;
    const years=Object.keys(getState().plans).sort();
    picker.replaceChildren(...years.map(y=>new Option(y+' 年',y)));
    const preferred=String(getYear()).slice(0,4);
    load(years.includes(preferred)?preferred:years.at(-1));
  }
  open.canLeave=canLeave;
  return open;
}
