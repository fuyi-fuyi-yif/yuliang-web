export const trading={cmbFunding:'招商银行 · 证券转入',cmbBuy:'招商银行 · 买入',cmbTrade:'招商银行'};
const funds=t=>t.category==='cmbFunding'||t.category==='cmbTrade';
const buys=t=>t.category==='cmbBuy'||t.category==='cmbTrade';
export function validateBroker(book){
  const b=book.cmbBasis;
  const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e11;
  if(b!==undefined&&(!b||!valid(b.used)||!valid(b.shares)||b.shares>999999999||
    !/^20\d\d-\d\d-\d\d$/.test(b.date)||isNaN(Date.parse(b.date))||
    new Date(b.date).toISOString().slice(0,10)!==b.date))throw Error('证券期初数据无效');
  for(const t of book.transactions){
    if(!Object.hasOwn(trading,t.category))continue;
    if(t.settledShares!==undefined&&(!valid(t.settledShares)||!t.settledShares||t.category!=='cmbFunding'||!t.reconciled))throw Error('已对账股数无效');
    if(t.kind!=='transfer')throw Error('证券转入和买入须使用转账类型');
    if(buys(t)&&(!valid(t.shares)||!t.shares||t.shares>999999999))throw Error('请填写买入股数（正整数）');
    if(t.category==='cmbTrade'){
      if(!valid(t.amount)||!t.amount)throw Error('转入金额须大于零且在限额内');
      if(!valid(t.unitPrice)||!t.unitPrice)throw Error('每股单价须大于零且在限额内');
      if(!valid(t.unitPrice*t.shares))throw Error('买入总额超过限额');
    }
  }
}
export function broker(tx,basis,end){
  let funded=0,used=basis?.used??0,added=0;
  for(const t of tx){
    if(t.date>end||t.kind!=='transfer')continue;
    if(funds(t))funded+=t.amount;
    if(buys(t)){
      used+=t.category==='cmbTrade'?t.unitPrice*t.shares:t.amount;
      added+=t.shares;
    }
  }
  return {funded,used,added,available:funded-used};
}
export function brokerView(data,tx,basis,end){
  const account=broker(tx,basis,end);
  // 已对账的历史入金包含在银行余额中。新入金只在资金两端移动一次。
  let debit=0,shares=0;
  for(const t of tx){
    if(t.date<data.date||t.date>end||t.kind!=='transfer')continue;
    if(funds(t)&&!t.reconciled)debit+=t.amount;
    if(buys(t))shares+=t.shares;
  }
  const base=data.cn===''?(basis?.shares??0):Number(data.cn);
  return {...account,shares:base+shares-(data.buyOffset||0),
    debit:data.linkCash?debit-(data.fundingOffset||0):0};
}
