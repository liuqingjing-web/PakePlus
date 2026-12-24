/* 通用界面组件与图表 */
(function (global) {
  'use strict';

  var UI = {};
  var U = global.U;

  /* ---------- Toast ---------- */
  function host(id) {
    var h = document.getElementById(id);
    if (!h) {
      h = document.createElement('div');
      h.id = id;
      document.body.appendChild(h);
    }
    return h;
  }

  UI.toast = function (msg, type) {
    var h = host('toast-host');
    var t = U.el('div', { class: 'toast toast-' + (type || 'info') }, [msg]);
    h.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2200);
    setTimeout(function () { t.remove(); }, 2600);
  };

  /* ---------- 确认框 ---------- */
  UI.confirm = function (opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var h = host('modal-host');
      var overlay = U.el('div', { class: 'overlay' });
      var box = U.el('div', { class: 'dialog' }, [
        U.el('h3', { class: 'dialog-title', text: opts.title || '确认操作' }),
        U.el('p', { class: 'dialog-text', html: opts.text || '' }),
        U.el('div', { class: 'dialog-actions' }, [
          U.el('button', {
            class: 'btn btn-ghost', text: opts.cancelText || '取消',
            onclick: function () { close(false); }
          }),
          U.el('button', {
            class: 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary'), text: opts.okText || '确定',
            onclick: function () { close(true); }
          })
        ])
      ]);
      overlay.appendChild(box);
      h.appendChild(overlay);
      function close(v) { overlay.classList.add('out'); setTimeout(function () { overlay.remove(); }, 160); resolve(v); }
      overlay.addEventListener('click', function (e) { if (e.target === overlay) { close(false); } });
      setTimeout(function () { var b = box.querySelector('.btn-primary,.btn-danger'); if (b) { b.focus(); } }, 30);
    });
  };

  UI.prompt = function (opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var h = host('modal-host');
      var input = U.el('input', { class: 'input', placeholder: opts.placeholder || '' });
      var overlay = U.el('div', { class: 'overlay' });
      var box = U.el('div', { class: 'dialog' }, [
        U.el('h3', { class: 'dialog-title', text: opts.title || '请输入' }),
        U.el('p', { class: 'dialog-text', html: opts.text || '' }),
        input,
        U.el('div', { class: 'dialog-actions' }, [
          U.el('button', { class: 'btn btn-ghost', text: '取消', onclick: function () { close(null); } }),
          U.el('button', { class: 'btn btn-primary', text: opts.okText || '确定', onclick: function () { close(input.value); } })
        ])
      ]);
      overlay.appendChild(box);
      h.appendChild(overlay);
      function close(v) { overlay.classList.add('out'); setTimeout(function () { overlay.remove(); }, 160); resolve(v); }
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { close(input.value); } });
      setTimeout(function () { input.focus(); }, 40);
    });
  };

  /* ---------- 抽屉表单 ---------- */
  /**
   * UI.drawer({title, subtitle, body: Element|string, okText, wide, onOk(formEl)})
   * onOk 返回 false 或抛错 => 不关闭
   */
  UI.drawer = function (opts) {
    opts = opts || {};
    var h = host('modal-host');
    var overlay = U.el('div', { class: 'overlay overlay-right' });
    var bodyWrap = U.el('div', { class: 'drawer-body' });
    if (typeof opts.body === 'string') { bodyWrap.innerHTML = opts.body; }
    else if (opts.body) { bodyWrap.appendChild(opts.body); }

    var errBox = U.el('div', { class: 'form-error hidden' });
    var okBtn = U.el('button', { class: 'btn btn-primary', text: opts.okText || '保存' });
    var panel = U.el('div', { class: 'drawer' + (opts.wide ? ' drawer-wide' : '') }, [
      U.el('div', { class: 'drawer-head' }, [
        U.el('div', {}, [
          U.el('h3', { class: 'drawer-title', text: opts.title || '' }),
          opts.subtitle ? U.el('p', { class: 'drawer-sub', text: opts.subtitle }) : null
        ]),
        U.el('button', { class: 'icon-btn', html: '&times;', title: '关闭', onclick: function () { close(); } })
      ]),
      bodyWrap,
      errBox,
      U.el('div', { class: 'drawer-foot' }, [
        U.el('button', { class: 'btn btn-ghost', text: '取消', onclick: function () { close(); } }),
        okBtn
      ])
    ]);
    overlay.appendChild(panel);
    h.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('in'); });

    var closed = false;
    function close() {
      if (closed) { return; }
      closed = true;
      overlay.classList.remove('in');
      setTimeout(function () { overlay.remove(); }, 220);
      if (opts.onClose) { opts.onClose(); }
    }

    okBtn.addEventListener('click', function () {
      errBox.classList.add('hidden');
      var r;
      try { r = opts.onOk ? opts.onOk(bodyWrap, panel) : true; }
      catch (e) { showErr(e && e.message ? e.message : String(e)); return; }
      if (r && typeof r.then === 'function') {
        okBtn.disabled = true;
        okBtn.textContent = '保存中…';
        r.then(function (ok) {
          okBtn.disabled = false;
          okBtn.textContent = opts.okText || '保存';
          if (ok !== false) { close(); }
        }).catch(function (e) {
          okBtn.disabled = false;
          okBtn.textContent = opts.okText || '保存';
          showErr(e && e.message ? e.message : String(e));
        });
      } else if (r !== false) {
        close();
      } else {
        showErr('请检查填写内容');
      }
    });

    function showErr(msg) { errBox.textContent = msg; errBox.classList.remove('hidden'); }
    overlay.addEventListener('click', function (e) { if (e.target === overlay) { close(); } });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); }
    });
    var first = panel.querySelector('input,textarea,select');
    if (first) { setTimeout(function () { first.focus(); }, 120); }
    return { el: panel, close: close, error: showErr };
  };

  /* ---------- 基础块 ---------- */
  UI.empty = function (opts) {
    opts = opts || {};
    return U.el('div', { class: 'empty' }, [
      U.el('div', { class: 'empty-icon', html: opts.icon || '○' }),
      U.el('div', { class: 'empty-title', text: opts.title || '还没有记录' }),
      opts.desc ? U.el('div', { class: 'empty-desc', text: opts.desc }) : null,
      opts.actionText ? U.el('button', { class: 'btn btn-primary', text: opts.actionText, onclick: opts.onAction }) : null
    ]);
  };

  UI.card = function (title, extraHtml) {
    var body = U.el('div', { class: 'card-body' });
    var head = null;
    if (title) {
      head = U.el('div', { class: 'card-head' }, [
        U.el('h3', { class: 'card-title', text: title }),
        extraHtml ? U.el('div', { class: 'card-extra', html: extraHtml }) : null
      ]);
    }
    var el = U.el('section', { class: 'card' }, [head, body]);
    return { el: el, body: body, head: head };
  };

  UI.field = function (label, input, hint) {
    return U.el('label', { class: 'field' }, [
      U.el('span', { class: 'field-label', text: label }),
      input,
      hint ? U.el('span', { class: 'field-hint', text: hint }) : null
    ]);
  };

  UI.input = function (attrs) {
    return U.el('input', Object.assign({ class: 'input' }, attrs || {}));
  };

  UI.textarea = function (attrs) {
    return U.el('textarea', Object.assign({ class: 'input textarea', rows: 3 }, attrs || {}));
  };

  UI.select = function (options, value, attrs) {
    var sel = U.el('select', Object.assign({ class: 'input' }, attrs || {}));
    options.forEach(function (o) {
      var opt = U.el('option', { value: o.value, text: o.label });
      if (String(o.value) === String(value)) { opt.selected = true; }
      sel.appendChild(opt);
    });
    return sel;
  };

  UI.badge = function (text, color) {
    return U.el('span', { class: 'badge', style: color ? { background: color + '1a', color: color } : {}, text: text });
  };

  UI.pill = function (text, active, onClick) {
    return U.el('button', { class: 'pill' + (active ? ' active' : ''), text: text, onclick: onClick });
  };

  UI.progress = function (value, total, label) {
    var p = U.pct(value, total);
    return U.el('div', { class: 'progress-wrap' }, [
      U.el('div', { class: 'progress' }, [U.el('div', { class: 'progress-bar', style: { width: p + '%' } })]),
      U.el('div', { class: 'progress-label', text: (label || '') + ' ' + p + '%' })
    ]);
  };

  UI.stat = function (label, value, sub, color) {
    return U.el('div', { class: 'stat' }, [
      U.el('div', { class: 'stat-label', text: label }),
      U.el('div', { class: 'stat-value', style: color ? { color: color } : {}, html: value }),
      sub ? U.el('div', { class: 'stat-sub', text: sub }) : null
    ]);
  };

  UI.sectionTitle = function (text, extra) {
    return U.el('div', { class: 'section-title' }, [
      U.el('h2', { text: text }),
      extra ? U.el('div', { class: 'section-extra' }, [extra]) : null
    ]);
  };

  UI.skeleton = function (lines) {
    var box = U.el('div', { class: 'skeleton' });
    for (var i = 0; i < (lines || 3); i++) { box.appendChild(U.el('div', { class: 'sk-line' })); }
    return box;
  };

  /* ---------- 图表 ---------- */
  function setupCanvas(canvas) {
    var dpr = global.devicePixelRatio || 1;
    var w = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
    var h = Number(canvas.dataset.h || 180);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.height = h + 'px';
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function drawEmptyText(ctx, w, h, text) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#c39aad';
    ctx.font = '13px -apple-system,"Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2);
  }

  function chartRegistry(canvas, drawFn, args) {
    canvas.__draw = function () { drawFn(canvas, args); };
    if (!canvas.__bound) {
      canvas.__bound = true;
      global.addEventListener('resize', U.debounce(function () {
        U.qsa('canvas[data-chart]').forEach(function (c) { if (c.__draw) { c.__draw(); } });
      }, 250));
    }
    canvas.__draw();
  }

  /**
   * 折线图
   * points: [{label:'12-01', value: 62.4}]
   * opts: {target, unit, height, color, min, max}
   */
  UI.lineChart = function (canvas, points, opts) {
    opts = opts || {};
    canvas.setAttribute('data-chart', '1');
    canvas.dataset.h = opts.height || 180;
    chartRegistry(canvas, drawLine, { points: points || [], opts: opts });
    return canvas;
  };

  function drawLine(canvas, args) {
    var points = args.points, opts = args.opts || {};
    var g = setupCanvas(canvas), ctx = g.ctx, w = g.w, h = g.h;
    if (!points.length) { drawEmptyText(ctx, w, h, opts.emptyText || '还没有数据'); return; }

    var padL = 40, padR = 14, padT = 16, padB = 26;
    var values = points.map(function (p) { return Number(p.value); });
    var min = opts.min != null ? Number(opts.min) : Math.min.apply(null, values);
    var max = opts.max != null ? Number(opts.max) : Math.max.apply(null, values);
    if (opts.target != null) { min = Math.min(min, Number(opts.target)); max = Math.max(max, Number(opts.target)); }
    var span = max - min;
    if (span < 1) { min = min - 0.8; max = max + 0.8; span = max - min; }
    min = min - span * 0.15; max = max + span * 0.15;

    function X(i) { return padL + (w - padL - padR) * (points.length === 1 ? 0.5 : i / (points.length - 1)); }
    function Y(v) { return padT + (h - padT - padB) * (1 - (v - min) / (max - min)); }

    ctx.clearRect(0, 0, w, h);

    // 网格与 Y 轴刻度
    ctx.strokeStyle = '#ffe9f1';
    ctx.fillStyle = '#b9a4ae';
    ctx.font = '11px -apple-system,"Microsoft YaHei",sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var i = 0; i <= 3; i++) {
      var v = min + (max - min) * i / 3;
      var y = Y(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(v.toFixed(1), padL - 6, y);
    }

    // 目标线
    if (opts.target != null) {
      var ty = Y(Number(opts.target));
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#ffbe6b';
      ctx.beginPath(); ctx.moveTo(padL, ty); ctx.lineTo(w - padR, ty); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#d99b3f';
      ctx.textAlign = 'left';
      ctx.fillText('目标 ' + opts.target, padL + 2, ty - 8);
    }

    // 面积
    var color = opts.color || '#ff8fb1';
    ctx.beginPath();
    points.forEach(function (p, i) {
      var x = X(i), y = Y(Number(p.value));
      if (i === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.lineTo(X(points.length - 1), h - padB);
    ctx.lineTo(X(0), h - padB);
    ctx.closePath();
    var grad = ctx.createLinearGradient(0, padT, 0, h - padB);
    grad.addColorStop(0, 'rgba(255,143,177,0.24)');
    grad.addColorStop(1, 'rgba(255,143,177,0)');
    ctx.fillStyle = grad;
    ctx.fill();

    // 点
    points.forEach(function (p, i) {
      var x = X(i), y = Y(Number(p.value));
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    // X 轴标签（最多 6 个）
    ctx.fillStyle = '#a9a29b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var step = Math.max(1, Math.ceil(points.length / 6));
    points.forEach(function (p, i) {
      if (i % step !== 0 && i !== points.length - 1) { return; }
      ctx.fillText(p.label, X(i), h - padB + 6);
    });

    // 最新值
    var last = points[points.length - 1];
    ctx.fillStyle = '#c94b78';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = '600 13px -apple-system,"Microsoft YaHei",sans-serif';
    ctx.fillText((opts.unit || '') + last.value, w - padR, 2);
  }

  /**
   * 柱状图
   * items: [{label, value}]
   */
  UI.barChart = function (canvas, items, opts) {
    opts = opts || {};
    canvas.setAttribute('data-chart', '1');
    canvas.dataset.h = opts.height || 160;
    chartRegistry(canvas, drawBar, { items: items || [], opts: opts });
    return canvas;
  };

  function barGrad(ctx, x, y, w, h) {
    var g = ctx.createLinearGradient(0, y, 0, y + Math.max(h, 1));
    g.addColorStop(0, '#ffb3cc');
    g.addColorStop(1, '#ff7fa4');
    return g;
  }

  function drawBar(canvas, args) {
    var items = args.items, opts = args.opts || {};
    var g = setupCanvas(canvas), ctx = g.ctx, w = g.w, h = g.h;
    if (!items.length) { drawEmptyText(ctx, w, h, opts.emptyText || '还没有数据'); return; }

    var padL = 8, padR = 8, padT = 14, padB = 24;
    var max = Math.max.apply(null, items.map(function (i) { return Number(i.value); }));
    max = max > 0 ? max * 1.15 : 1;
    var n = items.length;
    var slot = (w - padL - padR) / n;
    var barW = Math.max(4, Math.min(26, slot * 0.55));

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#ffe9f1';
    ctx.beginPath(); ctx.moveTo(padL, h - padB); ctx.lineTo(w - padR, h - padB); ctx.stroke();

    items.forEach(function (it, i) {
      var v = Number(it.value) || 0;
      var bh = (h - padT - padB) * (v / max);
      var x = padL + slot * i + (slot - barW) / 2;
      var y = h - padB - bh;
      var radius = Math.min(5, barW / 2);

      ctx.fillStyle = opts.color || barGrad(ctx, x, y, barW, bh);
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(x, y, barW, Math.max(bh, 1), [radius, radius, 0, 0]); }
      else { ctx.rect(x, y, barW, Math.max(bh, 1)); }
      ctx.fill();

      if (v > 0 && n <= 10) {
        ctx.fillStyle = '#b06684';
        ctx.font = '11px -apple-system,"Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(String(Math.round(v)), x + barW / 2, y - 3);
      }
      if (n <= 14) {
        ctx.fillStyle = '#b9a4ae';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(it.label, x + barW / 2, h - padB + 6);
      }
    });
  }

  UI.redrawAll = function () {
    U.qsa('canvas[data-chart]').forEach(function (c) { if (c.__draw) { c.__draw(); } });
  };

  /* 大图查看：点缩略图后铺满屏幕看细节，再点一下关掉 */
  UI.photoView = function (src, caption) {
    var old = document.querySelector('.photo-view');
    if (old) { old.remove(); }
    var box = U.el('div', { class: 'photo-view', role: 'dialog', 'aria-label': '图片查看' }, [
      U.el('img', { src: src, alt: caption || '照片' }),
      U.el('div', { class: 'pv-cap', text: caption || '点一下关掉' })
    ]);
    box.addEventListener('click', function () { box.remove(); });
    document.body.appendChild(box);
    return box;
  };

  global.UI = UI;
})(window);
