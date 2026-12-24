/* 手机端键盘适配：输入框聚焦 / 软键盘弹起时，把当前输入框滚进可视安全区。
 * 覆盖两类容器：主文档流（#view 卡片）与右侧抽屉（.drawer-body）。
 * 纯 DOM 副作用；数值计算复用 HDCore.fitInputOnScreen（纯函数，便于单测）。
 */
(function (global) {
  'use strict';

  var HD = {};
  var current = null;
  var scheduled = false;

  function focusable(el) {
    if (!el || !el.tagName) { return false; }
    var tag = el.tagName.toLowerCase();
    if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') { return false; }
    var type = (el.getAttribute('type') || '').toLowerCase();
    if (['file', 'checkbox', 'radio', 'hidden', 'range', 'color'].indexOf(type) >= 0) { return false; }
    if (el.disabled || el.readOnly) { return false; }
    return true;
  }

  function viewportH() {
    if (global.visualViewport && global.visualViewport.height) { return global.visualViewport.height; }
    return global.innerHeight || 800;
  }

  function isNarrow() {
    return global.matchMedia && global.matchMedia('(max-width: 820px)').matches;
  }

  // 底部固定 tab 栏 + 安全区；桌面端没有底部固定栏，不留预留
  function reservedBottom() {
    if (!isNarrow()) { return 8; }
    var inset = 0;
    try {
      inset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('safe-area-inset-bottom')) || 0;
    } catch (e) { inset = 0; }
    return 62 + inset;
  }

  function scrollAncestor(el) {
    var node = el.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      var oy = getComputedStyle(node).overflowY;
      if (/auto|scroll/.test(oy) && node.scrollHeight > node.clientHeight + 2) { return node; }
      node = node.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function visible(el) {
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // 对外暴露：把指定输入框滚到可视安全区
  HD.scrollFieldIntoView = function (el) {
    if (!focusable(el) || !visible(el)) { return; }
    var rect = el.getBoundingClientRect();
    var fit = HDCore.fitInputOnScreen(
      { top: rect.top, bottom: rect.bottom, height: rect.height },
      viewportH(),
      { reservedBottom: reservedBottom(), topGap: 14, preferredTop: 90 }
    );
    if (!fit.needScroll) { return; }
    var box = scrollAncestor(el);
    box.scrollTop = box.scrollTop + fit.delta;
  };

  function schedule() {
    if (scheduled) { return; }
    scheduled = true;
    global.requestAnimationFrame(function () {
      scheduled = false;
      if (current) { HD.scrollFieldIntoView(current); }
    });
  }

  HD.init = function () {
    document.addEventListener('focusin', function (e) {
      if (!focusable(e.target)) { return; }
      current = e.target;
      schedule();
    });
    document.addEventListener('focusout', function (e) {
      if (current === e.target) { current = null; }
    });

    // 软键盘弹起 / 收起会改变可视视口高度，此时把聚焦框再对位一次
    if (global.visualViewport && global.visualViewport.addEventListener) {
      global.visualViewport.addEventListener('resize', schedule);
    }
    global.addEventListener('resize', schedule);
  };

  global.HDKeyboard = HD;
})(window);
