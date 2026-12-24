import test from 'node:test';
import assert from 'node:assert/strict';
import {loanBalance} from './loan.js';

test('起算日不重复扣款，截止日计入，按剩余本金逐月计息', () => {
  const balance = end => loanBalance(100000, 12, 11000, 15, '2025-12-15', end);
  assert.equal(balance('2025-12-15'), 100000);
  assert.equal(balance('2026-01-14'), 100000);
  assert.equal(balance('2026-01-15'), 90000);
  assert.equal(balance('2026-02-15'), 79900);
});

test('短月按月底扣款，后续月份恢复原还款日', () => {
  const balance = end => loanBalance(500, 0, 100, 31, '2024-01-30', end);
  assert.equal(balance('2024-02-28'), 400);
  assert.equal(balance('2024-02-29'), 300);
  assert.equal(balance('2024-03-30'), 300);
  assert.equal(balance('2024-03-31'), 200);
  assert.equal(balance('2024-04-30'), 100);
  assert.equal(balance('2025-01-01'), 0);
  assert.equal(loanBalance(50, 0, 100, 31, '2025-02-27', '2025-02-28'), 0);
});

test('利息半分向上取整，末期只还剩余本息', () => {
  assert.equal(loanBalance(8000, 3.075, 1000, 1, '2025-12-31', '2026-01-01'), 7021);
  assert.equal(loanBalance(8000, 3.075, 8022, 1, '2025-12-31', '2026-01-01'), 0);
});

test('无效金额、利率、日期及无法摊还的月供均提示中文错误', () => {
  for (const args of [[-1], [1.1], [100, NaN], [100, -1], [100, 0, 0],
    [100, 0, 1, 32], [100, 0, 1, 1, '2025-02-29'], [100, 0, 1, 1, '2025-1-01'],
    [100, 0, 1, 1, '2027-01-01'], [10000, 12, 100]]) {
    const values = [100, 0, 1, 1, '2025-01-01', '2026-01-01'];
    assert.throws(() => loanBalance(...Object.assign(values, args)), /[\u4e00-\u9fff]/);
  }
});
