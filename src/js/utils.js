/* 通用工具：DOM、格式化、文件、图片压缩 */
(function (global) {
  'use strict';

  var U = {};

  U.uid = function () {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  };

  U.esc = function (s) {
    if (s == null) { return ''; }
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  // el('div', {class:'a', html:'<b>x</b>', onclick: fn}, [child...])
  U.el = function (tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) { return; }
        if (k === 'class') { node.className = v; }
        else if (k === 'html') { node.innerHTML = v; }
        else if (k === 'text') { node.textContent = v; }
        else if (k === 'style' && typeof v === 'object') { Object.assign(node.style, v); }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') { node.addEventListener(k.slice(2), v); }
        else if (k === 'dataset') { Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; }); }
        else { node.setAttribute(k, v === true ? '' : v); }
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) { return; }
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  };

  U.qs = function (sel, root) { return (root || document).querySelector(sel); };
  U.qsa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  U.debounce = function (fn, wait) {
    var timer = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, wait || 200);
    };
  };

  U.fmtNum = function (v, digits) {
    if (v == null || v === '' || isNaN(v)) { return '—'; }
    var n = Number(v);
    return digits ? n.toFixed(digits) : String(Math.round(n));
  };

  U.pct = function (a, b) {
    if (!b) { return 0; }
    return Math.max(0, Math.min(100, Math.round(a / b * 100)));
  };

  // 导出环境：手机 APP（WebView）里 a[download] 常被静默吞掉，需要换通道
  U.exportEnv = function () {
    var a = document.createElement('a');
    return {
      protocol: (typeof location !== 'undefined' && location.protocol) || '',
      ua: (typeof navigator !== 'undefined' && navigator.userAgent) || '',
      hasDownload: 'download' in a,
      hasShare: !!(typeof navigator !== 'undefined' && navigator.share),
      hasClipboard: !!(typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText)
    };
  };

  U.downloadText = function (filename, text, mime) {
    var CC = window.HDCloudCore;
    var env = U.exportEnv();
    var channel = (CC && CC.pickExportChannel) ? CC.pickExportChannel(env) : 'download';
    if (channel === 'download') {
      var blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      return 'download';
    }
    if (channel === 'share') {
      try {
        var sblob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
        var file = new File([sblob], filename, { type: sblob.type });
        navigator.share({ files: [file], title: filename }).catch(function () { U.showTextToCopy(filename, text); });
        return 'share';
      } catch (e) { /* 分享不可用就落到手动复制 */ }
    }
    if (channel === 'clipboard' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        if (window.UI && UI.toast) { UI.toast('已复制「' + filename + '」的内容，粘贴到微信/备忘录即可'); }
      }).catch(function () { U.showTextToCopy(filename, text); });
      return 'clipboard';
    }
    U.showTextToCopy(filename, text);
    return 'manual';
  };

  // 兜底：弹出可长按/全选的文本框（手机 WebView 里最稳的一条路）
  U.showTextToCopy = function (filename, text) {
    var old = document.querySelector('.export-manual');
    if (old) { old.remove(); }
    var overlay = U.el('div', { class: 'overlay export-manual' });
    var box = U.el('div', { class: 'dialog export-manual-box' });
    box.appendChild(U.el('div', { class: 'export-manual-title', text: '复制「' + filename + '」' }));
    box.appendChild(U.el('div', { class: 'export-manual-tip', text: '长按下面文字 → 全选 → 复制，然后粘贴到微信或备忘录保存。' }));
    var ta = U.el('textarea', { class: 'export-manual-text', rows: '10' });
    ta.value = text;
    box.appendChild(ta);
    var foot = U.el('div', { class: 'export-manual-foot' });
    var btnCopy = U.el('button', { class: 'btn btn-primary', text: '全选' });
    btnCopy.addEventListener('click', function () { ta.focus(); ta.select(); });
    var btnClose = U.el('button', { class: 'btn', text: '关闭' });
    btnClose.addEventListener('click', function () { overlay.remove(); });
    foot.appendChild(btnCopy);
    foot.appendChild(btnClose);
    box.appendChild(foot);
    overlay.appendChild(box);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) { overlay.remove(); } });
    document.body.appendChild(overlay);
    setTimeout(function () { ta.focus(); ta.select(); }, 60);
    return overlay;
  };

  U.readFileText = function (file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = function () { reject(new Error('文件读取失败')); };
      fr.readAsText(file, 'utf-8');
    });
  };

  // 图片压缩：最长边 maxSide，JPEG 质量 quality，返回 dataURL
  U.compressImage = function (file, maxSide, quality) {
    maxSide = maxSide || 1600;
    quality = quality || 0.8;
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) { reject(new Error('请选择图片文件')); return; }
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.width, h = img.height;
          var scale = Math.min(1, maxSide / Math.max(w, h));
          var cw = Math.round(w * scale), ch = Math.round(h * scale);
          var cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          var out = cv.toDataURL('image/jpeg', quality);
          // 仍超过 1MB 则降质量重来一次
          if (out.length > 1400000) {
            out = cv.toDataURL('image/jpeg', 0.6);
          }
          resolve(out);
        };
        img.onerror = function () { reject(new Error('图片解析失败')); };
        img.src = String(fr.result);
      };
      fr.onerror = function () { reject(new Error('图片读取失败')); };
      fr.readAsDataURL(file);
    });
  };

  U.dataUrlSize = function (dataUrl) {
    if (!dataUrl) { return 0; }
    var i = dataUrl.indexOf(',');
    return i < 0 ? 0 : Math.round((dataUrl.length - i) * 0.75);
  };

  U.humanSize = function (bytes) {
    if (bytes < 1024) { return bytes + 'B'; }
    if (bytes < 1048576) { return (bytes / 1024).toFixed(0) + 'KB'; }
    return (bytes / 1048576).toFixed(1) + 'MB';
  };

  U.online = function () { return navigator.onLine !== false; };

  global.U = U;
})(window);
