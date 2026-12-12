/* Canvas 图表：频率柱状图、遗漏柱状图、和值走势。无第三方库。 */
(function (global) {
  'use strict';

  function setup(canvas) {
    var dpr = global.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    var w = rect.width || canvas.parentNode.clientWidth || 320;
    var h = rect.height || 180;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function fmt(n) {
    if (n === null || n === undefined || isNaN(n)) return '-';
    return String(Math.round(n));
  }

  function bars(canvas, items, opts) {
    opts = opts || {};
    var c = setup(canvas), ctx = c.ctx, W = c.w, H = c.h;
    var padL = 30, padR = 8, padT = 14, padB = 24;
    var iw = W - padL - padR, ih = H - padT - padB;
    if (!items.length) return;
    var maxV = 0;
    for (var i = 0; i < items.length; i++) if (items[i].v > maxV) maxV = items[i].v;
    if (maxV <= 0) maxV = 1;

    ctx.strokeStyle = '#e6e8ee';
    ctx.fillStyle = '#8b90a0';
    ctx.font = '10px system-ui, sans-serif';
    ctx.lineWidth = 1;
    for (var g = 0; g <= 4; g++) {
      var y = padT + ih - ih * g / 4;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(fmt(maxV * g / 4), padL - 4, y + 3);
    }

    var bw = iw / items.length;
    var slot = Math.max(2, Math.min(bw - 2, 26));
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      var bh = (it.v / maxV) * ih;
      var x = padL + i * bw + (bw - slot) / 2;
      var y2 = padT + ih - bh;
      ctx.fillStyle = it.color || (opts.color || '#4f6bed');
      ctx.fillRect(x, y2, slot, Math.max(bh, it.v > 0 ? 2 : 0));
      if (items.length <= 40) {
        ctx.fillStyle = '#8b90a0';
        ctx.textAlign = 'center';
        ctx.font = '9px system-ui, sans-serif';
        ctx.fillText(it.label, x + slot / 2, H - 8);
      }
    }
  }

  function line(canvas, values, opts) {
    opts = opts || {};
    var c = setup(canvas), ctx = c.ctx, W = c.w, H = c.h;
    var padL = 34, padR = 10, padT = 14, padB = 22;
    var iw = W - padL - padR, ih = H - padT - padB;
    if (!values.length) return;
    var mn = Infinity, mx = -Infinity;
    for (var i = 0; i < values.length; i++) {
      if (values[i] < mn) mn = values[i];
      if (values[i] > mx) mx = values[i];
    }
    if (opts.min !== undefined) mn = opts.min;
    if (opts.max !== undefined) mx = opts.max;
    if (mx === mn) { mx = mn + 1; }

    ctx.strokeStyle = '#e6e8ee'; ctx.lineWidth = 1;
    ctx.fillStyle = '#8b90a0'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'right';
    for (var g = 0; g <= 4; g++) {
      var y = padT + ih - ih * g / 4;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(fmt(mn + (mx - mn) * g / 4), padL - 4, y + 3);
    }

    function px(i) { return padL + (values.length === 1 ? iw / 2 : iw * i / (values.length - 1)); }
    function py(v) { return padT + ih - ((v - mn) / (mx - mn)) * ih; }

    if (opts.band) {
      ctx.fillStyle = 'rgba(79,107,237,0.10)';
      ctx.fillRect(padL, py(opts.band[1]), iw, py(opts.band[0]) - py(opts.band[1]));
    }

    ctx.strokeStyle = opts.color || '#4f6bed';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (i = 0; i < values.length; i++) {
      var x = px(values.length - 1 - i), y2 = py(values[i]);
      if (i === 0) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
    }
    ctx.stroke();

    ctx.fillStyle = '#8b90a0'; ctx.textAlign = 'left';
    ctx.fillText('← 早期', padL, H - 6);
    ctx.textAlign = 'right';
    ctx.fillText('最新 →', W - padR, H - 6);
  }

  global.CHART = { bars: bars, line: line, setup: setup };
})(window);
