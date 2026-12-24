import {broker,trading} from './broker.js';
import {policies} from './insurance.js';
import {setupAssets} from './assets.js';
import {setupCloud} from './cloud.js';
import {blank,validate,cents,money,today,signed,rows,flexible} from './core.js';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let updateAssets, state,editing=null,busy=false;
const msg=s=>$('#message').textContent=s;
const request=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
async function openLedger(){const r=indexedDB.open('yuliang-ledger',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('ledger'))r.result.createObjectStore('ledger');};return request(r);}
async function read(key){const db=await openLedger();try{return await new Promise((ok,no)=>{const tx=db.transaction('ledger');const r=tx.objectStore('ledger').get(key);tx.oncomplete=()=>ok(r.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error??Error('账本读取中断，请重试'));});}finally{db.close();}}
async function saveMeta(key,value){const db=await openLedger();try{await new Promise((ok,no)=>{const tx=db.transaction('ledger','readwrite');tx.objectStore('ledger').put(value,key);tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error??Error('本地保存中断，请重试'));});}finally{db.close();}}
async function commit(next){if(busy)throw Error('正在保存，请稍后');busy=true;let db;try{next=validate(next);db=await openLedger();await new Promise((ok,no)=>{const tx=db.transaction('ledger','readwrite');const st=tx.objectStore('ledger');const check=st.get('current');let conflict=false;
check.onsuccess=()=>{
  if(check.result && JSON.stringify(check.result)!==JSON.stringify(state)){conflict=true;tx.abort();return;}
  if(state)st.put(state,'previous');
  st.put(next,'current');
};tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(conflict?Error('另一页面已更新账本，请刷新后重试'):tx.error??Error('账本保存中断，请重试'));});state=next;render();updateAssets?.();}finally{db?.close();busy=false;}}
function catOptions(y){
  const existing=state.plans[y]?.categories??[];
  const missing=Object.entries({...policies,...trading}).filter(([id])=>!existing.some(c=>c.id===id)).map(([id,name])=>({id,name}));
  return [...existing,...missing,{id:'free',name:'自由消费'}].map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');}
function tab(id){$('.monthbar').hidden=id==='assets';document.querySelectorAll('main>section').forEach(e=>e.hidden=e.id!==id);document.querySelectorAll('nav button').forEach(e=>e.classList.toggle('active',e.dataset.tab===id));}
function render(){const month=$('#month').value,y=month.slice(0,4),tx=state.transactions.filter(t=>t.date.startsWith(month)),p=state.plans[y];const monthly=broker(tx,null,month+'-31');
const funding=$('#monthlyFunding');
funding.hidden=!monthly.funded&&!monthly.used;
funding.textContent=['证券转入 ¥'+money(monthly.funded),monthly.used?'买入 ¥'+money(monthly.used):''].filter(Boolean).join(' · ')+'（投资单列）';
$('#total').textContent='¥'+money(tx.reduce((a,t)=>a+signed(t),0));$('#count').textContent=`${tx.length} 笔记录 · 转账不计入支出`;$('#refund').textContent='退款 ¥'+money(tx.filter(t=>t.kind==='refund').reduce((a,t)=>a+t.amount,0));const r=rows(state,month);$('#available').textContent='¥'+money(flexible(r));$('#categories').innerHTML=r.map(i=>`<div class="category" role="button" tabindex="0" data-category="${esc(i.id)}"><div class="rowtop"><b>${esc(i.name)}</b><span>¥${money(i.spent)} / ${money(i.budget)}</span></div><div class="track"><progress max="100" value="${i.budget>0?Math.min(100,Math.max(0,i.spent/i.budget*100)):0}"></progress></div><small class="${i.spent>i.budget?'negative':''}">${i.shared?'年底专项 · ':''}${i.spent>i.budget?'超出':'剩余'} ¥${money(Math.abs(i.budget-i.spent))}</small></div>`).join('');$('#empty').textContent=state.transactions.length?'':'开始你的本地账本：记一笔，或在「预算与备份」导入旧账本。';const selected=$('#filter').value;$('#filter').innerHTML='<option value="">全部分类</option>'+catOptions(y);$('#filter').value=[...$('#filter').options].some(o=>o.value===selected)?selected:'';renderList();$('#year').textContent=y;const annuity=(p?.categories??[]).filter(c=>['annuity','annuityAIA'].includes(c.id)).reduce((a,c)=>a+c.annual,0);$('#savingsBreakdown').textContent=p?'年度储蓄目标 ¥'+money(p.savings+annuity)+'＝年金 ¥'+money(annuity)+'＋现金 ¥'+money(p.savings):'';$('#budget').elements.income.value=p?p.income/100:0;$('#budget').elements.savings.value=p?p.savings/100:0;$('#budgetItems').innerHTML=(p?.categories??[]).map(c=>`<div class="budgetrow" data-id="${esc(c.id)}"><label>分类名称<input class="catname" value="${esc(c.name)}" required></label><label>年度预算（元）<input class="catamount" inputmode="decimal" value="${c.annual/100}" required></label></div>`).join('');$('#remaining').hidden=!state.remainingPlan;$('#remainingItems').innerHTML=(state.remainingPlan?.items??[]).map(i=>`<label>${esc(i.name)}（元）<input data-id="${esc(i.id)}" value="${i.amount/100}" inputmode="decimal" required></label>`).join('');$('#pension').checked=state.remainingPlan?.pensionPaidThroughYear===true;}
function renderList(){const month=$('#month').value,p=state.plans[month.slice(0,4)],q=$('#search').value.trim().toLowerCase(),cat=$('#filter').value;let date='';$('#transactions').innerHTML=state.transactions.filter(t=>t.date.startsWith(month)&&(!cat||cat===t.category)&&(!q||(t.merchant+' '+(t.note??'')).toLowerCase().includes(q))).sort((a,b)=>b.date.localeCompare(a.date)).map(t=>{const head=t.date!==date?`<div class="datehead">${esc(t.date)}</div>`:'';date=t.date;return head+`<div class="tx" role="button" tabindex="0" data-id="${esc(t.id)}"><div><strong>${esc(t.merchant)}</strong><small>${esc(p?.categories.find(c=>c.id===t.category)?.name??'自由消费')} ${t.note?' · '+esc(t.note):''}</small></div><div class="amount">${t.kind==='refund'?'-':''}¥${money(t.amount)}<small>${{expense:'支出',refund:'退款',transfer:'转账'}[t.kind]}</small></div></div>`;}).join('')||'<p class="empty">这个月份还没有匹配的记录</p>';}
function tradeForm(){
  const f=$('#entry').elements,key=f.category.value,buy=key==='cmbBuy',trade=Object.hasOwn(trading,key);
  if(trade)f.kind.value='transfer';
  f.kind.disabled=trade;
  $('#tradeShares').hidden=!buy;
  f.shares.required=buy;
  $('#tradeHint').hidden=!trade;
  $('#tradeHint').textContent=buy?'金额填写含费用的实际扣款，扣证券现金并增加持股。':'从银行转入证券账户，单独统计，不占生活预算。';
}
function openEntry(id){editing=state.transactions.find(t=>t.id===id)??null;const f=$('#entry');f.reset();const t=editing??{date:today(),amount:'',merchant:'',note:'',kind:'expense',category:'free'};f.elements.date.value=t.date;f.elements.category.innerHTML=catOptions(t.date.slice(0,4));for(const k of ['merchant','note','kind','category'])f.elements[k].value=t[k]??'';f.elements.amount.value=t.amount?t.amount/100:'';f.elements.shares.value=t.shares||'';tradeForm();$('#editorTitle').textContent=editing?'编辑记录':'记一笔';$('#delete').hidden=!editing;$('#entryError').textContent='';$('#editor').showModal();$('#editor').scrollTop=0;}
function download(x){const url=URL.createObjectURL(new Blob([JSON.stringify(x,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`余量账本-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function init(){try{const saved=await read('current');state=saved?validate(saved):blank();$('#month').value=today().slice(0,7);render();$('#offline').textContent='本地保存已就绪';}catch(e){msg('账本读取失败，已停止编辑以保护数据：'+e.message);document.querySelectorAll('button,input,select').forEach(e=>e.disabled=true);return;}
$('nav').onclick=e=>{if(e.target.dataset.tab)tab(e.target.dataset.tab);};$('#month').onchange=()=>{if($('#month').value)render();};$('#search').oninput=renderList;$('#filter').onchange=renderList;$('#add').onclick=()=>openEntry();
$('#entry').elements.category.onchange=tradeForm;
for(const b of document.querySelectorAll('[data-trade]'))b.onclick=()=>{
  openEntry();
  const key=b.dataset.trade;
  $('#entry').elements.category.value=key;
  $('#entry').elements.merchant.value=trading[key];
  tradeForm();
};
for(const b of document.querySelectorAll('[data-policy]'))b.onclick=()=>{
  openEntry();
  const key=b.dataset.policy;
  $('#entry').elements.category.value=key;
  $('#entry').elements.merchant.value=policies[key];
};
$('#close').onclick=()=>$('#editor').close();$('#categories').onclick=e=>{const c=e.target.closest('[data-category]');if(c){$('#filter').value=c.dataset.category;tab('list');renderList();}};$('#transactions').onclick=e=>{const t=e.target.closest('[data-id]');if(t)openEntry(t.dataset.id);};for(const id of ['categories','transactions'])$('#'+id).onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.target.click();}};
$('#entry').elements.date.onchange=e=>{const select=$('#entry').elements.category,previous=select.value;select.innerHTML=catOptions(e.target.value.slice(0,4));if([...select.options].some(o=>o.value===previous))select.value=previous;tradeForm();};$('#entry').onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target),next=structuredClone(state),date=f.get('date'),year=date.slice(0,4);if(!next.plans[year])next.plans[year]=blank(year).plans[year];const t={...editing,id:editing?.id??crypto.randomUUID(),date,merchant:f.get('merchant').trim(),amount:cents(f.get('amount')),category:f.get('category'),kind:f.get('kind'),note:f.get('note')};if(Object.hasOwn(trading,t.category)){
  t.kind='transfer';
  if(t.category==='cmbBuy'){
    if(!/^[1-9]\d{0,8}$/.test(f.get('shares')))throw Error('买入股数请填正整数');
    t.shares=Number(f.get('shares'));
    delete t.reconciled;
  }else delete t.shares;
  const categories=next.plans[year].categories;
  if(!categories.some(c=>c.id===t.category))categories.push({id:t.category,name:trading[t.category],annual:0,group:'证券投资',period:'annual',note:''});
}else{delete t.shares;delete t.reconciled;}
if(Object.hasOwn(policies,t.category)&&!next.plans[year].categories.some(c=>c.id===t.category)){
  next.plans[year].categories.push({id:t.category,name:policies[t.category],annual:0,group:'长期储蓄',period:'annual',note:''});
}
const index=next.transactions.findIndex(x=>x.id===t.id);if(index>=0)next.transactions[index]=t;else next.transactions.push(t);await commit(next);$('#month').value=date.slice(0,7);render();$('#editor').close();msg('已保存到本机');}catch(err){$('#entryError').textContent=err.message;}};$('#delete').onclick=async()=>{if(!editing||!confirm('删除这笔记录？可通过「恢复上次保存前」撤销。'))return;try{const next=structuredClone(state);next.transactions=next.transactions.filter(t=>t.id!==editing.id);await commit(next);$('#editor').close();msg('已删除');}catch(e){$('#entryError').textContent=e.message;}};
$('#export').onclick=()=>download(state);$('#import').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>4*1024*1024)throw Error('文件超过 4 MB');const next=validate(JSON.parse(await f.text()));if(!confirm(`导入 ${next.transactions.length} 笔记录，并替换本机账本？原账本会保留一次恢复副本。`))return;await commit(next);if(next.transactions.length)$('#month').value=[...next.transactions].sort((a,b)=>b.date.localeCompare(a.date))[0].date.slice(0,7);render();msg('导入完成，数据仅保存在当前设备。建议立即导出一份备份。');navigator.storage?.persist?.().catch(()=>{});}catch(err){msg('导入失败，原账本保留：'+err.message);}finally{e.target.value='';}};
$('#undo').onclick=async()=>{try{const old=await read('previous');if(!old){msg('暂无可恢复副本');return;}if(confirm('恢复到上一次保存之前？当前版本也会保留为恢复副本。')){await commit(old);msg('已恢复上一次保存前的账本');}}catch(e){msg('恢复失败：'+e.message);}};
$('#newCategory').onclick=()=>{const el=document.createElement('div');el.className='budgetrow';el.dataset.id=crypto.randomUUID();el.innerHTML='<label>分类名称<input class="catname" required></label><label>年度预算（元）<input class="catamount" value="0" inputmode="decimal" required></label>';$('#budgetItems').append(el);};$('#budget').onsubmit=async e=>{e.preventDefault();try{const next=structuredClone(state),y=$('#month').value.slice(0,4),p=next.plans[y]??blank(y).plans[y];p.income=cents(e.target.elements.income.value);p.savings=cents(e.target.elements.savings.value);p.categories=[...document.querySelectorAll('.budgetrow')].map(el=>({...p.categories.find(c=>c.id===el.dataset.id),id:el.dataset.id,name:el.querySelector('.catname').value.trim(),annual:cents(el.querySelector('.catamount').value),period:p.categories.find(c=>c.id===el.dataset.id)?.period??'monthly',group:p.categories.find(c=>c.id===el.dataset.id)?.group??'日常',note:p.categories.find(c=>c.id===el.dataset.id)?.note??''}));next.plans[y]=p;await commit(next);msg('年度预算已保存');}catch(err){msg('保存失败：'+err.message);}};
$('#remaining').onsubmit=async e=>{e.preventDefault();try{const next=structuredClone(state);for(const input of document.querySelectorAll('#remainingItems input'))next.remainingPlan.items.find(i=>i.id===input.dataset.id).amount=cents(input.value);next.remainingPlan.pensionPaidThroughYear=$('#pension').checked;await commit(next);msg('年底计划已保存');}catch(err){msg(err.message);}};
if(location.hash==='#assets')tab('assets');
setupAssets(read,saveMeta,()=>state.transactions,()=>state.cmbBasis).then(fn=>{updateAssets=fn;}).catch(e=>msg('资产读取失败：'+e.message));
setupCloud({
  getLedger: () => state,
  restore: commit,
  readMeta: key => read(key),
  saveMeta
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!$('#editor').open && $('#assetForm').hidden) location.reload();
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
