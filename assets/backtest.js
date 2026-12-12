/* 回测与校验
 * 1) 按官方中奖规则给一注号码评奖
 * 2) 走查式回测：只用“某期之前”的历史生成推荐，再和该期真实开奖比对
 * 3) 超几何分布理论值：算出任何选号策略的期望命中，用于证伪“策略有效”
 */
(function (global) {
  'use strict';

  function comb(n, k) {
    if (k < 0 || n < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    if (k > n - k) k = n - k;
    var r = 1;
    for (var i = 1; i <= k; i++) r = r * (n - k + i) / i;
    return Math.round(r);
  }

  function countHits(ticket, actual) {
    var m = {}, i;
    for (i = 0; i < actual.length; i++) m[actual[i]] = 1;
    var c = 0;
    for (i = 0; i < ticket.length; i++) if (m[ticket[i]]) c++;
    return c;
  }

  /* 选号型评奖 */
  function evalPick(def, ticket, draw) {
    var hm = countHits(ticket.main, draw.main);
    var hs = def.groups[1] ? countHits(ticket.special, draw.special) : 0;
    var level = 0;
    if (def.prizeTable) level = def.prizeTable[hm + ',' + hs] || 0;
    var p = prizeAt(draw, level, def);
    return {
      kind: 'pick', hitMain: hm, hitSpecial: hs, level: level,
      levelName: level ? (def.prizeNames[level - 1] || ('奖级' + level)) : '未中奖',
      amount: p.amount, count: p.count
    };
  }

  /* 数字型评奖：直看位、组看多重集合。组选奖金取决于开奖号码本身的重复结构 */
  function evalPositional(def, ticket, draw) {
    var t = ticket.main, a = draw.main, exact = t.length === a.length;
    for (var i = 0; i < t.length; i++) if (t[i] !== a[i]) { exact = false; break; }
    var multi = false, uniq = 0;
    if (def.groups[0].count === 3) {
      var ta = t.slice().sort(function (x, y) { return x - y; });
      var aa = a.slice().sort(function (x, y) { return x - y; });
      multi = ta.length === aa.length;
      for (var j = 0; j < ta.length && multi; j++) if (ta[j] !== aa[j]) multi = false;
      var set = {};
      for (var q = 0; q < aa.length; q++) set[aa[q]] = 1;
      uniq = Object.keys(set).length;
      if (multi && uniq < 2) multi = false; // 开奖为豹子，无组选奖
    }
    // 组选三（开奖号 2 个不同数字）与组选六（3 个不同数字）奖金不同
    var level = exact ? 1 : (multi ? (uniq === 2 ? 2 : 3) : 0);
    var p = prizeAt(draw, level, def);
    return {
      kind: 'positional', hitMain: countHits(t, a), hitSpecial: 0, level: level,
      levelName: exact ? '直选中' : (multi ? (uniq === 2 ? '组选三中' : '组选六中') : '未中奖'),
      amount: p.amount, count: p.count, exact: exact, grouped: multi
    };
  }

  /* 快乐8 只统计命中个数（奖金依“选几”玩法浮动，不套用固定表） */
  function evalCountOnly(def, ticket, draw) {
    var hm = countHits(ticket.main, draw.main);
    return { kind: 'count', hitMain: hm, hitSpecial: 0, level: 0, levelName: '命中 ' + hm + ' 个', amount: null, count: null };
  }

  function prizeAt(draw, level, def) {
    if (!level) return { amount: null, count: null };
    var found = null;
    if (draw.prizes) {
      for (var i = 0; i < draw.prizes.length; i++) {
        if (draw.prizes[i].level === level) { found = draw.prizes[i]; break; }
      }
    }
    var amount = found && found.amount != null ? found.amount : (def.fixedPrize ? def.fixedPrize[level] : null);
    return { amount: amount == null ? null : amount, count: found ? found.count : null };
  }

  function evaluate(def, ticket, draw) {
    if (!def || !ticket || !draw) return null;
    if (def.kind === 'positional') return evalPositional(def, ticket, draw);
    if (!def.prizeTable) return evalCountOnly(def, ticket, draw);
    return evalPick(def, ticket, draw);
  }

  /* ---------- 走查式回测 ---------- */
  function walkForward(def, draws, strategy, periods, perPeriod) {
    var usable = Math.min(periods, draws.length - 12);
    if (usable < 5) return { ok: false, reason: '历史期数不足，无法回测（需要至少 17 期）' };
    var hitDist = {}, levelDist = {}, winCount = 0, totalTickets = 0, prizeSum = 0;
    var cost = def.price * perPeriod * usable;

    for (var i = usable; i >= 1; i--) {
      var history = draws.slice(0, i);
      var actual = draws[i];
      var prof = ANALYZE.analyze(def, history);
      if (!prof) continue;
      var tickets = RECO.generate(def, prof, strategy, perPeriod);
      for (var t = 0; t < tickets.length; t++) {
        totalTickets++;
        var r = evaluate(def, tickets[t], actual);
        if (!r) continue;
        var hk = 'hit_' + r.hitMain;
        hitDist[hk] = (hitDist[hk] || 0) + 1;
        if (r.level > 0) {
          winCount++;
          levelDist[r.levelName] = (levelDist[r.levelName] || 0) + 1;
          if (r.amount) prizeSum += r.amount;
        } else if (r.kind === 'count') {
          levelDist[r.levelName] = (levelDist[r.levelName] || 0) + 1;
        }
      }
    }
    return {
      ok: true, def: def, strategy: strategy, periods: usable,
      // 快乐8 无固定奖级表（奖金随“选几”玩法浮动），金额类指标不适用
      payable: def.kind === 'positional' ? true : !!def.prizeTable,
      totalTickets: totalTickets, winCount: winCount,
      winRate: totalTickets ? Math.round(winCount / totalTickets * 10000) / 100 : 0,
      hitDist: hitDist, levelDist: levelDist,
      prizeSum: prizeSum, cost: cost,
      net: prizeSum - cost,
      roi: cost ? Math.round((prizeSum - cost) / cost * 10000) / 100 : 0
    };
  }

  /* ---------- 理论期望（超几何分布）---------- */
  function theoretical(def) {
    if (def.kind === 'positional') {
      var g = def.groups[0], digits = g.max - g.min + 1;
      var pExact = 1;
      for (var i = 0; i < g.count; i++) pExact *= digits;
      var rows = [];
      rows.push({ label: '直选命中', prob: 1 / pExact });
      if (g.count === 3) rows.push({ label: '组选命中(组三/组六)', prob: 1 / 220 });
      return { kind: 'positional', totalCombos: pExact, rows: rows, oneIn: pExact };
    }
    var gm = def.groups[0];
    var N = gm.max - gm.min + 1, D = gm.count, K = gm.count;
    var dist = [];
    for (var k = 0; k <= K; k++) {
      var p = comb(D, k) * comb(N - D, K - k) / comb(N, K);
      dist.push({ hits: k, prob: p });
    }
    var special = null;
    if (def.groups[1]) {
      var gs = def.groups[1];
      var NS = gs.max - gs.min + 1;
      special = { combos: comb(NS, gs.count), oneIn: comb(NS, gs.count) };
    }
    var prizeProb = 0, breakdown = [];
    if (def.prizeTable) {
      for (var key in def.prizeTable) {
        var parts = key.split(',');
        var hm = parseInt(parts[0], 10), hs = parseInt(parts[1], 10);
        var pm = comb(gm.count, hm) * comb((gm.max - gm.min + 1) - gm.count, gm.count - hm) / comb(gm.max - gm.min + 1, gm.count);
        var ps = 1;
        if (def.groups[1]) {
          var g2 = def.groups[1], n2 = g2.max - g2.min + 1;
          ps = comb(g2.count, hs) * comb(n2 - g2.count, g2.count - hs) / comb(n2, g2.count);
        }
        var pp = pm * ps;
        breakdown.push({ level: def.prizeNames[def.prizeTable[key] - 1] || ('奖级' + def.prizeTable[key]), prob: pp, oneIn: pp > 0 ? 1 / pp : Infinity });
        prizeProb += pp;
      }
      breakdown.sort(function (a, b) { return b.prob - a.prob; });
    }
    return {
      kind: 'pick', totalCombos: comb(gm.max - gm.min + 1, gm.count) * (special ? special.combos : 1),
      mainDist: dist, special: special, breakdown: breakdown,
      anyPrize: prizeProb, oneIn: prizeProb > 0 ? 1 / prizeProb : Infinity
    };
  }

  /* ---------- 本地收藏 / 待开奖记录 ---------- */
  var LS_KEY = 'lott.saved.v1';

  function loadSaved() {
    try { return JSON.parse(global.localStorage.getItem(LS_KEY) || '[]'); }
    catch (e) { return []; }
  }
  function saveAll(list) {
    try { global.localStorage.setItem(LS_KEY, JSON.stringify(list)); return true; }
    catch (e) { return false; }
  }
  function addSaved(item) {
    var list = loadSaved();
    item.id = Date.now() + '_' + Math.floor(Math.random() * 1000);
    item.createdAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    list.unshift(item);
    if (list.length > 500) list = list.slice(0, 500);
    saveAll(list);
    return item;
  }
  function removeSaved(id) {
    var list = loadSaved().filter(function (x) { return x.id !== id; });
    saveAll(list);
    return list;
  }

  global.BACKTEST = {
    evaluate: evaluate, walkForward: walkForward, theoretical: theoretical,
    comb: comb, countHits: countHits,
    loadSaved: loadSaved, addSaved: addSaved, removeSaved: removeSaved
  };
})(window);
