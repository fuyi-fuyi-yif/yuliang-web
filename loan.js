function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw Error('日期格式应为 YYYY-MM-DD');
  const [year, month, day] = value.split('-').map(Number);
  const index = year * 12 + month - 1;
  if (!year || !month || month > 12 || !day || day > lastDay(index))
    throw Error('日期不存在');
  return {index, day};
}

function lastDay(index) {
  const year = Math.floor(index / 12);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][index % 12];
}

// 金额单位为分。起算日已入账，按 (start, end] 内的还款日逐次扣款。
export function loanBalance(principal, rate, payment, day, start, end) {
  if (!Number.isSafeInteger(principal) || principal < 0) throw Error('本金须为非负整数分');
  if (!Number.isFinite(rate) || rate < 0) throw Error('年利率须为非负数');
  if (!Number.isSafeInteger(payment) || payment <= 0) throw Error('月供须为正整数分');
  if (!Number.isInteger(day) || day < 1 || day > 31) throw Error('还款日须为 1 至 31 的整数');
  const from = parseDate(start), to = parseDate(end);
  if (start > end) throw Error('截止日不能早于起算日');

  // 年利率以百分数传入。用整数比值计算月息，避免半分边界的浮点误差。
  const [decimal, exponent = '0'] = String(rate).split('e');
  const [whole, fraction = ''] = decimal.split('.');
  const scale = fraction.length - Number(exponent);
  const numerator = BigInt(whole + fraction) * 10n ** BigInt(Math.max(0, -scale));
  const denominator = 1200n * 10n ** BigInt(Math.max(0, scale));
  let balance = BigInt(principal);
  for (let month = from.index; month <= to.index && balance > 0n; month++) {
    const due = Math.min(day, lastDay(month));
    if (month === from.index && due <= from.day) continue;
    if (month === to.index && due > to.day) break;
    const interest = (balance * numerator + denominator / 2n) / denominator;
    const reduction = BigInt(payment) - interest;
    if (reduction <= 0n) throw Error('月供须大于当月利息，才能偿还本金');
    balance -= reduction;
  }
  return balance > 0n ? Number(balance) : 0;
}
