import {money, today} from './core.js';

function delta(label, value) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  const tone = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  return `<div>${label}<b class="${tone}">${sign}¥${money(Math.abs(value))}</b></div>`;
}

function chart(rows) {
  const first = rows[0], last = rows.at(-1);
  const low = Math.min(...rows.map(r => r.net));
  const high = Math.max(...rows.map(r => r.net));
  const start = Date.parse(first.date), span = Date.parse(last.date) - start;
  const points = rows.map(({date, net}) => ({
    date, net,
    x: span ? 100 * (Date.parse(date) - start) / span : 50,
    y: high === low ? 50 : 90 - 80 * (net - low) / (high - low)
  }));
  const line = points.map(p => `${p.x},${p.y}`).join(' ');
  const range = low === high ? '净资产持平 ¥' + money(low)
    : '最低 ¥' + money(low) + '　最高 ¥' + money(high);
  return `<div class="trend-plot">
    <svg width="100%" height="100%" role="img" aria-label="${first.date} 至 ${last.date} 净资产趋势，${range}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0 10H100 M0 50H100 M0 90H100" fill="none" stroke="#dce6de" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>
        <polygon points="0,100 ${line} 100,100" fill="#318368" fill-opacity=".09"/>
        <polyline points="${line}" fill="none" stroke="#25745c" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      </svg>
      ${points.map((p, i) => `<circle cx="${p.x}%" cy="${p.y}%" r="${i === points.length - 1 ? 5 : 3}" fill="${i === points.length - 1 ? '#c17e28' : '#25745c'}" stroke="white" stroke-width="1.5"><title>${p.date} 净资产 ¥${money(p.net)}</title></circle>`).join('')}
    </svg>
  </div>
  <div class="trend-dates"><span>${first.date}</span><span>${last.date}</span></div>
  <div class="trend-range">${range}</div>`;
}

export function renderTrend(node, history) {
  const rows = history.slice(-30);
  const last = rows.at(-1), prior = rows.at(-2);
  const title = '<h2>净资产趋势</h2>';
  if (rows.some(r => !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !Number.isFinite(Date.parse(r.date))
    || !Number.isSafeInteger(r.net) || !Number.isSafeInteger(r.total))) {
    node.innerHTML = title + '<small>请检查资产记录的日期和金额。</small>';
    return;
  }
  if (!prior) {
    node.innerHTML = title + (last
      ? `<small>${last.date} · 首次记录净资产 ¥${money(last.net)}<br>下次记录后可查看变化。</small>`
      : '<small>记录两次不同日期的资产后可查看趋势。</small>');
    return;
  }
  const yesterday = last.date === today() && Date.parse(last.date) - Date.parse(prior.date) === 86400000;
  node.innerHTML = `<div class="trend-head">${title}<small>最近 ${rows.length} 次记录</small></div>
    <small>${last.date} · 较${yesterday ? '昨日' : '上次'}（${prior.date}）</small>
    <div class="trend-changes">${delta('总资产', last.total - prior.total)}${delta('净资产', last.net - prior.net)}</div>
    ${chart(rows)}`;
}
