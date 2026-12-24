import {money} from './core.js';

const svgNS = 'http://www.w3.org/2000/svg';
const palette = ['#105849', '#7cc7ab', '#e9ad50', '#5683af', '#c77b60', '#458e88', '#a4b874', '#9182ad'];

function element(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function svg(tag, attributes) {
  const el = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
}

function share(value, total) {
  if (value <= 0) return '不计占比';
  const pct = value / total * 100;
  if (pct < 0.05) return '<0.1%';
  if (value !== total && pct >= 99.95) return '>99.9%';
  return Number(pct.toFixed(1)) + '%';
}

function ring(positive, total) {
  const plot = element('div', 'allocation-ring');
  const chart = svg('svg', {viewBox:'0 0 160 160', 'aria-hidden':'true'});
  const circle = {cx:80, cy:80, r:67, fill:'none', 'stroke-width':20};
  chart.append(svg('circle', {...circle, stroke:'#edf2ed'}));
  const length = 2 * Math.PI * circle.r;
  let offset = 0;
  for (const {value, color} of positive) {
    const arc = value / total * length;
    const gap = positive.length === 1 ? 0 : Math.min(2.2, arc / 5);
    chart.append(svg('circle', {
      ...circle, stroke:color, transform:'rotate(-90 80 80)',
      'stroke-dasharray':`${arc - gap} ${length}`,
      'stroke-dashoffset':-offset - gap / 2
    }));
    offset += arc;
  }
  const center = element('div', 'allocation-center');
  const largest = positive[0];
  if (largest) {
    center.append(element('b', 'allocation-share', share(largest.value, total)),
      element('span', 'allocation-label', largest.name));
  } else {
    center.textContent = '暂无正资产';
  }
  plot.append(chart, center);
  return plot;
}

export function renderAllocation(node, items) {
  const rows = items.filter(([, value]) => value !== 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value], i) => ({name, value, color:palette[i % palette.length]}));
  if (!rows.length) {
    node.textContent = '暂无资产';
    return;
  }
  const positive = rows.filter(row => row.value > 0);
  const base = positive.reduce((sum, row) => sum + row.value, 0);
  const panel = element('div', 'allocation-panel');
  const list = element('ul', 'allocation-list');
  for (const {name, value, color} of rows) {
    const row = element('li', value < 0 ? 'allocation-row allocation-negative' : 'allocation-row');
    const marker = svg('svg', {width:10, height:10, 'aria-hidden':'true'});
    marker.append(value < 0
      ? svg('rect', {x:0, y:4, width:10, height:2, rx:1, fill:'#a4422b'})
      : svg('circle', {cx:5, cy:5, r:5, fill:color}));
    row.append(marker, element('span', 'allocation-name', name),
      element('b', 'allocation-amount', '¥' + money(value)),
      element('span', 'allocation-pct', share(value, base)));
    list.append(row);
  }
  panel.append(ring(positive, base), list);
  node.replaceChildren(panel);
  if (positive.length !== rows.length) {
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    node.append(element('p', 'allocation-note', '占比仅按正资产计算。扣除负余额后合计 ¥' + money(total)));
  }
}
