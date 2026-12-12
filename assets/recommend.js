/* 号码推荐：多种统计策略生成候选组合，并给出每个组合的构造依据。
 * 重要：这些策略只改变“怎么选号”，不改变任何一注的中奖概率。
 */
(function (global) {
  'use strict';

  var STRATEGIES = [
    { id: 'hot', name: '高频主导', desc: '偏向近期出现次数最多的号码' },
    { id: 'overdue', name: '遗漏回补', desc: '偏向当前遗漏期数最大的号码' },
    { id: 'balanced', name: '冷热均衡', desc: '热/温/冷三档按比例搭配' },
    { id: 'hotcold', name: '冷热对冲', desc: '一半取最热、一半取最冷' },
    { id: 'lowfreq', name: '低频逆向', desc: '偏向长期出现次数最少的号码' },
    { id: 'random', name: '纯随机', desc: '不考虑任何历史特征，等概率抽取' }
  ];

  function randInt(max) { return Math.floor(Math.random() * max); }

  /* 权重不放回抽样 */
  function weightedPick(pool, weightOf, count) {
    var cand = pool.slice(), out = [];
    while (out.length < count && cand.length) {
      var total = 0, w = [];
      for (var i = 0; i < cand.length; i++) {
        var v = weightOf(cand[i]);
        if (v < 0) v = 0;
        w.push(v); total += v;
      }
      if (total <= 0) { out.push(cand.splice(randInt(cand.length), 1)[0]); continue; }
      var r = Math.random() * total, acc = 0, idx = cand.length - 1;
      for (i = 0; i < cand.length; i++) { acc += w[i]; if (r <= acc) { idx = i; break; } }
      out.push(cand.splice(idx, 1)[0]);
    }
    return out;
  }

  function weightFn(kind, ctx, group) {
    var min = group.min, max = group.max;
    if (kind === 'random') return function () { return 1; };
    if (kind === 'hot') return function (n) { return Math.pow((ctx.freq[n] || 0) + 1, 2.2); };
    if (kind === 'lowfreq') return function (n) { return Math.pow((ctx.maxFreq - (ctx.freq[n] || 0)) + 1, 2.2); };
    if (kind === 'overdue') return function (n) { return Math.pow((ctx.omission[n] || 0) + 1, 1.8); };
    if (kind === 'balanced') return function (n) {
      var t = ctx.tierOf(n);
      return t === 'hot' ? 3 : (t === 'warm' ? 3 : 3);
    };
    if (kind === 'hotcold') return function (n) {
      var t = ctx.tierOf(n);
      return t === 'hot' ? 4 : (t === 'cold' ? 4 : 1);
    };
    return function () { return 1; };
  }

  function makeCtx(freq, omission, maxOverride) {
    var vals = Object.keys(freq).map(function (k) { return freq[k]; });
    var maxFreq = 0;
    for (var i = 0; i < vals.length; i++) if (vals[i] > maxFreq) maxFreq = vals[i];
    var order = Object.keys(freq).map(Number).sort(function (a, b) { return freq[b] - freq[a]; });
    var third = Math.max(1, Math.floor(order.length / 3));
    var tier = {};
    for (i = 0; i < order.length; i++) tier[order[i]] = i < third ? 'hot' : (i < third * 2 ? 'warm' : 'cold');
    return {
      freq: freq, omission: omission, maxFreq: maxFreq,
      tierOf: function (n) { return tier[n] || 'warm'; }
    };
  }

  /* 形态指标 */
  function metrics(nums, group) {
    var sorted = nums.slice().sort(function (a, b) { return a - b; });
    var sum = 0, odd = 0, big = 0, zones = [0, 0, 0];
    for (var i = 0; i < sorted.length; i++) {
      sum += sorted[i];
      if (sorted[i] % 2 === 1) odd++;
      if (sorted[i] > (group.min + group.max) / 2) big++;
      zones[ANALYZE.zoneOf(sorted[i], group.min, group.max, 3)]++;
    }
    return {
      sorted: sorted, sum: sum, odd: odd, even: sorted.length - odd,
      big: big, small: sorted.length - big, zones: zones,
      span: sorted[sorted.length - 1] - sorted[0],
      ac: ANALYZE.acValue(sorted),
      cons: ANALYZE.consecutiveGroups(sorted)
    };
  }

  function okConstraints(mm, prof) {
    if (prof.sum.n < 10) return true;
    if (mm.sum < prof.sum.p10 || mm.sum > prof.sum.p90) return false;
    if (mm.odd === 0 || mm.odd === mm.sorted.length) return false;
    if (mm.cons > 2) return false;
    if (mm.sorted.length >= 5 && mm.ac < 4) return false;
    return true;
  }

  function labelFor(nums, ctx, group) {
    var tags = [];
    for (var i = 0; i < nums.length; i++) {
      var t = ctx.tierOf(nums[i]);
      tags.push(t);
    }
    var hot = tags.filter(function (x) { return x === 'hot'; }).length;
    var cold = tags.filter(function (x) { return x === 'cold'; }).length;
    var warm = tags.length - hot - cold;
    return '热 ' + hot + ' / 温 ' + warm + ' / 冷 ' + cold;
  }

  /* ---------- 选号型生成 ---------- */
  function genPick(def, prof, strategy, count) {
    var gMain = prof.gMain, gSpec = prof.gSpec;
    var seen = {}, pool = [];
    for (var n = gMain.min; n <= gMain.max; n++) pool.push(n);
    var ctxMain = makeCtx(prof.mainFreq, prof.omission);
    var wfMain = weightFn(strategy, ctxMain, gMain);

    var specPool = null, ctxSpec = null, wfSpec = null;
    if (gSpec) {
      specPool = [];
      for (var s = gSpec.min; s <= gSpec.max; s++) specPool.push(s);
      ctxSpec = makeCtx(prof.specFreq, prof.specOmission || {});
      wfSpec = weightFn(strategy, ctxSpec, gSpec);
    }

    var tickets = [], guard = 0;
    while (tickets.length < count && guard < count * 60) {
      guard++;
      var main, spec;
      if (strategy === 'balanced') {
        main = balancedDraw(pool, ctxMain, gMain.count);
      } else if (strategy === 'hotcold') {
        main = hotColdDraw(pool, ctxMain, gMain);
      } else {
        main = weightedPick(pool, wfMain, gMain.count);
      }
      if (main.length !== gMain.count) continue;
      var mm = metrics(main, gMain);
      if (!okConstraints(mm, prof)) continue;
      spec = gSpec ? weightedPick(specPool, wfSpec, gSpec.count) : [];
      var key = mm.sorted.join(',') + '|' + spec.slice().sort(function (a, b) { return a - b; }).join(',');
      if (seen[key]) continue;
      seen[key] = 1;
      tickets.push(makeTicket(def, mm, spec, ctxMain, prof, strategy));
    }
    return tickets;
  }

  function balancedDraw(pool, ctx, need) {
    var hot = [], warm = [], cold = [];
    for (var i = 0; i < pool.length; i++) {
      var t = ctx.tierOf(pool[i]);
      if (t === 'hot') hot.push(pool[i]); else if (t === 'warm') warm.push(pool[i]); else cold.push(pool[i]);
    }
    var per = Math.floor(need / 3), out = [];
    out = out.concat(shuffle(hot).slice(0, per));
    out = out.concat(shuffle(warm).slice(0, per));
    out = out.concat(shuffle(cold).slice(0, need - out.length));
    if (out.length < need) out = out.concat(shuffle(hot.concat(warm).concat(cold).filter(function (x) { return out.indexOf(x) < 0; })).slice(0, need - out.length));
    return out;
  }

  function hotColdDraw(pool, ctx, g) {
    var hot = [], cold = [];
    for (var i = 0; i < pool.length; i++) {
      var t = ctx.tierOf(pool[i]);
      if (t === 'hot') hot.push(pool[i]); else if (t === 'cold') cold.push(pool[i]);
    }
    var need = g.count, half = Math.ceil(need / 2);
    var out = shuffle(hot).slice(0, half).concat(shuffle(cold).slice(0, need - half));
    if (out.length < need) {
      var rest = pool.filter(function (x) { return out.indexOf(x) < 0; });
      out = out.concat(shuffle(rest).slice(0, need - out.length));
    }
    return out;
  }

  function shuffle(a) {
    var r = a.slice();
    for (var i = r.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = r[i]; r[i] = r[j]; r[j] = t;
    }
    return r;
  }

  function makeTicket(def, mm, spec, ctxMain, prof, strategy) {
    var specSorted = spec.slice().sort(function (a, b) { return a - b; });
    return {
      main: mm.sorted, special: specSorted,
      sum: mm.sum, span: mm.span, odd: mm.odd, even: mm.even,
      big: mm.big, small: mm.small, zones: mm.zones, ac: mm.ac, cons: mm.cons,
      tierLabel: labelFor(mm.sorted, ctxMain, def.groups[0]),
      strategy: strategy,
      avgSum: prof.sum.avg, sumRange: [prof.sum.p10, prof.sum.p90]
    };
  }

  /* ---------- 数字型生成 ---------- */
  function genPositional(def, prof, strategy, count) {
    var out = [], seen = {}, guard = 0;
    var ctxs = [];
    for (var p = 0; p < prof.pos; p++) ctxs.push(makeCtx(prof.perPosFreq[p], prof.omission[p]));
    while (out.length < count && guard < count * 80) {
      guard++;
      var nums = [];
      for (var p2 = 0; p2 < prof.pos; p2++) {
        var g = def.groups[0];
        var digits = [];
        for (var d = g.min; d <= g.max; d++) digits.push(d);
        var wf = weightFn(strategy, ctxs[p2], g);
        nums.push(weightedPick(digits, wf, 1)[0]);
      }
      var sum = 0, uniq = ANALYZE.asSet(nums);
      for (var i = 0; i < nums.length; i++) sum += nums[i];
      if (prof.sum.n > 10 && (sum < prof.sum.p10 || sum > prof.sum.p90)) continue;
      var key = nums.join('');
      if (seen[key]) continue;
      seen[key] = 1;
      var uc = Object.keys(uniq).length;
      out.push({
        main: nums, special: [], sum: sum,
        // 组三/组六/豹子只是三位数的形态术语，五位玩法改用重复结构描述
        shape: nums.length === 3
          ? (uc === 3 ? '组六' : (uc === 2 ? '组三' : '豹子'))
          : (uc === nums.length ? '全不同' : (uc === 1 ? '全同' : uc + '个不同数字')),
        odd: nums.filter(function (x) { return x % 2 === 1; }).length,
        tierLabel: nums.map(function (x, i2) { return ctxs[i2].tierOf(x)[0].toUpperCase(); }).join(''),
        strategy: strategy
      });
    }
    return out;
  }

  function generate(def, prof, strategy, count) {
    if (!prof) return [];
    return def.kind === 'positional' ? genPositional(def, prof, strategy, count) : genPick(def, prof, strategy, count);
  }

  /* 目标期号：末 3 位为期次序号，+1 得到下一期。
     福彩形如 2026142（年前缀+序号），体彩形如 26141（2 位年前缀+序号）。
     仅用于展示与回测记录，跨年由平台自身序号规则决定。*/
  function nextIssue(latest) {
    var s = String(latest || '');
    if (s.length < 4) return s;
    var prefix = s.slice(0, s.length - 3);
    var seq = parseInt(s.slice(s.length - 3), 10);
    if (!prefix || isNaN(seq)) return s;
    var next = seq + 1;
    var str = String(next);
    while (str.length < 3) str = '0' + str;
    return prefix + str;
  }

  global.RECO = { strategies: STRATEGIES, generate: generate, metrics: metrics, nextIssue: nextIssue };
})(window);
