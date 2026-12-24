import test from 'node:test';
import assert from 'node:assert/strict';
import {today} from './core.js';
import {renderTrend} from './trend.js';

function render(rows) {
  const node = {};
  renderTrend(node, rows);
  return node.innerHTML;
}

test('空记录或首次估值没有虚构的涨跌和连线', () => {
  const first = render([{date:'2026-01-01', total:5000, net:-101}]);
  assert.match(first, /首次记录净资产 ¥-1.01/);
  assert.doesNotMatch(first + render([]), /<svg|较昨日|较上次|¥0.00/);
});

test('间隔多日按上次比较，资产和净资产方向可以相反', () => {
  const output = render([
    {date:'2026-01-01', total:1000, net:-300},
    {date:'2026-01-02', total:1000, net:-200},
    {date:'2026-01-05', total:899, net:100}
  ]);
  assert.match(output, /较上次（2026-01-02）/);
  assert.match(output, /总资产.*−¥1.01.*净资产.*\+¥3.00/);
  assert.match(output, /cx="25%"/);
  assert.doesNotMatch(output, /NaN|Infinity|style=/);
});

test('上海今日与昨日可比较，净资产不变时绘制水平线', () => {
  const date = today();
  const previous = new Date(Date.parse(date) - 86400000).toISOString().slice(0,10);
  const output = render([previous, date].map(d => ({date:d, total:300, net:-200})));
  assert.match(output, /较昨日/);
  assert.match(output, /净资产持平 ¥-2.00/);
  assert.doesNotMatch(output, /NaN|Infinity/);
});

test('只展示最近三十条，不修改原历史', () => {
  const rows = Array.from({length:31}, (_, i) => ({
    date:'2026-01-' + String(i+1).padStart(2,'0'), total:i, net:i
  }));
  const output = render(rows);
  assert.equal(rows.length, 31);
  assert.doesNotMatch(output, /2026-01-01/);
  assert.match(output, /2026-01-02 至 2026-01-31/);
  assert.equal(output.match(/<circle /g).length, 30);
});
