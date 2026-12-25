import {setupBudget,currencyField,formatCurrencyField} from './budget.js';
import {splitCategories,paymentStatus,feeEntries} from './obligations.js';
import {calendar} from './calendar.js';
import {icon,badge,dashboard} from './dashboard.js';
import {broker,trading} from './broker.js';
import {primaryOptions,subOptions,sectionOf,sections,defaults,matches} from './types.js';
import {policies,coverType} from './insurance.js';
import {setupAssets} from './assets.js';
import {setupCloud} from './cloud.js';
import {blank,validate,cents,money,today,signed,rows,flexible} from './core.js';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let updateAssets, state,editing=null,busy=false;
const msg=s=>{document.querySelector('#backupDialog').open?$('#backupMessage').textContent=s:$('#message').textContent=s;};
const request=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
async function openLedger(){const r=indexedDB.open('yuliang-ledger',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('ledger'))r.result.createObjectStore('ledger');};return request(r);}
async function read(key){const db=await openLedger();try{return await new Promise((ok,no)=>{const tx=db.transaction('ledger');const r=tx.objectStore('ledger').get(key);tx.oncomplete=()=>ok(r.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error??Error('账本读取中断，请重试'));});}finally{db.close();}}
async function saveMeta(key,value){const db=await openLedger();try{await new Promise((ok,no)=>{const tx=db.transaction('ledger','readwrite');tx.objectStore('ledger').put(value,key);tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error??Error('本地保存中断，请重试'));});}finally{db.close();}}
async function commit(next,snapshot){if(busy)throw Error('正在保存，请稍后');busy=true;let db;try{next=validate(next);db=await openLedger();await new Promise((ok,no)=>{const tx=db.transaction('ledger','readwrite');const st=tx.objectStore('ledger');const check=st.get('current');let conflict=false;
check.onsuccess=()=>{
  if(check.result && JSON.stringify(check.result)!==JSON.stringify(state)){conflict=true;tx.abort();return;}
  if(state)st.put(state,'previous');
  if(snapshot)st.put(snapshot,'assetSnapshot');
  st.put(next,'current');
};tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(conflict?Error('另一页面已更新账本，请刷新后重试'):tx.error??Error('账本保存中断，请重试'));});state=next;render();updateAssets?.(snapshot);}finally{db?.close();busy=false;}}
function catOptions(y){
  const existing=state.plans[y]?.categories??[];
  return primaryOptions(existing).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');}
function populateSub(select,key,year,value='',filter=false){
  if(!filter&&key===':trades'){
    const id=editing?.category===value&&Object.hasOwn(trading,value)?value:'cmbTrade';
    select.replaceChildren(new Option(trading[id],id));
    select.required=false;
    select.disabled=false;
    select.hidden=select.parentElement.hidden=true;
    return;
  }
  const items=subOptions(state.plans[year]?.categories??[],key);
  const required=!filter&&Object.hasOwn(sections,key);
  select.replaceChildren(new Option(filter?'全部细项':required?'请选择细项':'不细分',''),
    ...items.map(c=>new Option(c.name,c.id)));
  select.value=items.some(c=>c.id===value)?value:'';
  select.required=required;
  select.disabled=!items.length;
  select.hidden=!items.length;
  if(!filter)select.parentElement.hidden=!items.length;
}
function setEntryType(id){
  const f=$('#entry').elements;
  f.category.value=sectionOf(id);
  if(!f.category.value)f.category.value='free';
  populateSub(f.subType,f.category.value,f.date.value.slice(0,4),id);
  tradeForm();
}
function filterBy(id,sub=''){
  $('#filter').value=id;
  populateSub($('#subFilter'),id,$('#month').value.slice(0,4),sub,true);
  selectDate('');
}
let spentOnly=false,selectedDay=today(),listMonth=today().slice(0,7);
function selectDate(value){
  selectedDay=value;
  renderList();
}

function tab(id){
  if(location.hash!=='#'+id)history.replaceState(null,'','#'+id);
  window.scrollTo(0,0);
  for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.tab===id));
$('.monthbar').hidden=id==='assets';document.querySelectorAll('main>section').forEach(e=>e.hidden=e.id!==id);document.querySelectorAll('nav button').forEach(e=>e.classList.toggle('active',e.dataset.tab===id));}
function renderObligations(annual,loan,year){
  const payment=$('#mortgageStatus');
  payment.hidden=!loan;
  $('#loanEmpty').hidden=!!loan;
  $('#yearEmpty').hidden=!!annual.length;
  $('#yearEmpty').textContent=year+' 年暂无年度缴费项目';
  if(loan){
    const paid=loan.confirmed||(loan.paid>0&&loan.paid>=loan.budget);
    payment.innerHTML='<span>公积金贷款<small>按月还款</small></span><b>'+
      (paid?'本月已还':loan.recorded?'本月已记':'计划月供')+' ¥'+money(loan.confirmed||loan.recorded?loan.paid:loan.budget)+'</b>';
  }
  const panel=$('#annualLines'),detail=$('#annualDetail');
  $('#annualPayments').hidden=!annual.length;
  $('#annualYear').textContent=year+' 年度缴费';
  const paid=annual.filter(row=>row.complete||row.paid>0).length;
  $('#annualCount').textContent='已缴 '+paid+' / '+annual.length;
  panel.replaceChildren();
  detail.hidden=true;
  for(const row of annual){
    const button=document.createElement('button');
    const status=paymentStatus(row);
    const amount=row.paid>0?' · ¥'+money(row.paid):'';
    const description=row.name+' · '+status+amount;
    button.type='button';
    button.dataset.policyId=row.id;
    button.className=row.complete||row.paid>0?'paid':'';
    button.textContent=row.name;
    button.setAttribute('aria-label',description);
    button.setAttribute('aria-controls','annualDetail');
    button.setAttribute('aria-expanded','false');
    button.onclick=()=>{
      const open=button.getAttribute('aria-expanded')==='false';
      for(const other of panel.children)other.setAttribute('aria-expanded','false');
      button.setAttribute('aria-expanded',String(open));
      detail.replaceChildren();
      if(open){
        const title=document.createElement('strong'),add=document.createElement('button');
        title.textContent=description;
        add.type='button';
        add.textContent='＋ 记一笔';
        add.onclick=()=>{
          const month=$('#month').value;
          openEntry(null,row.id==='tax'?'taxInsurance':row.id,month);
        };
        detail.append(title,add);
        for(const item of feeEntries(state,year,row.id).sort((a,b)=>b.date.localeCompare(a.date))){
          const edit=document.createElement('button');
          edit.type='button';
          edit.className='feeRecord';
          edit.textContent=item.date.slice(5)+' · '+(item.kind==='refund'?'退款 ':'')+'¥'+money(item.amount)+'　编辑 ›';
          edit.onclick=()=>openEntry(item.id);
          detail.append(edit);
        }
      }
      detail.hidden=!open;
    };
    panel.append(button);
  }
}
function render(){const month=$('#month').value,y=month.slice(0,4),tx=state.transactions.filter(t=>t.date.startsWith(month)),p=state.plans[y];const monthly=broker(tx,null,month+'-31');
dashboard(tx,month);
$('#thisMonth').hidden=month===today().slice(0,7);
const funding=$('#monthlyFunding');
funding.hidden=!monthly.funded&&!monthly.used;
funding.textContent=['证券转入 ¥'+money(monthly.funded),monthly.used?'买入 ¥'+money(monthly.used):''].filter(Boolean).join(' · ');
$('#total').textContent='¥'+money(tx.reduce((a,t)=>a+signed(t),0));$('#count').textContent=`${tx.length} 笔流水`;$('#refund').textContent='退款 ¥'+money(tx.filter(t=>t.kind==='refund').reduce((a,t)=>a+t.amount,0));const {daily:r,annual,loan}=splitCategories(state,month,rows(state,month));
const free=r.filter(i=>!i.extra);
renderObligations(annual,loan,y);
const hasFree=free.some(i=>i.id==='free'&&i.budget>0);
$('#available').hidden=!hasFree;
const remaining=flexible(free);
$('#available').textContent=(remaining<0?'弹性预算超出 ¥':'弹性预算剩余 ¥')+money(Math.abs(remaining));
$('#refund').hidden=!tx.some(t=>t.kind==='refund');
$('#categories').innerHTML=r.filter(i=>!spentOnly||tx.some(t=>matches(t,i.id))||i.spent)
 .sort((a,b)=>Number(Object.hasOwn(policies,a.id))-Number(Object.hasOwn(policies,b.id))||b.spent-a.spent)
 .map(i=>{
   const hasBudget=i.budget>0;
   const over=hasBudget&&i.spent>i.budget;
   const ratio=hasBudget?Math.min(100,Math.max(0,i.spent/i.budget*100)):0;
   const caption=hasBudget?(over?'超出 ':'剩余 ')+'¥'+money(Math.abs(i.budget-i.spent)):'未设月度额度';
   if(i.extra)return '<div class="category">'+badge(i.id)+'<div class="category-body rowtop"><b>'+esc(i.name)+'</b><b>¥'+money(i.spent)+'</b></div></div>';
   return '<div class="category" role="button" tabindex="0" data-category="'+esc(i.id)+'">'+badge(i.id)+
     '<div class="category-body"><div class="rowtop"><b>'+esc(i.name)+'</b><b>¥'+money(i.spent)+'</b></div>'+
     (hasBudget?'<div class="track"><progress class="'+(over?'over':'')+'" max="100" value="'+ratio+'"></progress></div>':'')+
     '<div class="rowtop"><small>'+(i.shared?'跨月专项 ':Object.hasOwn(policies,i.id)?'年金 ':'')+(hasBudget?'额度 ¥'+money(i.budget):'')+'</small><small class="'+(over?'negative':'')+'">'+caption+'</small></div></div></div>';
 }).join('')||'<p class="empty">本月暂无匹配的分类</p>';
$('#empty').textContent=state.transactions.length?'':'点左上角「余量」从 GitHub 恢复账本，或直接记一笔。';const selected=$('#filter').value;$('#filter').innerHTML='<option value="">全部类型</option>'+catOptions(y);$('#filter').value=[...$('#filter').options].some(o=>o.value===selected)?selected:'';populateSub($('#subFilter'),$('#filter').value,y,$('#subFilter').value,true);renderList();$('#year').textContent=y;const annuity=(p?.categories??[]).filter(c=>['annuity','annuityAIA'].includes(c.id)).reduce((a,c)=>a+c.annual,0);$('#savingsBreakdown').textContent=p?'年度储蓄目标 ¥'+money(p.savings+annuity)+'＝年金 ¥'+money(annuity)+'＋现金 ¥'+money(p.savings):'';$('#budget').elements.income.value=p?p.income/100:0;$('#budget').elements.savings.value=p?p.savings/100:0;$('#budgetItems').innerHTML=(p?.categories??[]).map(c=>`<div class="budgetrow" data-id="${esc(c.id)}"><label>分类名称<input class="catname" value="${esc(c.name)}" required></label><label>年度预算（元）<input class="catamount" inputmode="decimal" value="${c.annual/100}" required></label></div>`).join('');$('#remaining').hidden=!state.remainingPlan;$('#remainingItems').innerHTML=(state.remainingPlan?.items??[]).map(i=>`<label>${esc(i.name)}（元）<input data-id="${esc(i.id)}" value="${i.amount/100}" inputmode="decimal" required></label>`).join('');$('#pension').checked=state.remainingPlan?.pensionPaidThroughYear===true;}
function renderList(){const month=$('#month').value,p=state.plans[month.slice(0,4)],cat=$('#filter').value;let date='';const results=state.transactions.filter(t=>t.date.startsWith(month)&&matches(t,cat,$('#subFilter').value)).sort((a,b)=>b.date.localeCompare(a.date));
if(listMonth!==month){
  listMonth=month;
  selectedDay=cat?'':month===today().slice(0,7)?today():results[0]?.date||month+'-01';
}
const visible=calendar(month,results,selectedDay);
$('#transactions').innerHTML=visible.map(t=>{const head=!selectedDay&&t.date!==date?`<div class="datehead">${esc(t.date)}</div>`:'';date=t.date;return head+`<div class="tx ${t.kind}" role="button" tabindex="0" data-id="${esc(t.id)}">${badge(t.category)}<div><strong>${esc(t.merchant)}</strong>${t.category==='cmbTrade'?'<div class="tradeDetail">¥'+money(t.unitPrice)+' × '+esc(t.shares)+' 股 · 买入 ¥'+money(t.unitPrice*t.shares)+'</div>':t.category==='cmbFunding'&&t.settledShares?'<div class="tradeDetail">买入招商银行 '+esc(t.settledShares)+' 股</div>':t.category==='cmbBuy'?'<div class="tradeDetail">买入 '+esc(t.shares)+' 股</div>':''}<small>${t.category==='cmbTrade'?'证券投资':esc(coverType(t)||policies[t.category]||p?.categories.find(c=>c.id===t.category)?.name||defaults[t.category]||'自由消费')} ${t.note?' · '+esc(t.note):''}</small></div><div class="amount">${t.kind==='refund'?'-':''}¥${money(t.amount)}<small>${t.category==='cmbTrade'?'转入':{expense:'支出',refund:'退款',transfer:'转账'}[t.kind]}</small></div></div>`;}).join('')||'<p class="empty">暂无匹配记录</p>';}
function tradeAmounts(f){
  const amount=cents(f.amount.value.trim()),price=cents(f.unitPrice.value.trim());
  if(!amount||!price)throw Error('转入金额和股票单价须大于零');
  if(!/^[1-9]\d{0,8}$/.test(f.shares.value))throw Error('股数须为正整数');
  const shares=Number(f.shares.value),cost=price*shares;
  if(!Number.isSafeInteger(cost)||cost>1e11)throw Error('买入金额超出范围');
  const rows=state.transactions.filter(t=>t.id!==editing?.id);
  const before=broker(rows,state.cmbBasis,f.date.value).available;
  return {amount,price,shares,cost,after:before+amount-cost};
}
function previewTrade(){
  const f=$('#entry').elements;
  if(f.subType.value!=='cmbTrade')return;
  const hint=$('#tradeHint');
  $('#entryError').textContent='';
  hint.textContent='按单价 × 股数计算买入金额，不含手续费。';
  if(!f.amount.value||!f.unitPrice.value||!f.shares.value)return;
  try{
    const {cost,after}=tradeAmounts(f);
    hint.textContent='买入 ¥'+money(cost)+' · '+(after<0?'还差 ¥':'预计证券余款 ¥')+money(Math.abs(after))+'（未计手续费）';
  }catch(err){hint.textContent=err.message;}
}
function tradeForm(){
  const form=$('#entry'),f=form.elements,key=f.subType.value||f.category.value;
  const combined=key==='cmbTrade',trade=Object.hasOwn(trading,key),buy=key==='cmbBuy'||combined;
  if(trade)f.kind.value='transfer';else if(f.kind.disabled)f.kind.value='expense';
  f.kind.disabled=trade;
  f.kind.parentElement.hidden=trade;
  f.date.parentElement.hidden=combined;
  form.classList.toggle('stockEntry',trade);
  $('#tradeName').hidden=!trade;
  $('#tradeName').textContent=trade?trading[key]+' · '+f.date.value:'';
  $('#amountLabel').textContent=combined?'转入金额（元）':'金额（元）';
  $('#tradePrice').hidden=!combined;
  f.unitPrice.required=combined;
  $('#tradeShares').hidden=!buy;
  f.shares.required=buy;
  $('#tradeHint').hidden=!trade;
  $('#tradeHint').textContent=buy?'历史买入记录，金额含费用。':'历史转入记录，单独统计，不占生活预算。';
  previewTrade();
}
const entryPrices=[$('#entry').elements.amount,$('#entry').elements.unitPrice];
for(const input of entryPrices){
  const label=input.parentElement;
  label.append(currencyField(input));
  input.addEventListener('input',()=>formatCurrencyField(input,true));
}
$('#entry').addEventListener('input',previewTrade);
function openEntry(id,category="free",month=""){editing=state.transactions.find(t=>t.id===id)??null;const f=$('#entry');f.reset();f.elements.kind.disabled=false;const t=editing??{date:month?(today().startsWith(month)?today():month+'-01'):!$('#list').hidden&&selectedDay?selectedDay:today(),amount:'',merchant:'',note:'',kind:'expense',category};f.elements.date.value=t.date;f.elements.category.innerHTML=catOptions(t.date.slice(0,4));for(const k of ['note','kind'])f.elements[k].value=t[k]??'';f.elements.amount.value=t.amount?t.amount/100:'';f.elements.shares.value=t.shares||'';f.elements.unitPrice.value=t.unitPrice?t.unitPrice/100:'';setEntryType(coverType(t)==='减税保险'?'taxInsurance':t.category);if(month&&!today().startsWith(month))f.elements.date.value='';$('#editorTitle').textContent=editing?'编辑记录':'记一笔';$('#delete').hidden=!editing;$('#entryError').textContent='';entryPrices.forEach(input=>formatCurrencyField(input,true));$('#editor').showModal();fitEditor();f.scrollTop=0;}
function fitEditor(){
  const dialog=$('#editor'),view=window.visualViewport;
  if(!dialog.open||!view)return;
  dialog.style.setProperty('--view-height',view.height+'px');
  dialog.style.setProperty('--view-top',view.offsetTop+'px');
  const active=document.activeElement;
  if(dialog.contains(active)&&active.matches('input,select')){
    requestAnimationFrame(()=>{
      if(dialog.open&&active===document.activeElement)active.scrollIntoView({block:'nearest'});
    });
  }
}
window.visualViewport?.addEventListener('resize',fitEditor);
window.visualViewport?.addEventListener('scroll',fitEditor);
async function init(){try{const saved=await read('current');state=saved?validate(saved):blank();$('#month').value=today().slice(0,7);render();$('#offline').textContent='本地保存已就绪';}catch(e){msg('账本读取失败，已停止编辑以保护数据：'+e.message);document.querySelectorAll('button,input,select').forEach(e=>e.disabled=true);return;}
for(const b of document.querySelectorAll('nav button')){
  b.insertAdjacentHTML('afterbegin',icon(b.dataset.tab));
  b.setAttribute('aria-pressed',String(b.classList.contains('active')));
}
const tabs=[...$('#overviewTabs').children];
function chooseOverviewTab(tab){
  for(const item of tabs){
    const active=item===tab;
    item.setAttribute('aria-selected',String(active));
    item.tabIndex=active?0:-1;
    document.getElementById(item.getAttribute('aria-controls')).hidden=!active;
  }
}
tabs.forEach((button,index)=>{
  button.onclick=()=>chooseOverviewTab(button);
  button.onkeydown=e=>{
    const next={Home:0,End:tabs.length-1,ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length}[e.key];
    if(next===undefined)return;
    e.preventDefault();
    chooseOverviewTab(tabs[next]);
    tabs[next].focus();
  };
});
// 仅跟随当前月，不打断用户查历史或编辑记录。
let lastMonth=today().slice(0,7),monthTimer;
function checkMonth(){
  const current=today().slice(0,7);
  if(current!==lastMonth&&!busy&&!document.querySelector('dialog[open]')){
    const follow=$('#month').value===lastMonth;
    lastMonth=current;
    if(follow)$('#month').value=current;
    render();
    updateAssets?.();
  }
  clearTimeout(monthTimer);
  const [year,month]=current.split('-').map(Number);
  const next=Date.UTC(year,month,1)-8*3600000;
  monthTimer=setTimeout(checkMonth,Math.max(1000,Math.min(86400000,next-Date.now()+100)));
}
window.addEventListener('pageshow',checkMonth);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkMonth();});
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',checkMonth);
checkMonth();
function jump(delta){
  const input=$('#month');
  const d=new Date((input.value||today().slice(0,7))+'-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth()+delta);input.value=d.toISOString().slice(0,7);render();
}
$('#prevMonth').onclick=()=>jump(-1);
$('#nextMonth').onclick=()=>jump(1);
$('#thisMonth').onclick=()=>{$('#month').value=today().slice(0,7);render();};
$('#month').onclick=e=>{try{e.currentTarget.showPicker?.();}catch{ /* use native picker */ }};
$('#toggleRows').onclick=e=>{
  spentOnly=!spentOnly;
  e.target.textContent=spentOnly?'全部分类':'只看已发生';
  render();
};
$('nav').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)tab(b.dataset.tab);};$('#month').onchange=()=>{if($('#month').value)render();};$('#filter').onchange=e=>filterBy(e.target.value);
$('#subFilter').onchange=()=>selectDate('');
$('#days').onclick=e=>{
  const b=e.target.closest('button[data-date]');
  if(!b)return;
  selectDate(b.dataset.date);
  const cell=$('#days [aria-pressed=true]');
  cell?.focus({preventScroll:true});
  const panel=$('#dayPanel');
  const room=Math.min(255,innerHeight*.38);
  if(panel.getBoundingClientRect().top>innerHeight-room)window.scrollBy(0,panel.getBoundingClientRect().top-innerHeight+room);
};
$('#allDays').onclick=()=>{
  selectDate('');
  $('#dayPanel').scrollIntoView({block:'start'});
};
$('#daily').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  filterBy('');
  selectDate($('#month').value+'-'+String([...b.parentNode.children].indexOf(b)+1).padStart(2,'0'));
  tab('list');
});
$('#add').onclick=()=>openEntry();
$('#entry').elements.category.onchange=e=>setEntryType(e.target.value);
$('#entry').elements.subType.onchange=tradeForm;
for(const b of document.querySelectorAll('[data-policy]'))b.onclick=()=>{
  openEntry();
  const key=b.dataset.policy;
  setEntryType(key);

};
$('#close').onclick=()=>$('#editor').close();$('#categories').onclick=e=>{const c=e.target.closest('[data-category]');if(c){filterBy(sectionOf(c.dataset.category),c.dataset.category);tab('list');}};$('#transactions').onclick=e=>{const t=e.target.closest('[data-id]');if(t)openEntry(t.dataset.id);};for(const id of ['categories','transactions'])$('#'+id).onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.target.click();}};
$('#entry').elements.date.onchange=e=>{if(!e.target.value)return;const select=$('#entry').elements.category,previous=$('#entry').elements.subType.value||select.value;select.innerHTML=catOptions(e.target.value.slice(0,4));setEntryType(previous);};$('#entry').onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target),next=structuredClone(state),date=f.get('date'),year=date.slice(0,4);if(!next.plans[year])next.plans[year]=blank(year).plans[year];const t={...editing,id:editing?.id??crypto.randomUUID(),date,merchant:editing?.category===(f.get('subType')||f.get('category'))?editing.merchant:e.target.elements[f.get('subType')?'subType':'category'].selectedOptions[0].textContent.slice(0,200),amount:cents(f.get('amount')),category:f.get('subType')||f.get('category'),kind:f.get('kind'),note:f.get('note')};if(t.category!=='cmbFunding')delete t.settledShares;
if(t.category!=='cmbTrade')delete t.unitPrice;
if(Object.hasOwn(trading,t.category)){
  t.kind='transfer';
  if(t.category==='cmbTrade'){
    const {price,shares,after}=tradeAmounts(e.target.elements);
    if(after<0)throw Error('证券余额不足，还差 ¥'+money(-after));
    t.unitPrice=price;
    t.shares=shares;
    t.merchant=trading.cmbTrade;
    delete t.reconciled;
  }else if(t.category==='cmbBuy'){
    if(!/^[1-9]\d{0,8}$/.test(f.get('shares')))throw Error('买入股数请填正整数');
    t.shares=Number(f.get('shares'));
    delete t.reconciled;
  }else delete t.shares;
  const categories=next.plans[year].categories;
  if(!categories.some(c=>c.id===t.category))categories.push({id:t.category,name:trading[t.category],annual:0,group:'证券投资',period:'annual',note:''});
}else{delete t.shares;delete t.reconciled;}
if(Object.hasOwn(defaults,t.category)&&!next.plans[year].categories.some(c=>c.id===t.category)){
  next.plans[year].categories.push({id:t.category,name:defaults[t.category],annual:0,group:Object.hasOwn(policies,t.category)?'长期储蓄':'日常',period:'annual',note:''});
}
const index=next.transactions.findIndex(x=>x.id===t.id);if(index>=0)next.transactions[index]=t;else next.transactions.push(t);await commit(next);$('#month').value=listMonth=date.slice(0,7);if(!matches(t,$('#filter').value,$('#subFilter').value))filterBy('');selectedDay=date;render();$('#editor').close();msg('已保存到本机');}catch(err){$('#entryError').textContent=err.message;}};$('#delete').onclick=async()=>{if(!editing||!confirm('确认删除这笔记录？此操作无法直接撤销。'))return;try{const next=structuredClone(state);next.transactions=next.transactions.filter(t=>t.id!==editing.id);await commit(next);$('#editor').close();msg('已删除');}catch(e){$('#entryError').textContent=e.message;}};
$('#newCategory').onclick=()=>{const el=document.createElement('div');el.className='budgetrow';el.dataset.id=crypto.randomUUID();el.innerHTML='<label>分类名称<input class="catname" required></label><label>年度预算（元）<input class="catamount" value="0" inputmode="decimal" required></label>';$('#budgetItems').append(el);};$('#budget').onsubmit=async e=>{e.preventDefault();try{const next=structuredClone(state),y=$('#month').value.slice(0,4),p=next.plans[y]??blank(y).plans[y];p.income=cents(e.target.elements.income.value);p.savings=cents(e.target.elements.savings.value);p.categories=[...document.querySelectorAll('.budgetrow')].map(el=>({...p.categories.find(c=>c.id===el.dataset.id),id:el.dataset.id,name:el.querySelector('.catname').value.trim(),annual:cents(el.querySelector('.catamount').value),period:p.categories.find(c=>c.id===el.dataset.id)?.period??'monthly',group:p.categories.find(c=>c.id===el.dataset.id)?.group??'日常',note:p.categories.find(c=>c.id===el.dataset.id)?.note??''}));next.plans[y]=p;await commit(next);msg('年度预算已保存');}catch(err){msg('保存失败：'+err.message);}};
$('#remaining').onsubmit=async e=>{e.preventDefault();try{const next=structuredClone(state);for(const input of document.querySelectorAll('#remainingItems input'))next.remainingPlan.items.find(i=>i.id===input.dataset.id).amount=cents(input.value);next.remainingPlan.pensionPaidThroughYear=$('#pension').checked;await commit(next);msg('年底计划已保存');}catch(err){msg(err.message);}};
const backup=$('#backupDialog');
const openBudget=setupBudget($('#budgetPanel'),()=>state,()=>$('#month').value.slice(0,4),commit);
const canLeave=()=>$('#budgetPanel').hidden||openBudget.canLeave();
function selectSettings(budget){
  if(!budget&&!canLeave())return;
  if(budget)$('#tokenPanel').open=false;
  $('#settings').hidden=budget;
  $('#budgetPanel').hidden=!budget;
  $('#cloudTab').setAttribute('aria-pressed',String(!budget));
  $('#budgetTab').setAttribute('aria-pressed',String(budget));
  $('#backupMessage').textContent='';
  if(budget)openBudget();
  backup.scrollTop=0;
}
$('#cloudTab').onclick=()=>selectSettings(false);
$('#budgetTab').onclick=()=>{if($('#budgetPanel').hidden)selectSettings(true);};
$('#openBackup').onclick=()=>{
  $('#budgetPanel').hidden=true;
  selectSettings(false);
  backup.showModal();
};
function closeSettings(){if(canLeave())backup.close();}
$('#closeBackup').onclick=closeSettings;
backup.oncancel=e=>{e.preventDefault();closeSettings();};
backup.onclick=e=>{
  if(e.target!==backup)return;
  const r=backup.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSettings();
};
if(location.hash==='#settings')$('#openBackup').click();
if(['#assets','#list','#overview'].includes(location.hash))tab(location.hash.slice(1));
try{updateAssets=await setupAssets(read,saveMeta,()=>state.transactions,()=>state.cmbBasis);}catch(e){msg('资产读取失败：'+e.message);}
setupCloud({
  getLedger: () => state,
  restore: commit,
  readMeta: key => read(key),
  saveMeta
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!$('#editor').open && !backup.open) location.reload();
    else msg('新版已就绪，保存或关闭当前记录后重新打开页面即可更新。');
  });
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    $('#offline').textContent = '离线可用';
    registration.update().catch(() => {});
  } catch {
    $('#offline').textContent = '联网可用 · 离线缓存未完成';
  }
}
}init();
