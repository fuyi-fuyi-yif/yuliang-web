import {cents,signed} from './core.js';
import {loanBalance} from './loan.js';

export function spending(tx,start,end){
  return tx.reduce((sum,t)=>sum+(t.date>=start&&t.date<=end?signed(t):0),0);
}
export function balances(data,tx,end){
  const adjustment=data.linkCash?(data.offset||0)-spending(tx,data.date,end):0;
  const original=cents(data.mortgage||'0');
  let mortgage=original;
  if(data.autoLoan&&original){
    if(!/^\d{1,2}(\.\d{1,5})?$/.test(data.rate))throw Error('请填写年利率，最多五位小数');
    const args=[original,Number(data.rate),cents(data.payment),Number(data.day),data.date];
    loanBalance(...args, String(Number(data.date.slice(0,4))+1)+'-01-31'); // 检查月供能否覆盖利息
    mortgage=loanBalance(...args,end);
  }
  return {cash:cents(data.cash||'0')+adjustment,adjustment,mortgage};
}
