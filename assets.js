import {renderAllocation} from './allocation.js';
import {brokerView,broker} from './broker.js';
import {insurance,premiums,coverageTotals} from './insurance.js';
import {balances,spending} from './balances.js';
import {fetchPrices} from './market.js';
import {renderTrend} from './trend.js';
import {cents,money,today} from './core.js';

const groups = [
  ['现金与其他资产',{cash:'现金及存款',other:'理财及其他金融资产',home:'房产估值'}],
  ['股票 · 备用报价',{cn:'期初招行股数',cnPrice:'每股价格（元）',us:'美光（股）',usPrice:'每股价格（美元）',fx:'美元兑人民币汇率'}],
  ['保险与年金',{paid:'期初年金已缴合计',aiaPaid:'其中友邦（选填）',value:'年金现金价值合计',protection:'其他保单现金价值'}],
  ['负债',{card:'信用卡待还',loan:'个人借款',mortgage:'房贷剩余本金',debt:'其他负债'}]
];
const fields = Object.assign({},...groups.map(g=>g[1]));
const yuan = n => '¥' + money(n);
export function calculate(snapshot,tx=[]) {
  if(snapshot?.format!=='yuliang-assets-1' || !/^20\d\d-\d\d-\d\d$/.test(snapshot.date) ||
     isNaN(Date.parse(snapshot.date)) || new Date(snapshot.date).toISOString().slice(0,10)!==snapshot.date ||
     snapshot.date>today()) throw Error('请检查资产文件和估值日期');
  const a = {};
  for(const k of Object.keys(fields)){
    const v=snapshot[k]??(['aiaPaid','protection'].includes(k)?'':undefined);
    if(typeof v!=='string') throw Error('资产文件缺少有效的'+fields[k]);
    if(k==='fx'){
      if(v && !/^\d{1,4}(\.\d{1,6})?$/.test(v)) throw Error('汇率最多保留六位小数');
      a.fx=Math.round(Number(v)*1e6);
    } else if(k==='cn'||k==='us'){
      if(v && !/^\d{1,9}$/.test(v)) throw Error('股数请填非负整数');
      a[k]=Number(v);
    } else a[k]=cents(v||'0');
  }
  if(a.cn&&!a.cnPrice || a.us&&(!a.usPrice||!a.fx)) throw Error('请补全持仓对应的股价及汇率');
  const cn=a.cn*a.cnPrice;
  const us=Number((BigInt(a.us)*BigInt(a.usPrice)*BigInt(a.fx)+500000n)/1000000n);
  const policy=insurance(snapshot,tx,today());
  const total=a.cash+a.other+a.home+policy.amount+a.protection+cn+us;
  if(!Number.isSafeInteger(total)) throw Error('持仓金额超出范围');
  const debt=a.card+a.loan+a.mortgage+a.debt;
  return {total,debt,net:total-debt,items:[
    ['现金及存款',a.cash],['招商银行',cn],['美光 · 折合人民币',us],['其他金融资产',a.other],
    [policy.actual?'年金现金价值':'年金 · 已缴保费估算',policy.amount],['其他保单现金价值',a.protection],['房产估值',a.home]
  ],loans:[['信用卡待还',a.card],['个人借款',a.loan],['房贷剩余本金',a.mortgage],['其他负债',a.debt]],paid:policy.paid,policy};
}

function setupAssetTabs(details){
  const tabs=document.createElement('div');
  tabs.className='asset-tabs';
  tabs.setAttribute('role','tablist');
  tabs.setAttribute('aria-label','资产分类');
  details.before(tabs);
  const groups=[
    ['overview','总览','allocationCard','assetTrend'],
    ['stocks','股票','brokerCard','priceCard'],
    ['insurance','保险与年金','insuranceCard'],
    ['debt','负债','loanCard']
  ];
  const entries=groups.map(([id,label,...cards],index)=>{
    const tab=document.createElement('button'),panel=document.createElement('div');
    tab.type='button';
    tab.dataset.assetTab=id;
    tab.id='asset-tab-'+id;
    tab.textContent=label;
    tab.setAttribute('role','tab');
    panel.id='asset-panel-'+id;
    panel.className='asset-panel';
    panel.tabIndex=0;
    panel.setAttribute('aria-labelledby',tab.id);
    tab.setAttribute('aria-controls',panel.id);
    panel.append(...cards.map(key=>document.getElementById(key)));
    tabs.append(tab);
    details.append(panel);
    tab.onclick=()=>select(id);
    tab.onkeydown=e=>{
      const n=groups.length;
      const next={ArrowLeft:(index+n-1)%n,ArrowRight:(index+1)%n,Home:0,End:n-1}[e.key];
      if(next===undefined)return;
      e.preventDefault();
      entries[next].tab.focus();
      select(entries[next].id);
    };
    return {tab,panel,id};
  });
  let active='overview';
  function select(id){
    active=id;
    for(const item of entries){
      const selected=id===item.id;
      item.tab.setAttribute('aria-selected',String(selected));
      item.tab.tabIndex=selected?0:-1;
      item.panel.hidden=!selected;
    }
  }
  return hasSnapshot=>{
    tabs.hidden=!hasSnapshot;
    for(const {panel} of entries)panel.setAttribute('role',hasSnapshot?'tabpanel':'region');
    if(hasSnapshot)select(active);
    else for(const item of entries)item.panel.hidden=item.id!=='insurance';
    details.hidden=false;
  };
}

export async function setupAssets(read,save,getTx,getBasis){
  const el=id=>document.getElementById(id);
  const form=el('assetForm'), status=el('assetStatus');
  const date=el('assetDate');
  const showTabs=setupAssetTabs(el('assetDetails'));
  date.max=today();
  el('assetFields').innerHTML=groups.map(([title,labels])=>
    '<h3>'+title+'</h3><div class="asset-grid">'+Object.entries(labels).map(([key,label])=>
      '<label>'+label+'<input name="'+key+'" inputmode="'+(['cn','us'].includes(key)?'numeric':'decimal')+'" placeholder="未填写"></label>'
    ).join('')+'</div>').join('');
  let current=await read('assetSnapshot');
  const button=el('refreshQuotes'),note=el('marketStatus');
  let history=await read('assetHistory')||[];
  let cache=await read('assetPrices')||{};
  let editing,fetching=false;
  const labels={cnPrice:'招商银行',usPrice:'美光',fx:'美元兑人民币'};
  const onError=e=>{status.textContent='资产更新失败：'+e.message;};
  function estimate(data){
    const adjusted={...data};
    if(data.syncMarket!==false)for(const k in labels){
      if(cache[k])adjusted[k]=cache[k].value;
    }
    for(const name of ['buyOffset','fundingOffset']){
      if(data[name]!==undefined&&(!Number.isSafeInteger(data[name])||data[name]<0))throw Error('证券起算数据无效');
    }
    const account=brokerView(data,getTx(),getBasis(),today());
    adjusted.cn=String(account.shares);
    const t=calculate(adjusted,getTx());
    t.items.push(['证券账户余款',account.available]);
    const {mortgage,cash,adjustment}=balances(data,getTx(),today());
    t.total+=adjustment+account.available-account.debit;
    t.debt+=mortgage-t.loans[2][1];
    t.items[0][1]=cash-account.debit;t.loans[2][1]=mortgage;
    t.net=t.total-t.debt;
    return {...t,adjustment:adjustment-account.debit,adjusted,account};
  }
  async function refresh(){
    if(fetching||!current||current.syncMarket===false)return;
    fetching=true;button.disabled=true;
    note.textContent='正在获取报价…';
    try{
      const prices=await fetchPrices();
      if(current.syncMarket===false)return;
      for(const [k,q] of Object.entries(prices)){
        if(!cache[k]||q.date+q.clock>=cache[k].date+cache[k].clock)cache[k]=q;
      }
      const missing=Object.keys(labels).filter(k=>!prices[k]);
      note.textContent=missing.length?missing.map(k=>labels[k]).join('、')+' 暂不可用，沿用缓存或手填值。':'已获取报价 · '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
      show(current);
      await save('assetPrices',cache);
    }catch(e){onError(e);}
    finally{button.disabled=false;fetching=false;}
  }
  button.onclick=refresh;
  const line=([label,n])=>'<div class="asset-line"><span>'+label+'</span><b>'+yuan(n)+'</b></div>';
  function showCover(){
    const years=el('coverYear'),selected=years.value;
    const tx=getTx();
    const options=[...new Set([today().slice(0,4),...tx.map(t=>t.date.slice(0,4))])].sort().reverse();
    years.replaceChildren(...options.map(y=>new Option(y+' 年',y)));
    if(options.includes(selected))years.value=selected;
    const year=years.value;
    const cover=coverageTotals(tx,year);
    const totalCover=cover.reduce((n,[,amount])=>n+amount,0);
    const ann= premiums(tx,year+'-01-01',year+'-12-31');
    const paid=ann.annuity+ann.annuityAIA;
    const rows=[['大都会年金',ann.annuity],['友邦年金',ann.annuityAIA],...cover].filter(([,n])=>n!==0);
    el('coverRows').innerHTML= rows.length? rows.map(line).join('')+
      line(['保障缴费合计',totalCover])+line(['含年金已记缴费',totalCover+paid]):'<small>当年暂无保费记录</small>';
  }
  el('coverYear').onchange=showCover;
  function show(data){
    const t=data&&estimate(data);
    el('assetTotal').textContent=t?yuan(t.total):'待录入';
    el('assetNet').textContent=t?yuan(t.net):'—';
    el('assetDebt').textContent=t?yuan(t.debt):'—';
    el('assetStamp').textContent=t?today()+' · 余额起算于 '+data.date:'还没有资产快照';
    showTabs(!!t);
    showCover();
    if(!t)el('policyInfo').textContent='仅列账本中的保费，导入资产快照后可查看历史累计年金。';
    el('editAssets').textContent=t?'更新资产':'录入资产';
    el('exportAssets').disabled=!t;
    if(!t) return;
    const a=t.account;
    const market=t.items[1][1];
    el('brokerRows').innerHTML=[
      ['累计转入',a.funded],['累计买入支出（含费用）',a.used],
      ['证券账户余款',a.available],['招行市值 · '+a.shares+' 股',market],
      ['证券账户合计',market+a.available]
    ].map(line).join('');
    el('brokerHint').textContent=[
      '总资产仅计股票市值和证券余款。入金后另记买入，无需再加股数。',
      !data.linkCash?'现金联动已关闭，请自行核对银行余额。':'',
      a.available<0?'证券余款为负，请检查转入和买入记录。':''
    ].join(' ');
    const p=t.policy;
    const rows=p.aia===null
      ?[['期初合计',p.initial],['大都会净缴费',p.changes.annuity],['友邦净缴费',p.changes.annuityAIA]]
      :[['大都会累计保费',p.met],['友邦累计保费',p.aia]];
    rows.push(['年金已缴合计',p.paid]);
    if(p.actual)rows.push(['年金现金价值',p.amount]);
    el('policyRows').innerHTML=rows.map(line).join('');
    el('policyInfo').textContent=[
      '起算于 '+p.start+'。',
      p.actual?'按手填现金价值计入，缴费后请核对最新现金价值。':'按已缴保费估算，不代表退保可得金额。',
      data.linkCash?'缴费同步扣减现金，退款反向调整。':'现金联动已关闭。',
      '保障保费只计支出，不增加年金余额。',
      p.paid<0||p.aia<0||p.met<0?'退款超过已缴金额，请核对期初与分类。':''
    ].join('');
    const day=today();
    history=[...history.filter(row=>row.date<day),{date:day,total:t.total,net:t.net}].slice(-365);
    renderTrend(el('assetTrend'),history);
    save('assetHistory',history).catch(onError);
    el('quotes').replaceChildren();
    for(const [key,name] of Object.entries(labels)){
      const q=data.syncMarket!==false&&cache[key];
      const row=document.createElement('div'),price=document.createElement('b'),time=document.createElement('small');
      row.className='asset-line';row.textContent=name;
      price.textContent=(key==='usPrice'?'$':'¥')+(t.adjusted[key]||'—');
      time.textContent=q?q.date+' '+q.clock:'手填参考值';
      row.append(price);el('quotes').append(row,time);
    }
    button.hidden=data.syncMarket===false;
    if(button.hidden)note.textContent='自动行情已关闭';
    el('loanNote').textContent=data.autoLoan&&Number(data.mortgage)?'每月 '+data.day+' 日按 '+data.rate+'% 估算本金，实际余额以银行为准。':'';
    renderAllocation(el('assetItems'),t.items);
    el('assetLoans').innerHTML=t.loans.filter(i=>i[1]).map(line).join('')||'暂无负债';
    el('assetNotes').textContent=[
      data.linkCash?'记账对现金的影响 '+yuan(t.adjustment)+'。':'',
      t.items[0][1]<0?'现金余额为负，请核对起算余额或补充收入。':'',
      !t.policy.actual&&t.paid?'总资产含按已缴保费估算的年金。':'',
      !data.home&&data.mortgage?'已扣房贷，未计房产估值。':''
    ].join(' ');
  }
  function edit(data){
    editing=data;
    if(!current&&!fetching&&data?.syncMarket!==false&&!cache.fx){
      fetchPrices().then(prices=>{
        if(current||form.hidden||!el('syncMarket').checked)return;
        Object.assign(cache,prices);
        for(const [key,q] of Object.entries(prices)){
          if(!form.elements[key].value)form.elements[key].value=q.value;
        }
        preview();
      }).catch(onError);
    }
    el('syncMarket').checked=data?.syncMarket!==false;
    el('linkCash').checked=data?.linkCash!==false;
    el('autoLoan').checked=!!data?.autoLoan;
    el('loanFields').hidden=!el('autoLoan').checked;
    for(const k of ['rate','payment','day'])form.elements[k].value=data?.[k]||'';
    date.max=today();
    date.value=data?.date||date.max;
    el('premiumStart').max=date.max;
    el('premiumStart').value=data?.premiumStart||date.value;
    for(const k of Object.keys(fields)) form.elements[k].value=data?.[k]||'';
    form.hidden=false;
    status.textContent='';
    preview();
    form.scrollIntoView({block:'start'});
  }
  function draft(){
    const next={format:'yuliang-assets-1',...Object.fromEntries(new FormData(form))};
    for(const k of ['syncMarket','linkCash','autoLoan'])next[k]=el(k).checked;
    const keepPremium=editing&&(editing.premiumStart||editing.date)===next.premiumStart&&editing.paid===next.paid;
    next.premiumOffset=keepPremium&&editing.premiumOffset||premiums(getTx(),next.premiumStart,next.premiumStart);
    const same=editing?.date===next.date;
    const atStart=getTx().filter(t=>t.date===next.date);
    next.buyOffset=same&&editing.cn===next.cn?(editing.buyOffset||0):broker(atStart,null,next.date).added;
    next.fundingOffset=same&&editing.cash===next.cash&&editing.linkCash?(editing.fundingOffset||0):
      broker(atStart.filter(t=>!t.reconciled),null,next.date).funded;
    if(next.linkCash){
      const keep=editing?.linkCash&&editing.date===next.date&&editing.cash===next.cash;
      next.offset=keep&&Number.isSafeInteger(editing.offset)?editing.offset:spending(getTx(),next.date,next.date);
    }
    return next;
  }
  function preview(){
    el('loanFields').hidden=!el('autoLoan').checked;
    try{const t=estimate(draft());el('assetPreview').textContent='总资产 '+yuan(t.total)+' · 净资产 '+yuan(t.net);}
    catch(e){el('assetPreview').textContent=e.message;}
  }
  form.oninput=preview;
  el('editAssets').onclick=()=>edit(current);
  el('cancelAssets').onclick=()=>{form.hidden=true;el('assets').scrollIntoView();};
  form.onsubmit=async e=>{
    e.preventDefault();
    const next=draft();
    try{
      if(next.syncMarket){
        for(const key in labels)if(!next[key]&&cache[key])next[key]=cache[key].value;
      }
      if(!Object.keys(fields).some(k=>next[k]!==''&&k!=='fx')) throw Error('请至少填写一项资产或负债');
      calculate(next);estimate(next);
      await save('assetSnapshot',next);
      current=next;show(next);form.hidden=true;el('assets').scrollIntoView();
      status.textContent='资产已保存到本机';refresh();
    }catch(err){el('assetPreview').textContent=err.message;}
  };
  el('importAssets').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';
    if(!f)return;
    try{
      if(f.size>32768)throw Error('文件过大');
      const data=JSON.parse(await f.text());
      calculate(data);edit(data);
    }catch(err){status.textContent='请选择有效的余量资产文件，原数据已保留。';}
  };
  el('exportAssets').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(current)],{type:'application/json'}));
    a.download='余量资产-'+current.date+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  };
  if(current&&!current.premiumOffset){
    const start=current.premiumStart||current.date;
    current={...current,premiumStart:start,premiumOffset:premiums(getTx(),start,start)};
    await save('assetSnapshot',current);
  }
  if(current&&current.linkCash===undefined){
    current={...current,linkCash:true,offset:spending(getTx(),current.date,current.date)};
    await save('assetSnapshot',current);
  }
  function redraw(){try{show(current);}catch(e){onError(e);}}
  redraw();refresh();
  window.addEventListener('online',refresh);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&form.hidden){redraw();refresh();}
  });
  return redraw;
}
