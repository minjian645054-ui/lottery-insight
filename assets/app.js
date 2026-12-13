/* 界面装配 */
(function (global) {
  'use strict';

  var STATE = { key: 'ssq', tab: 'draw', window: 50, series: null, prof: null, reco: [] };

  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined && html !== null) {
      if (html.nodeType) n.appendChild(html); else n.innerHTML = html;
    }
    return n;
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function money(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e4) return (n / 1e4).toFixed(2) + ' 万';
    return n.toLocaleString('zh-CN');
  }
  function num(n) { return (n === null || n === undefined || isNaN(n)) ? '—' : Number(n).toLocaleString('zh-CN'); }
  function oneIn(p) {
    if (!p || !isFinite(p) || p <= 0) return '—';
    var v = 1 / p;
    if (v >= 1000000) return '约 ' + Math.round(v).toLocaleString('zh-CN') + ' 分之一';
    if (v >= 100) return '约 ' + Math.round(v).toLocaleString('zh-CN') + ' 分之一';
    return '约 ' + v.toFixed(1) + ' 分之一';
  }
  function pct(p) { return (p * 100).toFixed(p * 100 < 1 ? 4 : 2) + '%'; }

  function balls(def, arr, kind) {
    var wrap = el('div', 'balls');
    if (!arr || !arr.length) { wrap.appendChild(el('span', 'ball empty', '—')); return wrap; }
    for (var i = 0; i < arr.length; i++) {
      var cls = 'ball ' + (kind || 'red');
      var label = def.kind === 'positional' ? String(arr[i]) : LOTT.pad2(arr[i]);
      wrap.appendChild(el('span', cls, label));
      if (kind === 'red' && def.groups[1] && i === def.groups[0].count - 1) {
        wrap.appendChild(el('span', 'ball-sep', '+'));
      }
    }
    return wrap;
  }

  /* ---------- 顶部 ---------- */
  function renderChips() {
    var box = $('#lotteryChips');
    box.innerHTML = '';
    LOTT.keys.forEach(function (k) {
      var def = LOTT.defs[k];
      var s = STATE.series && STATE.series[k];
      var b = el('button', 'chip' + (k === STATE.key ? ' on' : '') + (!s || !s.draws.length ? ' nodata' : ''),
        esc(def.name) + (s && s.draws.length ? '' : ' ·'));
      b.title = def.name + '：' + (s && s.draws.length ? s.draws.length + ' 期' : '无数据');
      b.onclick = function () { STATE.key = k; refresh(); };
      box.appendChild(b);
    });
  }

  function renderTabs() {
    var box = $('#tabs');
    box.innerHTML = '';
    [['draw', '开奖查询'], ['analysis', '统计分析'], ['reco', '号码推荐'], ['backtest', '回测验证'], ['saved', '我的记录'], ['about', '说明']]
      .forEach(function (t) {
        var b = el('button', 'tab' + (t[0] === STATE.tab ? ' on' : ''), t[1]);
        b.onclick = function () { STATE.tab = t[0]; refresh(); };
        box.appendChild(b);
      });
  }

  /* ---------- 开奖查询 ---------- */
  function viewDraw(root) {
    var s = STATE.series[STATE.key], def = s.def, draws = s.draws;
    if (!draws.length) { root.appendChild(el('div', 'empty', '该彩种暂无抓取到数据，请先运行 scripts/fetch-data.sh')); return; }

    var latest = draws[0];
    var card = el('div', 'card latest');
    card.innerHTML =
      '<div class="latest-hd"><span class="lg">' + esc(def.name) + '</span>' +
      '<span class="org">' + esc(def.org) + '</span>' +
      '<span class="iss">第 ' + esc(latest.issue) + ' 期</span></div>' +
      '<div class="latest-date">' + esc(latest.date) + (latest.week ? ' 周' + esc(latest.week) : '') +
      ' · 开奖日 ' + esc(def.drawDays) + '</div>';
    var bw = el('div', 'latest-balls');
    bw.appendChild(balls(def, latest.main.concat(latest.special || []), 'red'));
    card.appendChild(bw);

    var kv = el('div', 'kv');
    function add(k, v) { var d = el('div', 'kv-i'); d.innerHTML = '<b>' + v + '</b><span>' + k + '</span>'; kv.appendChild(d); }
    if (latest.pool) add('奖池滚存', money(latest.pool));
    if (latest.sales) add('本期销量', money(latest.sales));
    add('已收录期数', draws.length + ' 期');
    add('数据源', esc(def.source));
    card.appendChild(kv);

    if (latest.note) card.appendChild(el('div', 'note-line', '中奖分布：' + esc(latest.note)));

    if (latest.prizes && latest.prizes.length && def.prizeNames) {
      var pt = el('table', 'tbl prizes');
      pt.innerHTML = '<thead><tr><th>奖级</th><th>注数</th><th>单注奖金</th></tr></thead>';
      var tb = el('tbody');
      latest.prizes.forEach(function (p, i) {
        var name = p.name || (def.prizeNames[i] || ('奖级' + (i + 1)));
        if (p.count === null && p.amount === null) return;
        var tr = el('tr');
        tr.innerHTML = '<td>' + esc(name) + '</td><td>' + num(p.count) + '</td><td>' + money(p.amount) + '</td>';
        tb.appendChild(tr);
      });
      pt.appendChild(tb);
      card.appendChild(pt);
    }
    root.appendChild(card);

    var bar = el('div', 'toolbar');
    var sel = el('select', 'sel');
    [['30', '近 30 期'], ['60', '近 60 期'], ['100', '近 100 期'], ['9999', '全部']].forEach(function (o) {
      var op = el('option', null, o[1]); op.value = o[0];
      if (o[0] === '60') op.selected = true;
      sel.appendChild(op);
    });
    var btnCsv = el('button', 'btn', '导出 CSV');
    bar.appendChild(el('label', 'lbl', '显示 ')).appendChild(sel);
    bar.appendChild(btnCsv);
    root.appendChild(bar);

    var table = el('table', 'tbl hist');
    var head = '<thead><tr><th>期号</th><th>日期</th><th>号码</th>';
    if (def.org === '福彩') head += '<th>销量</th>';
    head += '<th>奖池</th>';
    if (def.prizeNames) head += '<th>' + esc(def.prizeNames[0]) + '注数</th>';
    head += '</tr></thead>';
    table.innerHTML = head;
    var tbody = el('tbody');
    function fill(n) {
      tbody.innerHTML = '';
      var lim = Math.min(parseInt(n, 10), draws.length);
      for (var i = 0; i < lim; i++) {
        var d = draws[i];
        var tr = el('tr');
        var td = el('td');
        td.appendChild(balls(def, d.main.concat(d.special || []), 'red mini'));
        tr.innerHTML = '<td class="mono">' + esc(d.issue) + '</td><td class="mono dim">' + esc(d.date) + '</td>';
        tr.appendChild(td);
        if (def.org === '福彩') tr.appendChild(el('td', 'mono dim', money(d.sales)));
        tr.appendChild(el('td', 'mono dim', money(d.pool)));
        if (def.prizeNames) {
          var first = null;
          for (var q = 0; q < (d.prizes || []).length; q++) if (d.prizes[q].level === 1) first = d.prizes[q];
          tr.appendChild(el('td', 'mono', first ? num(first.count) : '—'));
        }
        tbody.appendChild(tr);
      }
    }
    table.appendChild(tbody);
    root.appendChild(table);
    fill(sel.value);
    sel.onchange = function () { fill(sel.value); };

    btnCsv.onclick = function () {
      var rows = [['期号', '日期', '主号码', '特别号码', '奖池', '销量']];
      for (var i = 0; i < draws.length; i++) {
        var d = draws[i];
        rows.push([d.issue, d.date, d.main.map(LOTT.pad2).join(' '), (d.special || []).map(LOTT.pad2).join(' '), d.pool || '', d.sales || '']);
      }
      var csv = rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      download(def.name + '_开奖.csv', '﻿' + csv);
    };
  }

  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  /* ---------- 统计分析 ---------- */
  function viewAnalysis(root) {
    var s = STATE.series[STATE.key], def = s.def;
    if (!s.draws.length) { root.appendChild(el('div', 'empty', '暂无数据')); return; }

    var bar = el('div', 'toolbar');
    bar.appendChild(el('label', 'lbl', '统计窗口 '));
    var sel = el('select', 'sel');
    [['30', '近 30 期'], ['50', '近 50 期'], ['100', '近 100 期'], ['9999', '全部 ' + s.draws.length + ' 期']].forEach(function (o) {
      var op = el('option', null, o[1]); op.value = o[0];
      if (o[0] === String(STATE.window)) op.selected = true;
      sel.appendChild(op);
    });
    bar.appendChild(sel);
    root.appendChild(bar);

    var body = el('div'); body.id = 'analysisBody';
    root.appendChild(body);

    function renderPickStats(box, def, prof, draws) {
      var g = prof.gMain;

      var fCard = el('div', 'card');
      fCard.appendChild(el('h3', null, '主号码出现频率（' + esc(g.label) + ' ' + g.min + '–' + g.max + '）'));
      var cv = el('canvas', 'chart'); cv.style.height = '200px';
      fCard.appendChild(cv); box.appendChild(fCard);
      var items = [];
      for (var m = g.min; m <= g.max; m++) {
        var t = ANALYZE.tiers(prof.mainFreq);
        var col = t.hot.indexOf(m) >= 0 ? '#e0533d' : (t.cold.indexOf(m) >= 0 ? '#3d7ee0' : '#9aa0b0');
        items.push({ label: String(m), v: prof.mainFreq[m] || 0, color: col });
      }
      requestAnimationFrame(function () { CHART.bars(cv, items); });

      box.appendChild(freqTable(def, prof));

      if (prof.gSpec) {
        var sc = el('div', 'card');
        sc.appendChild(el('h3', null, '特别号频率（' + esc(prof.gSpec.label) + '）'));
        sc.appendChild(specTable(prof));
        box.appendChild(sc);
      }

      var mCard = el('div', 'card');
      mCard.appendChild(el('h3', null, '形态指标'));
      mCard.appendChild(kvGrid([
        ['和值 平均', prof.sum.avg + '（理论 ' + prof.sumExpect + '）'],
        ['和值 常见区间', prof.sum.p10 + ' ~ ' + prof.sum.p90 + '（P10–P90）'],
        ['和值 极值', prof.sum.min + ' / ' + prof.sum.max],
        ['跨度 平均', prof.span.avg],
        ['AC 值 平均', prof.ac.avg],
        ['样本期数', prof.draws]
      ]));
      box.appendChild(mCard);

      var sumCard = el('div', 'card');
      sumCard.appendChild(el('h3', null, '和值走势'));
      var cv2 = el('canvas', 'chart'); cv2.style.height = '170px';
      sumCard.appendChild(cv2); box.appendChild(sumCard);
      requestAnimationFrame(function () {
        CHART.line(cv2, prof.sumList, { band: [prof.sum.p10, prof.sum.p90], color: '#4f6bed' });
      });

      var dCard = el('div', 'card');
      dCard.appendChild(el('h3', null, '分布统计'));
      dCard.appendChild(histTable('奇偶比（奇/偶）', prof.oddHist, g.count + 1));
      dCard.appendChild(histTable('大小比（大/小）', prof.bigHist, g.count + 1));
      dCard.appendChild(histTable('与上期重复号码个数', prof.repeatDist, g.count + 1));
      dCard.appendChild(histTable('连号组数', prof.consDist, Math.ceil(g.count / 2)));
      var zh = el('div', 'kv');
      for (var z = 0; z < prof.zones; z++) {
        var lo = g.min + Math.round((g.max - g.min + 1) / 3 * z);
        var hi = g.min + Math.round((g.max - g.min + 1) / 3 * (z + 1)) - 1;
        var d = el('div', 'kv-i');
        d.innerHTML = '<b>' + prof.zoneAvg[z] + '</b><span>第' + (z + 1) + '区 ' + lo + '–' + hi + '</span>';
        zh.appendChild(d);
      }
      dCard.appendChild(zh);
      box.appendChild(dCard);

      var tCard = el('div', 'card');
      tCard.appendChild(el('h3', null, '冷热榜'));
      var tt = ANALYZE.tiers(prof.mainFreq);
      tCard.appendChild(el('div', 'tier hot', '<b>热号</b> ' + tt.hot.map(function (x) { return LOTT.pad2(x) + '(' + prof.mainFreq[x] + ')'; }).join(' ')));
      tCard.appendChild(el('div', 'tier', '<b>温号</b> ' + tt.warm.map(function (x) { return LOTT.pad2(x) + '(' + prof.mainFreq[x] + ')'; }).join(' ')));
      tCard.appendChild(el('div', 'tier cold', '<b>冷号</b> ' + tt.cold.map(function (x) { return LOTT.pad2(x) + '(' + prof.mainFreq[x] + ')'; }).join(' ')));
      var om = [], i;
      for (i = g.min; i <= g.max; i++) om.push({ num: i, o: prof.omission[i] || 0 });
      om.sort(function (a, b) { return b.o - a.o; });
      tCard.appendChild(el('div', 'tier', '<b>当前遗漏最深</b> ' +
        om.slice(0, 10).map(function (x) { return LOTT.pad2(x.num) + '(' + x.o + '期)'; }).join(' ')));
      box.appendChild(tCard);

      box.appendChild(trendTable(def, draws));
    }

    function renderPositionalStats(box, def, prof, draws) {
      var g = def.groups[0];
      for (var p = 0; p < prof.pos; p++) {
        var c = el('div', 'card');
        c.appendChild(el('h3', null, '第 ' + (p + 1) + ' 位 数字频率'));
        var cv = el('canvas', 'chart'); cv.style.height = '150px';
        c.appendChild(cv); box.appendChild(c);
        (function (pp, canvas) {
          var items = [];
          for (var d = g.min; d <= g.max; d++) {
            var mx = 0, kk;
            for (kk in prof.perPosFreq[pp]) if (prof.perPosFreq[pp][kk] > mx) mx = prof.perPosFreq[pp][kk];
            items.push({ label: String(d), v: prof.perPosFreq[pp][d] || 0, color: (prof.perPosFreq[pp][d] || 0) === mx ? '#e0533d' : '#4f6bed' });
          }
          requestAnimationFrame(function () { CHART.bars(canvas, items); });
        })(p, cv);

        var row = el('div', 'kv');
        for (var d2 = g.min; d2 <= g.max; d2++) {
          var it = el('div', 'kv-i');
          it.innerHTML = '<b>' + prof.perPosFreq[p][d2] + '</b><span>' + d2 + ' · 遗漏' + prof.omission[p][d2] + '</span>';
          row.appendChild(it);
        }
        c.appendChild(row);
      }
      var mc = el('div', 'card');
      mc.appendChild(el('h3', null, '形态指标'));
      mc.appendChild(kvGrid([
        ['和值 平均', prof.sum.avg], ['和值 P10–P90', prof.sum.p10 + ' ~ ' + prof.sum.p90],
        ['跨度 平均', prof.span.avg], ['样本期数', prof.draws]
      ]));
      mc.appendChild(histTable('奇数个数分布', prof.oddDist, prof.pos + 1));
      mc.appendChild(histTable('号码形态', prof.patternHist, 3, true));
      box.appendChild(mc);
      var lc = el('div', 'card');
      lc.appendChild(el('h3', null, '和值走势'));
      var cvs = el('canvas', 'chart'); cvs.style.height = '170px';
      lc.appendChild(cvs); box.appendChild(lc);
      var sums = [];
      for (var i = 0; i < draws.length; i++) {
        var t = 0; for (var j = 0; j < draws[i].main.length; j++) t += draws[i].main[j];
        sums.push(t);
      }
      requestAnimationFrame(function () { CHART.line(cvs, sums, { band: [prof.sum.p10, prof.sum.p90] }); });
    }

    function kvGrid(pairs) {
      var w = el('div', 'kv kv-wrap');
      pairs.forEach(function (x) {
        var d = el('div', 'kv-i');
        d.innerHTML = '<b>' + esc(x[1]) + '</b><span>' + esc(x[0]) + '</span>';
        w.appendChild(d);
      });
      return w;
    }

    function freqTable(def, prof) {
      var g = prof.gMain;
      var t = el('table', 'tbl');
      t.innerHTML = '<thead><tr><th>号码</th><th>次数</th><th>频率</th><th>当前遗漏</th><th>区间最大遗漏</th></tr></thead>';
      var tb = el('tbody');
      var rows = [];
      for (var m = g.min; m <= g.max; m++) rows.push(m);
      rows.sort(function (a, b) { return prof.mainFreq[b] - prof.mainFreq[a] || a - b; });
      rows.forEach(function (m) {
        var f = prof.mainFreq[m] || 0;
        var tr = el('tr');
        var td0 = el('td');
        td0.appendChild(balls(def, [m], 'red mini'));
        tr.innerHTML = '<td class="mono">' + f + '</td><td class="mono dim">' + pct(f / prof.draws) +
          '</td><td class="mono">' + (prof.omission[m] || 0) + '</td><td class="mono dim">' + (prof.maxOmission[m] || 0) + '</td>';
        tr.insertBefore(td0, tr.firstChild);
        tb.appendChild(tr);
      });
      t.appendChild(tb);
      var c = el('div', 'card');
      c.appendChild(el('h3', null, '号码明细（按出现次数排序）'));
      c.appendChild(t);
      return c;
    }

    function specTable(prof) {
      var g = prof.gSpec;
      var w = el('div', 'balls big');
      var rows = [];
      for (var s = g.min; s <= g.max; s++) rows.push(s);
      rows.sort(function (a, b) { return prof.specFreq[b] - prof.specFreq[a]; });
      rows.forEach(function (s) {
        var b = el('span', 'ball blue', LOTT.pad2(s) + '<i>' + prof.specFreq[s] + '</i>');
        b.title = '遗漏 ' + (prof.specOmission[s] || 0) + ' 期';
        w.appendChild(b);
      });
      return w;
    }

    function histTable(title, hist, size, isText) {
      var keys = Object.keys(hist);
      keys.sort(function (a, b) { return isText ? hist[b] - hist[a] : Number(b) - Number(a); });
      var box = el('div', 'hist');
      box.appendChild(el('h4', null, esc(title)));
      var total = 0;
      keys.forEach(function (k) { total += hist[k]; });
      keys.forEach(function (k) {
        var r = el('div', 'hist-r');
        var p = total ? hist[k] / total : 0;
        r.innerHTML = '<span class="hk">' + esc(k) + '</span><span class="hb"><i style="width:' +
          Math.max(2, p * 100).toFixed(1) + '%"></i></span><span class="hv">' + hist[k] + ' · ' + (p * 100).toFixed(1) + '%</span>';
        box.appendChild(r);
      });
      return box;
    }

    function trendTable(def, draws) {
      var g = def.groups[0];
      var t = el('table', 'tbl trend');
      var head = '<thead><tr><th>期号</th>';
      for (var n = g.min; n <= g.max; n++) head += '<th>' + n + '</th>';
      head += '</tr></thead>';
      t.innerHTML = head;
      var tb = el('tbody');
      var show = draws.slice(0, Math.min(30, draws.length)).reverse();
      show.forEach(function (d) {
        var set = {};
        d.main.forEach(function (x) { set[x] = 1; });
        var tr = el('tr');
        tr.innerHTML = '<td class="mono dim">' + esc(d.issue) + '</td>';
        for (var m = g.min; m <= g.max; m++) {
          tr.appendChild(el('td', set[m] ? 'hit' : '', set[m] ? String(m) : ''));
        }
        tb.appendChild(tr);
      });
      t.appendChild(tb);
      var c = el('div', 'card');
      c.appendChild(el('h3', null, '走势图（近 ' + show.length + ' 期，倒序）'));
      var wrap = el('div', 'scrollx');
      wrap.appendChild(t);
      c.appendChild(wrap);
      return c;
    }

    function boot() {
      body.innerHTML = '';
      var n = parseInt(sel.value, 10);
      var draws = s.draws.slice(0, Math.min(n, s.draws.length));
      var prof = ANALYZE.analyze(def, draws);
      STATE.prof = prof;
      if (!prof) { body.appendChild(el('div', 'empty', '样本不足')); return; }
      if (def.kind === 'positional') renderPositionalStats(body, def, prof, draws);
      else renderPickStats(body, def, prof, draws);
    }
    sel.onchange = boot;
    boot();
  }

  /* ---------- 号码推荐 ---------- */
  function viewReco(root) {
    var s = STATE.series[STATE.key], def = s.def;
    if (!s.draws.length) { root.appendChild(el('div', 'empty', '暂无数据')); return; }

    root.appendChild(el('div', 'warn',
      '<b>先说清楚：</b>下面这些号码的中奖概率，和你闭着眼随便填的完全一样。' +
      '策略只影响“怎么选”，不影响“会不会中”。开奖是独立随机事件，历史号码不影响未来。'));

    var card = el('div', 'card');
    card.appendChild(el('h3', null, '生成参数'));
    var bar = el('div', 'toolbar');

    var selStr = el('select', 'sel');
    RECO.strategies.forEach(function (x) {
      var op = el('option', null, x.name); op.value = x.id; op.title = x.desc; selStr.appendChild(op);
    });
    var selCnt = el('select', 'sel');
    [1, 3, 5, 10].forEach(function (c) {
      var op = el('option', null, c + ' 注'); op.value = c; if (c === 5) op.selected = true; selCnt.appendChild(op);
    });
    var selWin = el('select', 'sel');
    [[30, '近30期'], [50, '近50期'], [100, '近100期'], [9999, '全部']].forEach(function (o) {
      var op = el('option', null, o[1]); op.value = o[0]; if (o[0] === 50) op.selected = true; selWin.appendChild(op);
    });
    var btn = el('button', 'btn primary', '生成推荐');

    bar.appendChild(el('label', 'lbl', '策略 ')).appendChild(selStr);
    bar.appendChild(el('label', 'lbl', '窗口 ')).appendChild(selWin);
    bar.appendChild(el('label', 'lbl', '注数 ')).appendChild(selCnt);
    bar.appendChild(btn);
    card.appendChild(bar);
    card.appendChild(el('div', 'hint', '当前策略说明：' + esc(RECO.strategies[0].desc)));
    selStr.onchange = function () {
      for (var i = 0; i < RECO.strategies.length; i++) {
        if (RECO.strategies[i].id === selStr.value) { card.querySelector('.hint').textContent = '当前策略说明：' + RECO.strategies[i].desc; }
      }
    };
    root.appendChild(card);

    var out = el('div'); root.appendChild(out);

    btn.onclick = function () {
      var n = parseInt(selWin.value, 10);
      var draws = s.draws.slice(0, Math.min(n, s.draws.length));
      var prof = ANALYZE.analyze(def, draws);
      var tickets = RECO.generate(def, prof, selStr.value, parseInt(selCnt.value, 10));
      out.innerHTML = '';
      if (!tickets.length) { out.appendChild(el('div', 'empty', '当前约束下未能生成组合，请换策略或减少注数')); return; }
      var target = RECO.nextIssue(draws[0].issue);
      var info = el('div', 'card');
      info.innerHTML = '<h3>候选组合 · ' + esc(def.name) + ' 第 ' + esc(target) + ' 期（预估）</h3>' +
        '<div class="dim">基于近 ' + draws.length + ' 期统计生成；生成时间 ' +
        new Date().toLocaleString('zh-CN') + '</div>';
      out.appendChild(info);

      tickets.forEach(function (tk, idx) {
        var c = el('div', 'ticket');
        var hd = el('div', 'tk-hd');
        hd.appendChild(el('span', 'tk-no', '第 ' + (idx + 1) + ' 注'));
        var strat = null;
        for (var i = 0; i < RECO.strategies.length; i++) if (RECO.strategies[i].id === tk.strategy) strat = RECO.strategies[i];
        hd.appendChild(el('span', 'tag', strat ? strat.name : tk.strategy));
        c.appendChild(hd);
        c.appendChild(el('div', 'tk-balls', (function () {
          var w = el('div', 'balls');
          if (def.kind === 'positional') {
            for (var j = 0; j < tk.main.length; j++) w.appendChild(el('span', 'ball red', String(tk.main[j])));
          } else {
            for (j = 0; j < tk.main.length; j++) w.appendChild(el('span', 'ball red', LOTT.pad2(tk.main[j])));
            if (def.groups[1]) {
              w.appendChild(el('span', 'ball-sep', '+'));
              for (j = 0; j < tk.special.length; j++) w.appendChild(el('span', 'ball blue', LOTT.pad2(tk.special[j])));
            }
          }
          return w;
        })()));
        var meta = el('div', 'tk-meta');
        if (def.kind === 'positional') {
          meta.innerHTML = '<span>和值 <b>' + tk.sum + '</b></span><span>形态 <b>' + esc(tk.shape) + '</b></span>' +
            '<span>奇数 <b>' + tk.odd + '</b></span>';
        } else {
          meta.innerHTML = '<span>和值 <b>' + tk.sum + '</b></span><span>跨度 <b>' + tk.span + '</b></span>' +
            '<span>奇偶 <b>' + tk.odd + ':' + tk.even + '</b></span><span>大小 <b>' + tk.big + ':' + tk.small + '</b></span>' +
            '<span>AC <b>' + tk.ac + '</b></span>';
        }
        c.appendChild(meta);
        c.appendChild(el('div', 'tk-reason', '冷热构成 ' + esc(tk.tierLabel) +
          ' ｜ 历史' + (tk.avgSum ? '和值均值 ' + tk.avgSum + '，常见区间 ' + tk.sumRange[0] + '–' + tk.sumRange[1] : '样本不足')));
        var act = el('div', 'tk-act');
        var bs = el('button', 'btn small', '存入记录并等待开奖核对');
        bs.onclick = function () {
          BACKTEST.addSaved({ key: def.key, name: def.name, issue: target, ticket: { main: tk.main, special: tk.special || [] } });
          bs.textContent = '已存入'; bs.disabled = true;
        };
        act.appendChild(bs);
        c.appendChild(act);
        out.appendChild(c);
      });
    };
  }

  /* ---------- 回测验证 ---------- */
  function viewBacktest(root) {
    var s = STATE.series[STATE.key], def = s.def;
    if (s.draws.length < 17) { root.appendChild(el('div', 'empty', '历史期数不足，无法回测')); return; }

    var th = BACKTEST.theoretical(def);
    var tc = el('div', 'card');
    tc.appendChild(el('h3', null, '理论概率（与你实际怎么选号无关）'));
    var tg = el('div', 'kv kv-wrap');
    function addT(k, v) { var d = el('div', 'kv-i'); d.innerHTML = '<b>' + esc(v) + '</b><span>' + esc(k) + '</span>'; tg.appendChild(d); }
    addT('总组合数', num(th.totalCombos));
    addT('一注中头奖', '1 / ' + num(th.totalCombos));
    if (th.kind === 'pick') addT('中任意奖概率', th.anyPrize ? pct(th.anyPrize) + '（' + oneIn(th.anyPrize) + '）' : '按玩法而定');
    else if (th.rows) addT('直选命中', pct(th.rows[0].prob));
    tc.appendChild(tg);

    if (th.mainDist) {
      var box = el('div', 'hist');
      box.appendChild(el('h4', null, '主号码命中个数的理论分布'));
      th.mainDist.forEach(function (d) {
        var mx = th.mainDist[def.groups[0].count] ? th.mainDist[0].prob : 1;
        var p = d.prob;
        var r = el('div', 'hist-r');
        r.innerHTML = '<span class="hk">中 ' + d.hits + ' 个</span><span class="hb"><i style="width:' +
          Math.max(1.5, p / Math.max.apply(null, th.mainDist.map(function (x) { return x.prob; })) * 100).toFixed(1) +
          '%"></i></span><span class="hv">' + pct(p) + '</span>';
        box.appendChild(r);
      });
      tc.appendChild(box);
    }
    if (th.breakdown && th.breakdown.length) {
      var bt = el('table', 'tbl');
      bt.innerHTML = '<thead><tr><th>奖级</th><th>单注概率</th><th>约多少期/注一次</th></tr></thead>';
      var tb = el('tbody');
      th.breakdown.forEach(function (b) {
        var tr = el('tr');
        tr.innerHTML = '<td>' + esc(b.level) + '</td><td class="mono">' + pct(b.prob) + '</td><td class="mono dim">' + oneIn(b.prob) + '</td>';
        tb.appendChild(tr);
      });
      bt.appendChild(tb);
      tc.appendChild(bt);
    }
    root.appendChild(tc);

    var card = el('div', 'card');
    card.appendChild(el('h3', null, '策略走查回测'));
    card.appendChild(el('div', 'dim', '方法：对每一期，只用它之前的历史数据生成推荐，再和该期真实开奖比对。这是唯一能验证策略的办法。'));
    var bar = el('div', 'toolbar');
    var selStr = el('select', 'sel');
    RECO.strategies.forEach(function (x) { var op = el('option', null, x.name); op.value = x.id; selStr.appendChild(op); });
    var selP = el('select', 'sel');
    [20, 40, 60].forEach(function (c) { var op = el('option', null, '回测 ' + c + ' 期'); op.value = c; if (c === 40) op.selected = true; selP.appendChild(op); });
    var selN = el('select', 'sel');
    [1, 3, 5].forEach(function (c) { var op = el('option', null, '每期 ' + c + ' 注'); op.value = c; if (c === 3) op.selected = true; selN.appendChild(op); });
    var run = el('button', 'btn primary', '开始回测');
    bar.appendChild(selStr); bar.appendChild(selP); bar.appendChild(selN); bar.appendChild(run);
    card.appendChild(bar);
    var out = el('div'); card.appendChild(out);
    root.appendChild(card);

    run.onclick = function () {
      out.innerHTML = '';
      run.disabled = true; run.textContent = '计算中…';
      setTimeout(function () {
        try {
          var res = BACKTEST.walkForward(def, s.draws, selStr.value, parseInt(selP.value, 10), parseInt(selN.value, 10));
          run.disabled = false; run.textContent = '开始回测';
          if (!res.ok) { out.appendChild(el('div', 'empty', esc(res.reason))); return; }
          var g = el('div', 'kv kv-wrap');
          function add(k, v) { var d = el('div', 'kv-i'); d.innerHTML = '<b>' + esc(v) + '</b><span>' + esc(k) + '</span>'; g.appendChild(d); }
          add('实际回测期数', res.periods);
          add('生成注数', res.totalTickets);
          if (res.payable) {
            add('中奖注数', res.winCount);
            add('中奖率', res.winRate + '%');
            add('投入', num(res.cost) + ' 元');
            add('回收（按公开单注奖金）', num(res.prizeSum) + ' 元');
            add('净回报', (res.net >= 0 ? '+' : '') + num(res.net) + ' 元');
            add('回报率', res.roi + '%');
          } else {
            add('命中情况', '见下方分布');
          }
          out.appendChild(g);
          if (!res.payable) {
            out.appendChild(el('div', 'hint',
              '快乐8 的单注奖金取决于“选几”玩法（选一到选十），官方开奖数据不给固定奖级表，' +
              '因此这里不折算中奖率与回报率，只统计命中个数分布。'));
          }

          var hb = el('div', 'hist');
          hb.appendChild(el('h4', null, '实测命中个数分布'));
          var maxH = 0, ks = [];
          for (var k in res.hitDist) { ks.push(k); if (res.hitDist[k] > maxH) maxH = res.hitDist[k]; }
          ks.sort();
          ks.forEach(function (k) {
            var hits = k.replace('hit_', '');
            var r = el('div', 'hist-r');
            r.innerHTML = '<span class="hk">中 ' + hits + ' 个</span><span class="hb"><i style="width:' +
              (res.hitDist[k] / maxH * 100).toFixed(1) + '%"></i></span><span class="hv">' + res.hitDist[k] + '</span>';
            hb.appendChild(r);
          });
          out.appendChild(hb);

          var lb = el('div', 'card-in');
          var names = Object.keys(res.levelDist);
          if (names.length) {
            lb.appendChild(el('h4', null, '命中等级的实测次数'));
            names.sort(function (a, b) { return res.levelDist[b] - res.levelDist[a]; });
            var html = names.slice(0, 12).map(function (n) { return '<span class="pill">' + esc(n) + ' × ' + res.levelDist[n] + '</span>'; }).join('');
            lb.appendChild(el('div', 'pills', html));
            out.appendChild(lb);
          }
          out.appendChild(el('div', 'warn',
            '<b>结论怎么读：</b>把上面的“实测命中个数分布”和左侧“理论分布”对比。两者基本重合，' +
            '说明这套统计策略并没有真的提高命中率——它只是把同一批概率换了个说法。回报率长期为负也是这个原因：' +
            '彩票返奖率固定在 50%~65% 左右，长期期望必然为负。'));
        } catch (e) {
          run.disabled = false; run.textContent = '开始回测';
          out.appendChild(el('div', 'empty', '回测出错：' + esc(e.message)));
        }
      }, 30);
    };

    var saved = BACKTEST.loadSaved().filter(function (x) { return x.key === def.key; });
    if (saved.length) {
      var sc = el('div', 'card');
      sc.appendChild(el('h3', null, '我保存的号码 · ' + esc(def.name) + ' 开奖核对'));
      var st = el('table', 'tbl');
      st.innerHTML = '<thead><tr><th>目标期</th><th>号码</th><th>核对结果</th><th>删除</th></tr></thead>';
      var stb = el('tbody');
      saved.forEach(function (item) {
        var draw = null;
        for (var i = 0; i < s.draws.length; i++) if (String(s.draws[i].issue) === String(item.issue)) { draw = s.draws[i]; break; }
        var tr = el('tr');
        var tdBalls = el('td');
        tdBalls.appendChild(balls(def, item.ticket.main.concat(item.ticket.special || []), 'red mini'));
        var resTxt;
        if (!draw) resTxt = '<span class="pend">待开奖 / 期号不在已收录范围</span>';
        else {
          var r = BACKTEST.evaluate(def, item.ticket, draw);
          resTxt = r.level > 0
            ? '<span class="win">' + esc(r.levelName) + (r.amount ? ' · ' + money(r.amount) : '') + '</span>（主区中 ' + r.hitMain + ' 个）'
            : '<span class="lose">未中奖（主区中 ' + r.hitMain + ' 个）</span>';
        }
        tr.innerHTML = '<td class="mono">' + esc(item.issue) + '</td><td></td><td>' + resTxt + '</td><td></td>';
        tr.insertBefore(tdBalls, tr.children[1]);
        var td = el('td');
        var bd = el('button', 'btn small danger', '删');
        bd.onclick = function () { BACKTEST.removeSaved(item.id); refresh(); };
        td.appendChild(bd);
        tr.replaceChild(td, tr.children[3]);
        stb.appendChild(tr);
      });
      st.appendChild(stb);
      sc.appendChild(st);
      root.appendChild(sc);
    }
  }

  /* ---------- 我的记录 ---------- */
  function viewSaved(root) {
    var list = BACKTEST.loadSaved();
    var card = el('div', 'card');
    card.appendChild(el('h3', null, '已保存的候选号码（存于本机浏览器）'));
    if (!list.length) {
      card.appendChild(el('div', 'dim', '还没有记录。到「号码推荐」里点“存入记录并等待开奖核对”，之后开奖数据更新时会自动比中。'));
      root.appendChild(card); return;
    }
    var byDraw = {};
    list.forEach(function (item) {
      var s = STATE.series[item.key];
      if (!s) return;
      var draw = null;
      for (var i = 0; i < s.draws.length; i++) if (String(s.draws[i].issue) === String(item.issue)) { draw = s.draws[i]; break; }
      var r = draw ? BACKTEST.evaluate(s.def, item.ticket, draw) : null;
      if (!byDraw[item.key]) byDraw[item.key] = { name: s.def.name, def: s.def, total: 0, win: 0, hits: 0, cost: 0, back: 0 };
      var b = byDraw[item.key];
      b.total++; b.cost += s.def.price;
      if (r && r.level > 0) { b.win++; b.hits++; if (r.amount) b.back += r.amount; }
    });
    var summary = el('div', 'kv kv-wrap');
    Object.keys(byDraw).forEach(function (k) {
      var b = byDraw[k];
      var d = el('div', 'kv-i');
      d.innerHTML = '<b>' + b.win + ' / ' + b.total + '</b><span>' + esc(b.name) + ' 中奖/总数 · 投入' + b.cost + '元 回收' + num(b.back) + '元</span>';
      summary.appendChild(d);
    });
    card.appendChild(summary);
    card.appendChild(el('div', 'warn', '这张表就是你自己的真实战绩。它的中奖率会和「回测验证」里的理论值一致——这不是巧合，是因为选号方法本来就不影响结果。'));
    root.appendChild(card);

    var table = el('table', 'tbl');
    table.innerHTML = '<thead><tr><th>彩种</th><th>目标期</th><th>号码</th><th>存入时间</th><th>操作</th></tr></thead>';
    var tb = el('tbody');
    list.forEach(function (item) {
      var s = STATE.series[item.key], def = s ? s.def : null;
      var tr = el('tr');
      var tdB = el('td');
      if (def) tdB.appendChild(balls(def, item.ticket.main.concat(item.ticket.special || []), 'red mini'));
      tr.innerHTML = '<td>' + esc(item.name) + '</td><td class="mono">' + esc(item.issue) + '</td><td></td><td class="mono dim">' + esc(item.createdAt || '') + '</td><td></td>';
      tr.insertBefore(tdB, tr.children[2]);
      var td = el('td');
      var b = el('button', 'btn small danger', '删除');
      b.onclick = function () { BACKTEST.removeSaved(item.id); refresh(); };
      td.appendChild(b);
      tr.replaceChild(td, tr.children[4]);
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    root.appendChild(table);
  }

  /* ---------- 说明 ---------- */
  function viewAbout(root) {
    root.appendChild(el('div', 'warn',
      '<b>这个软件不预测彩票，也不该被当成预测工具。</b>每期开奖是独立随机事件，' +
      '历史号码对未来没有任何影响。冷热、遗漏、AC 值这些指标描述过去，不预示未来。' +
      '任何选号方式都不会改变双色球一等奖 1 / 17,721,088 这个概率。'));

    var c = el('div', 'card');
    c.appendChild(el('h3', null, '数据源'));
    c.appendChild(el('div', null,
      '<ul class="doc">' +
      '<li><b>中国福利彩票官网</b> cwl.gov.cn —— 双色球、七乐彩、福彩3D、快乐8。取 <code>/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice</code>。</li>' +
      '<li><b>中国体彩网</b> webapi.sporttery.cn —— 超级大乐透(gameNo=85)、排列3(35)、排列5(350133)。取 <code>/gateway/lottery/getHistoryPageListV1.qry</code>。</li>' +
      '<li>两个接口都是官方公开发布口径，无需 key、无调用额度，但<b>不允许浏览器跨域直连</b>，所以本应用采用「脚本抓取 → 静态 JSON → 前端分析」的结构。</li>' +
      '<li>数据写入时间见页脚。开奖公告以官方为准，本应用数据可能存在同步延迟。</li></ul>'));
    root.appendChild(c);

    var u = el('div', 'card');
    u.appendChild(el('h3', null, '未覆盖的彩种'));
    var html = '<ul class="doc">';
    LOTT.unavailable.forEach(function (x) { html += '<li><b>' + esc(x.name) + '</b>：' + esc(x.reason) + '</li>'; });
    html += '</ul>';
    u.appendChild(el('div', null, html));
    root.appendChild(u);

    var m = el('div', 'card');
    m.appendChild(el('h3', null, '怎么更新数据'));
    m.appendChild(el('div', null,
      '<pre class="code">bash scripts/fetch-data.sh 120</pre>' +
      '<div class="dim">脚本只依赖 curl，会依次请求 7 个彩种并在每次请求之间间隔 3 秒。' +
      '请求过密会触发对方风控（HTTP 567），遇到就把间隔调大再重跑。' +
      '仓库里已配好 GitHub Actions 定时任务，每天自动抓一次并提交。</div>'));
    root.appendChild(m);

    var p = el('div', 'card');
    p.appendChild(el('h3', null, '各彩种头奖真实概率'));
    var pt = el('table', 'tbl');
    pt.innerHTML = '<thead><tr><th>彩种</th><th>一注中头奖</th><th>单注 2 元的中奖成本期望</th></tr></thead>';
    var ptb = el('tbody');
    LOTT.keys.forEach(function (k) {
      var def = LOTT.defs[k];
      if (STATE.series[k] && STATE.series[k].draws.length) {
        var th = BACKTEST.theoretical(def);
        var tr = el('tr');
        tr.innerHTML = '<td>' + esc(def.name) + '</td><td class="mono">1 / ' + num(th.totalCombos) + '</td><td class="mono dim">返奖率长期低于 65%</td>';
        ptb.appendChild(tr);
      }
    });
    pt.appendChild(ptb);
    p.appendChild(pt);
    root.appendChild(p);

    var r = el('div', 'card');
    r.appendChild(el('h3', null, '合规提示'));
    r.appendChild(el('div', null,
      '<ul class="doc"><li>本应用只做开奖信息查询与统计演示，<b>不提供任何购彩、投注、代买、兑奖功能</b>。' +
      '中国大陆自 2015 年起已全面叫停互联网销售彩票。</li>' +
      '<li>未满 18 周岁不得购买彩票。请理性购彩，量力而行。</li>' +
      '<li>所有收藏与回测记录只存在你本机浏览器 localStorage，不上传任何服务器。</li></ul>'));
    root.appendChild(r);
  }

  /* ---------- 主刷新 ---------- */
  function refresh() {
    renderChips();
    renderTabs();
    var root = $('#view');
    root.innerHTML = '';
    if (!STATE.series || !STATE.series[STATE.key]) { root.appendChild(el('div', 'empty', '数据未加载')); return; }
    ({ draw: viewDraw, analysis: viewAnalysis, reco: viewReco, backtest: viewBacktest, saved: viewSaved, about: viewAbout }[STATE.tab])(root);
  }

  function applyData(raw) {
    STATE.series = LOTT.normalizeAll(raw.raw);
    var loaded = [];
    LOTT.keys.forEach(function (k) {
      if (STATE.series[k] && STATE.series[k].draws.length) loaded.push(LOTT.defs[k].name + ' ' + STATE.series[k].draws.length + '期');
    });
    document.getElementById('diag').textContent =
      '数据抓取时间 ' + (raw.generatedAt || '未知') + ' · 已载入 ' + loaded.length + '/7 个彩种：' + loaded.join('，');
    if (!STATE.series[STATE.key] || !STATE.series[STATE.key].draws.length) {
      for (var i = 0; i < LOTT.keys.length; i++) if (STATE.series[LOTT.keys[i]].draws.length) { STATE.key = LOTT.keys[i]; break; }
    }
    refresh();
  }

  function boot() {
    var raw = global.__LOTT_DATA__;
    if (!raw || !raw.raw) {
      document.getElementById('view').innerHTML =
        '<div class="empty">没有读到 data/draws.js。请先运行 <code>bash scripts/fetch-data.sh</code> 生成数据文件，再刷新本页。</div>';
      return;
    }
    applyData(raw);
  }

  /* APK 壳联网拉到更新的数据后调用：重新归一化并重绘 */
  function reload() {
    var raw = global.__LOTT_DATA__;
    if (!raw || !raw.raw) return false;
    applyData(raw);
    return true;
  }

  /* 「更新数据」：APK 内走原生直连官方接口；网页版只能重新拉线上的数据文件 */
  function remoteRefresh() {
    var diag = document.getElementById('diag');
    if (global.AndroidBridge && global.AndroidBridge.refresh) {
      if (diag) diag.textContent = '正在从官方接口抓取最新开奖（7 个彩种，约 30 秒）…';
      global.AndroidBridge.refresh();
      return;
    }
    if (diag) diag.textContent = '正在从线上拉取数据…';
    fetch('data/draws.js?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (text) {
        var a = text.indexOf('{');
        var b = text.lastIndexOf('}');
        if (a < 0 || b <= a) throw new Error('bad file');
        var d = JSON.parse(text.slice(a, b + 1));
        if (!d.raw) throw new Error('no raw');
        global.__LOTT_DATA__ = d;
        applyData(d);
      })
      .catch(function () {
        if (diag) diag.textContent = '更新失败：没拿到新的数据文件。手机上请装 APK 版，可直接从官方接口更新。';
      });
  }

  global.APP = { state: STATE, refresh: refresh, reload: reload };

  function init() {
    var btn = document.getElementById('btnRefresh');
    if (btn) btn.onclick = remoteRefresh;
    boot();
    // APK 壳需要知道页面当前数据的抓取时间，用来判断缓存/线上数据是否更新
    if (global.AndroidBridge && global.AndroidBridge.noteCurrent && global.__LOTT_DATA__) {
      try { global.AndroidBridge.noteCurrent(global.__LOTT_DATA__.generatedAt || ''); } catch (e) {}
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
