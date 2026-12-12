/* 统计分析：频率、遗漏、奇偶、大小、和值、跨度、三区、AC 值、连号、重号
 * 全部基于本地已抓到的历史期次计算，不请求外部接口。
 */
(function (global) {
  'use strict';

  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }

  function freqMap(list, min, max) {
    var f = {};
    for (var n = min; n <= max; n++) f[n] = 0;
    for (var i = 0; i < list.length; i++) if (f[list[i]] !== undefined) f[list[i]]++;
    return f;
  }

  function collect(draws, field) {
    var out = [];
    for (var i = 0; i < draws.length; i++) {
      var v = draws[i][field];
      if (v !== null && v !== undefined && !isNaN(v)) out.push(v);
    }
    return out;
  }

  function percentile(sortedArr, p) {
    if (!sortedArr.length) return 0;
    var idx = Math.floor((sortedArr.length - 1) * p);
    return sortedArr[idx];
  }

  function stats(nums) {
    if (!nums.length) return { n: 0, min: 0, max: 0, avg: 0, p10: 0, p90: 0, sorted: [] };
    var s = nums.slice().sort(function (a, b) { return a - b; });
    var sum = 0;
    for (var i = 0; i < s.length; i++) sum += s[i];
    return {
      n: s.length, min: s[0], max: s[s.length - 1],
      avg: Math.round(sum / s.length * 100) / 100,
      p10: percentile(s, 0.1), p90: percentile(s, 0.9), sorted: s
    };
  }

  /* AC 值（组合幅度）：不同差值个数 - (选号个数-1) */
  function acValue(sortedNums) {
    var diffs = {}, c = 0;
    for (var i = 0; i < sortedNums.length; i++) {
      for (var j = i + 1; j < sortedNums.length; j++) {
        var d = Math.abs(sortedNums[i] - sortedNums[j]);
        if (!diffs[d]) { diffs[d] = 1; c++; }
      }
    }
    return Math.max(0, c - (sortedNums.length - 1));
  }

  /* 连号组数：相邻且差 1 的段数 */
  function consecutiveGroups(sortedNums) {
    var groups = 0, run = 0;
    for (var i = 1; i < sortedNums.length; i++) {
      if (sortedNums[i] - sortedNums[i - 1] === 1) {
        if (run === 0) groups++;
        run++;
      } else run = 0;
    }
    return groups;
  }

  function zoneOf(n, min, max, zones) {
    var step = (max - min + 1) / zones;
    var z = Math.floor((n - min) / step);
    if (z >= zones) z = zones - 1;
    return z;
  }

  function asSet(arr) { var m = {}; for (var i = 0; i < arr.length; i++) m[arr[i]] = 1; return m; }

  /* ---------- 选号型（双色球/大乐透/七乐彩/快乐8）---------- */
  function analyzePick(def, draws) {
    var gMain = def.groups[0], gSpec = def.groups[1] || null;
    var n = draws.length;
    var mainFreq = {}, specFreq = {}, specFreqAll = {};
    var i, j, d;

    for (i = 0; i < n; i++) {
      d = draws[i];
      var mf = freqMap(d.main, gMain.min, gMain.max);
      Object.keys(mf).forEach(function (k) {
        mainFreq[k] = (mainFreq[k] || 0) + mf[k];
        if (!specFreqAll[k]) specFreqAll[k] = zeros(2);
      });
      if (gSpec) {
        var sf = freqMap(d.special, gSpec.min, gSpec.max);
        Object.keys(sf).forEach(function (k) { specFreq[k] = (specFreq[k] || 0) + sf[k]; });
      }
    }
    if (gSpec) for (var m = gSpec.min; m <= gSpec.max; m++) if (specFreq[m] === undefined) specFreq[m] = 0;
    for (var q = gMain.min; q <= gMain.max; q++) if (mainFreq[q] === undefined) mainFreq[q] = 0;

    /* 遗漏：draws[0] 是最新一期，index 越小越新 */
    var omission = {}, lastIssue = {}, maxOmission = {};
    for (var num = gMain.min; num <= gMain.max; num++) { omission[num] = -1; maxOmission[num] = 0; }
    Object.keys(omission).forEach(function (k) {
      var seenAt = -1;
      for (i = 0; i < n; i++) if (draws[i].main.indexOf(Number(k)) >= 0) { seenAt = i; break; }
      omission[k] = seenAt < 0 ? n : seenAt;
    });
    Object.keys(maxOmission).forEach(function (k) {
      var gap = 0, best = 0, hit = false;
      for (i = 0; i < n; i++) {
        if (draws[i].main.indexOf(Number(k)) >= 0) { if (i === 0) hit = true; if (gap > best) best = gap; gap = 0; }
        else gap++;
      }
      if (gap > best) best = gap;
      maxOmission[k] = best;
    });

    var specOmission = {};
    if (gSpec) {
      for (var snum = gSpec.min; snum <= gSpec.max; snum++) {
        var at = -1;
        for (i = 0; i < n; i++) if (draws[i].special.indexOf(Number(snum)) >= 0) { at = i; break; }
        specOmission[snum] = at < 0 ? n : at;
      }
    }

    /* 形态指标 */
    var sumList = [], spanList = [], acList = [], oddList = [], bigList = [], repeatList = [], consList = [];
    var zoneDist = [], zones = 3;
    for (i = 0; i < zones; i++) zoneDist.push(zeros(0));
    var zoneCounts = zeros(zones), zoneHit = zeros(zones);
    var oddHist = {}, bigHist = {};

    for (i = 0; i < n; i++) {
      d = draws[i];
      var sorted = d.main.slice().sort(function (a, b) { return a - b; });
      var sum = 0, odd = 0, big = 0, zc = zeros(zones);
      for (j = 0; j < sorted.length; j++) {
        sum += sorted[j];
        if (sorted[j] % 2 === 1) odd++;
        if (sorted[j] > (gMain.min + gMain.max) / 2) big++;
        zc[zoneOf(sorted[j], gMain.min, gMain.max, zones)]++;
      }
      for (j = 0; j < zones; j++) zoneCounts[j]++;
      sumList.push(sum);
      spanList.push(sorted[sorted.length - 1] - sorted[0]);
      acList.push(acValue(sorted));
      oddList.push(odd);
      bigList.push(big);
      consList.push(consecutiveGroups(sorted));
      var ok = sorted.length + '奇' + (gMain.count - sorted.length) + '偶';
      oddHist[odd + '/' + (gMain.count - odd)] = (oddHist[odd + '/' + (gMain.count - odd)] || 0) + 1;
      bigHist[big + '/' + (gMain.count - big)] = (bigHist[big + '/' + (gMain.count - big)] || 0) + 1;
      if (i + 1 < n) {
        var prev = asSet(draws[i + 1].main), rep = 0;
        for (j = 0; j < sorted.length; j++) if (prev[sorted[j]]) rep++;
        repeatList.push(rep);
      }
      for (j = 0; j < zones; j++) if (zc[j] > zoneHit[j]) zoneHit[j] = zc[j];
    }

    /* 每区平均出号个数 */
    var zoneAvg = zeros(zones);
    for (i = 0; i < n; i++) {
      var zz = draws[i].main.slice().sort(function (a, b) { return a - b; });
      for (j = 0; j < zz.length; j++) zoneAvg[zoneOf(zz[j], gMain.min, gMain.max, zones)]++;
    }
    for (j = 0; j < zones; j++) zoneAvg[j] = Math.round(zoneAvg[j] / n * 100) / 100;

    var sumSt = stats(sumList), spanSt = stats(spanList), acSt = stats(acList);
    var expectedAvg = (gMain.min + gMain.max) * gMain.count / 2;

    return {
      kind: 'pick', draws: n, def: def, gMain: gMain, gSpec: gSpec,
      mainFreq: mainFreq, specFreq: specFreq,
      omission: omission, specOmission: specOmission, maxOmission: maxOmission,
      sum: sumSt, sumExpect: Math.round(expectedAvg * 100) / 100,
      span: spanSt, ac: acSt,
      oddHist: oddHist, bigHist: bigHist,
      repeatDist: histOf(repeatList), consDist: histOf(consList),
      zoneAvg: zoneAvg, zones: zones,
      sumList: sumList
    };
  }

  function histOf(arr) {
    var h = {};
    for (var i = 0; i < arr.length; i++) h[arr[i]] = (h[arr[i]] || 0) + 1;
    return h;
  }

  /* ---------- 数字型（福彩3D/排列3/排列5）---------- */
  function analyzePositional(def, draws) {
    var g = def.groups[0], pos = g.count;
    var perPos = [];
    for (var p = 0; p < pos; p++) {
      var f = {};
      for (var d = 0; d <= 9; d++) f[d] = 0;
      perPos.push(f);
    }
    var omission = [];
    for (p = 0; p < pos; p++) {
      var o = {};
      for (d = 0; d <= 9; d++) {
        var at = -1;
        for (var i = 0; i < draws.length; i++) if (draws[i].main[p] === d) { at = i; break; }
        o[d] = at < 0 ? draws.length : at;
      }
      omission.push(o);
    }
    var sumList = [], spanList = [], oddList = [], patternHist = {};
    for (i = 0; i < draws.length; i++) {
      var nums = draws[i].main, sum = 0, odd = 0;
      for (p = 0; p < nums.length; p++) {
        perPos[p][nums[p]]++;
        sum += nums[p];
        if (nums[p] % 2 === 1) odd++;
      }
      var sorted = nums.slice().sort(function (a, b) { return a - b; });
      sumList.push(sum);
      spanList.push(sorted[sorted.length - 1] - sorted[0]);
      oddList.push(odd);
      var uniq = asSet(nums), uc = Object.keys(uniq).length;
      var shape = uc === nums.length ? '组六(全不同)' : (uc === nums.length - 1 ? '组三(一对)' : '豹子(全同)');
      patternHist[shape] = (patternHist[shape] || 0) + 1;
    }
    return {
      kind: 'positional', draws: draws.length, def: def, g: g, pos: pos,
      perPosFreq: perPos, omission: omission,
      sum: stats(sumList), span: stats(spanList),
      oddDist: histOf(oddList), patternHist: patternHist
    };
  }

  function analyze(def, draws) {
    if (!draws || !draws.length) return null;
    return def.kind === 'positional' ? analyzePositional(def, draws) : analyzePick(def, draws);
  }

  /* 冷热分层：按频率排名切三档 */
  function tiers(freq) {
    var keys = Object.keys(freq).map(Number).sort(function (a, b) { return freq[b] - freq[a] || a - b; });
    var third = Math.max(1, Math.floor(keys.length / 3));
    return { hot: keys.slice(0, third), warm: keys.slice(third, third * 2), cold: keys.slice(third * 2) };
  }

  function topN(freq, n, desc) {
    var keys = Object.keys(freq).map(Number);
    keys.sort(function (a, b) { return desc ? freq[b] - freq[a] : freq[a] - freq[b]; });
    return keys.slice(0, n);
  }

  global.ANALYZE = {
    analyze: analyze, tiers: tiers, topN: topN, stats: stats,
    acValue: acValue, consecutiveGroups: consecutiveGroups, zoneOf: zoneOf, asSet: asSet
  };
})(window);
