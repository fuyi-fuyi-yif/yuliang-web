import {cents,money,today} from './core.js';

const groups = [
  ['现金与其他资产',{cash:'现金及存款',other:'理财及其他金融资产',home:'房产估值'}],
  ['股票 · 手动估值',{cn:'招商银行（股）',cnPrice:'每股价格（元）',us:'美光（股）',usPrice:'每股价格（美元）',fx:'美元兑人民币汇率'}],
  ['年金 · 仅现金价值计入总资产',{paid:'累计已缴保费',value:'保单现金价值合计'}],
  ['负债',{card:'信用卡待还',loan:'个人借款',mortgage:'房贷剩余本金',debt:'其他负债'}]
];
const fields = Object.assign({},...groups.map(g=>g[1]));
const yuan = n => '¥' + money(n);
export function calculate(snapshot) {
  if(snapshot?.format!=='yuliang-assets-1' || !/^20\d\d-\d\d-\d\d$/.test(snapshot.date) ||
     isNaN(Date.parse(snapshot.date)) || new Date(snapshot.date).toISOString().slice(0,10)!==snapshot.date ||
     snapshot.date>today()) throw Error('请检查资产文件和估值日期');
  const a = {};
  for(const k of Object.keys(fields)){
    const v=snapshot[k];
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
  const total=a.cash+a.other+a.home+a.value+cn+us;
  if(!Number.isSafeInteger(total)) throw Error('持仓金额超出范围');
  const debt=a.card+a.loan+a.mortgage+a.debt;
  return {total,debt,net:total-debt,items:[
    ['现金及存款',a.cash],['招商银行',cn],['美光 · 折合人民币',us],['其他金融资产',a.other],
    ['保单现金价值',a.value],['房产估值',a.home]
  ],loans:[['信用卡待还',a.card],['个人借款',a.loan],['房贷剩余本金',a.mortgage],['其他负债',a.debt]],paid:a.paid};
}

export async function setupAssets(read,save){
  const el=id=>document.getElementById(id);
  const form=el('assetForm'), status=el('assetStatus');
  const date=el('assetDate');
  date.max=today();
  el('assetFields').innerHTML=groups.map(([title,labels])=>
    '<h3>'+title+'</h3><div class="asset-grid">'+Object.entries(labels).map(([key,label])=>
      '<label>'+label+'<input name="'+key+'" inputmode="'+(['cn','us'].includes(key)?'numeric':'decimal')+'" placeholder="未填写"></label>'
    ).join('')+'</div>').join('');
  let current=await read('assetSnapshot');
  const line=([label,n])=>'<div class="asset-line"><span>'+label+'</span><b>'+yuan(n)+'</b></div>';
  function show(data){
    const t=data&&calculate(data);
    el('assetTotal').textContent=t?yuan(t.total):'待录入';
    el('assetNet').textContent=t?yuan(t.net):'—';
    el('assetDebt').textContent=t?yuan(t.debt):'—';
    el('assetStamp').textContent=t?data.date+' · 手动估值':'还没有资产快照';
    el('assetDetails').hidden=!t;
    el('editAssets').textContent=t?'更新资产':'录入资产';
    el('exportAssets').disabled=!t;
    if(!t) return;
    el('assetItems').innerHTML=t.items.filter(i=>i[1]).map(([name,n])=>
      line([name,n])+'<progress aria-label="'+name+'占比" max="'+t.total+'" value="'+n+'"></progress>').join('')||'暂无资产';
    el('assetLoans').innerHTML=t.loans.filter(i=>i[1]).map(line).join('')||'暂无负债';
    el('assetNotes').textContent=[
      t.paid?'累计已缴保费 '+yuan(t.paid)+'，仅供参考。':'',
      !data.value&&t.paid?'未填保单现金价值，年金未计入资产。':'',
      !data.home&&data.mortgage?'已扣房贷，未计房产估值。':''
    ].join(' ');
  }
  function edit(data){
    date.max=today();
    date.value=data?.date||date.max;
    for(const k of Object.keys(fields)) form.elements[k].value=data?.[k]||'';
    form.hidden=false;
    status.textContent='';
    preview();
    form.scrollIntoView({block:'start'});
  }
  function draft(){return {format:'yuliang-assets-1',...Object.fromEntries(new FormData(form))};}
  function preview(){
    try{const t=calculate(draft());el('assetPreview').textContent='总资产 '+yuan(t.total)+' · 净资产 '+yuan(t.net);}
    catch(e){el('assetPreview').textContent=e.message;}
  }
  form.oninput=preview;
  el('editAssets').onclick=()=>edit(current);
  el('cancelAssets').onclick=()=>{form.hidden=true;el('assets').scrollIntoView();};
  form.onsubmit=async e=>{
    e.preventDefault();
    const next=draft();
    try{
      if(!Object.keys(fields).some(k=>next[k]!==''&&k!=='fx')) throw Error('请至少填写一项资产或负债');
      calculate(next);
      await save('assetSnapshot',next);
      current=next;show(next);form.hidden=true;el('assets').scrollIntoView();
      status.textContent='资产已保存到本机';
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
  show(current);
}
