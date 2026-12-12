/* 彩种定义与数据归一化
 * kind: 'pick'       = 从号码池不重复选取（双色球/大乐透/七乐彩/快乐8）
 *       'positional' = 按位数字，可重复（福彩3D/排列3/排列5）
 */
(function (global) {
  'use strict';

  var LOTTERY_DEFS = {
    ssq: {
      key: 'ssq', name: '双色球', org: '福彩', kind: 'pick', price: 2,
      source: 'cwl.gov.cn?name=ssq', drawDays: '周二、四、日',
      groups: [
        { id: 'main', label: '红球', count: 6, min: 1, max: 33, color: 'red' },
        { id: 'special', label: '蓝球', count: 1, min: 1, max: 16, color: 'blue' }
      ],
      prizeNames: ['一等奖', '二等奖', '三等奖', '四等奖', '五等奖', '六等奖', '浮动奖'],
      // [红球命中数, 是否中蓝球] -> 奖级序号(1起)
      prizeTable: { '6,1': 1, '6,0': 2, '5,1': 3, '5,0': 4, '4,1': 4, '4,0': 5, '3,1': 5, '2,1': 6, '1,1': 6, '0,1': 6 }
    },
    dlt: {
      key: 'dlt', name: '超级大乐透', org: '体彩', kind: 'pick', price: 2,
      source: 'sporttery gameNo=85', drawDays: '周一、三、六',
      groups: [
        { id: 'main', label: '前区', count: 5, min: 1, max: 35, color: 'red' },
        { id: 'special', label: '后区', count: 2, min: 1, max: 12, color: 'blue' }
      ],
      prizeNames: ['一等奖', '二等奖', '三等奖', '四等奖', '五等奖', '六等奖', '七等奖'],
      // 现行规则共七奖级（体彩网《超级大乐透游戏规则》第二十五条）；旧九奖级表已废弃
      prizeTable: { '5,2': 1, '5,1': 2, '5,0': 3, '4,2': 3, '4,1': 4, '4,0': 5, '3,2': 5, '3,1': 6, '2,2': 6, '3,0': 7, '2,1': 7, '1,2': 7, '0,2': 7 }
    },
    qlc: {
      key: 'qlc', name: '七乐彩', org: '福彩', kind: 'pick', price: 2,
      source: 'cwl.gov.cn?name=qlc', drawDays: '周一、三、五',
      groups: [
        { id: 'main', label: '基本号', count: 7, min: 1, max: 30, color: 'red' },
        { id: 'special', label: '特别号', count: 1, min: 1, max: 30, color: 'blue' }
      ],
      prizeNames: ['一等奖', '二等奖', '三等奖', '四等奖', '五等奖', '六等奖', '七等奖'],
      prizeTable: { '7,0': 1, '6,1': 2, '6,0': 3, '5,1': 4, '5,0': 5, '4,1': 6, '4,0': 7 }
    },
    kl8: {
      key: 'kl8', name: '快乐8', org: '福彩', kind: 'pick', price: 2,
      source: 'cwl.gov.cn?name=kl8', drawDays: '每日',
      groups: [
        { id: 'main', label: '开奖号', count: 20, min: 1, max: 80, color: 'red' }
      ],
      // 快乐8 奖金按“选几”玩法分别计算，本页只做命中个数统计，不套用固定奖级表
      prizeTable: null, prizeNames: null
    },
    fc3d: {
      key: 'fc3d', name: '福彩3D', org: '福彩', kind: 'positional', price: 2,
      source: 'cwl.gov.cn?name=3d', drawDays: '每日',
      groups: [
        { id: 'main', label: '百十个位', count: 3, min: 0, max: 9, color: 'red' }
      ],
      prizeNames: ['直选', '组选三', '组选六'], prizeTable: null,
      // 福彩接口对 3D 不返回各奖级金额，回测按官方固定单注奖金折算
      fixedPrize: { 1: 1040, 2: 346, 3: 173 }
    },
    pl3: {
      key: 'pl3', name: '排列3', org: '体彩', kind: 'positional', price: 2,
      source: 'sporttery gameNo=35', drawDays: '每日',
      groups: [
        { id: 'main', label: '百十个位', count: 3, min: 0, max: 9, color: 'red' }
      ],
      prizeNames: ['直选', '组选三', '组选六'], prizeTable: null,
      fixedPrize: { 1: 1040, 2: 346, 3: 173 }
    },
    pl5: {
      key: 'pl5', name: '排列5', org: '体彩', kind: 'positional', price: 2,
      source: 'sporttery gameNo=350133', drawDays: '每日',
      groups: [
        { id: 'main', label: '五位数字', count: 5, min: 0, max: 9, color: 'red' }
      ],
      prizeNames: ['直选'], prizeTable: null,
      fixedPrize: { 1: 100000 }
    }
  };

  /* 未找到稳定免费官方源的彩种，如实登记而不是假装支持 */
  var UNAVAILABLE = [
    { key: 'qxc', name: '七星彩', reason: 'webapi.sporttery.cn 的 getHistoryPageListV1 对该彩种返回空列表，其余公开源均需付费 key。' }
  ];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function toIntList(s, sep) {
    if (!s) return [];
    var parts = String(s).split(sep || /[, ]+/), out = [];
    for (var i = 0; i < parts.length; i++) {
      var t = parts[i];
      if (t === '' || t == null) continue;
      var v = parseInt(t, 10);
      if (!isNaN(v)) out.push(v);
    }
    return out;
  }

  /* 福彩单条 -> 统一结构 */
  function fromCwl(rec) {
    var prizes = [];
    if (rec.prizegrades && rec.prizegrades.length) {
      for (var i = 0; i < rec.prizegrades.length; i++) {
        var p = rec.prizegrades[i];
        prizes.push({
          level: i + 1,
          count: p.typenum === '' || p.typenum == null ? null : parseInt(p.typenum, 10),
          amount: p.typemoney === '' || p.typemoney == null ? null : parseInt(p.typemoney, 10)
        });
      }
    }
    return {
      issue: rec.code,
      date: (rec.date || '').replace(/\(.*\)/, ''),
      week: rec.week || '',
      main: toIntList(rec.red),
      special: toIntList(rec.blue),
      sales: rec.sales ? parseInt(rec.sales, 10) : null,
      pool: rec.poolmoney ? parseInt(rec.poolmoney, 10) : null,
      note: rec.content || '',
      prizes: prizes
    };
  }

  /* 体彩单条 -> 统一结构；大乐透前区/后区按 5+2 切分 */
  function fromSporttery(rec, mainCount) {
    var all = toIntList(rec.lotteryDrawResult, /\s+/);
    var prizes = [];
    if (rec.prizeLevelList && rec.prizeLevelList.length) {
      for (var i = 0; i < rec.prizeLevelList.length; i++) {
        var p = rec.prizeLevelList[i];
        if (!p.prizeLevel) continue;
        if (/追加/.test(p.prizeLevel)) continue; // 追加投注单独口径，不混入基本奖级
        var c = (p.stakeCount == null || p.stakeCount === '') ? null : parseInt(String(p.stakeCount).replace(/,/g, ''), 10);
        var a = (p.stakeAmountFormat == null || p.stakeAmountFormat === '' || p.stakeAmountFormat === '-1')
          ? (p.stakeAmount && /^\d[\d,]*$/.test(p.stakeAmount) ? parseInt(String(p.stakeAmount).replace(/,/g, ''), 10) : null)
          : parseInt(String(p.stakeAmountFormat).replace(/,/g, ''), 10);
        prizes.push({ level: prizes.length + 1, name: p.prizeLevel, count: isNaN(c) ? null : c, amount: isNaN(a) ? null : a });
      }
    }
    return {
      issue: rec.lotteryDrawNum,
      date: rec.lotteryDrawTime || '',
      week: '',
      main: all.slice(0, mainCount),
      special: all.slice(mainCount),
      sales: null,
      pool: rec.poolBalanceAfterdraw ? parseInt(String(rec.poolBalanceAfterdraw).replace(/,/g, ''), 10) : null,
      note: '',
      prizes: prizes,
      drawOrder: toIntList(rec.lotteryUnsortDrawresult, /\s+/)
    };
  }

  function buildSeries(def, draws) {
    var clean = [], seen = {};
    for (var i = 0; i < draws.length; i++) {
      var d = draws[i];
      if (!d || !d.issue || !d.main || !d.main.length) continue;
      if (d.main.length !== def.groups[0].count) continue;
      if (seen[d.issue]) continue;
      seen[d.issue] = 1;
      clean.push(d);
    }
    clean.sort(function (a, b) { return String(a.issue) < String(b.issue) ? 1 : -1; });
    return clean;
  }

  function normalizeAll(raw) {
    var out = {};
    Object.keys(LOTTERY_DEFS).forEach(function (key) {
      var def = LOTTERY_DEFS[key], body = raw && raw[key], draws = [];
      if (body) {
        if (def.org === '福彩' && body.result) {
          for (var i = 0; i < body.result.length; i++) draws.push(fromCwl(body.result[i]));
        } else if (def.org === '体彩' && body.value && body.value.list) {
          var mc = def.groups[0].count;
          for (var j = 0; j < body.value.list.length; j++) draws.push(fromSporttery(body.value.list[j], mc));
        }
      }
      out[key] = { def: def, draws: buildSeries(def, draws), total: body && body.value ? body.value.total : null };
    });
    return out;
  }

  /* 号码池展开，供走势图与频率表使用 */
  function pool(def, groupId) {
    var g = null;
    for (var i = 0; i < def.groups.length; i++) if (def.groups[i].id === groupId) g = def.groups[i];
    var arr = [];
    if (!g) return arr;
    for (var n = g.min; n <= g.max; n++) arr.push(n);
    return arr;
  }

  global.LOTT = {
    defs: LOTTERY_DEFS,
    keys: ['ssq', 'dlt', 'qlc', 'kl8', 'fc3d', 'pl3', 'pl5'],
    unavailable: UNAVAILABLE,
    normalizeAll: normalizeAll,
    pool: pool,
    pad2: pad2,
    toIntList: toIntList
  };
})(window);
