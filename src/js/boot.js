/* 启动：初始化数据、注册模块、顶栏状态 */
(function (global) {
  'use strict';

  function fmtTop() {
    var today = HDCore.todayStr();
    var p = today.split('-');
    return Number(p[1]) + '月' + Number(p[2]) + '日 ' + HDCore.weekdayCN(today);
  }

  function updateTopDate() {
    var el = document.getElementById('topDate');
    if (el) { el.textContent = fmtTop(); }
  }

  function updateNet() {
    var el = document.getElementById('netState');
    if (!el) { return; }
    var on = U.online();
    el.className = 'net ' + (on ? 'online' : 'offline');
    el.querySelector('span').textContent = on ? '在线' : '离线';
  }

  function updateBackup() {
    STORE.getSettings().then(function (s) {
      var el = document.getElementById('backupState');
      if (!el) { return; }
      var last = s.lastExportAt ? new Date(s.lastExportAt) : null;
      if (!last) {
        el.textContent = '未备份';
        el.className = 'backup-state warn';
        return;
      }
      var days = Math.floor((Date.now() - last.getTime()) / 86400000);
      if (days >= 7) {
        el.textContent = days + ' 天未备份';
        el.className = 'backup-state warn';
      } else if (days <= 0) {
        el.textContent = '今日已备份';
        el.className = 'backup-state ok';
      } else {
        el.textContent = days + ' 天前备份';
        el.className = 'backup-state ok';
      }
    }).catch(function () { });
  }

  function bindChrome() {
    updateTopDate();
    updateNet();
    updateBackup();

    if (global.HDKeyboard) { global.HDKeyboard.init(); }

    var bs = document.getElementById('backupState');
    if (bs) { bs.addEventListener('click', function () { Router.go('settings'); }); }

    global.addEventListener('online', function () { updateNet(); UI.toast('网络已连接'); });
    global.addEventListener('offline', function () { updateNet(); UI.toast('已进入离线模式，天气与 AI 暂不可用', 'warn'); });

    document.addEventListener('herday:changed', function () {
      updateBackup();
    });

    setInterval(updateTopDate, 60000);

    // 多标签页提醒
    try {
      if (global.BroadcastChannel) {
        var bc = new BroadcastChannel('herday');
        bc.onmessage = function (e) {
          if (!e.data || e.data.from === 'self') { return; }
          if (STORE.pageId && e.data.from === STORE.pageId) { return; }
          if (document.querySelector('.drawer')) { return; }
          UI.toast('另一个窗口修改了数据，已为你刷新', 'warn');
          Router.render();
        };
      }
    } catch (e) { }
  }

  function showFatal(err) {
    var view = document.getElementById('view');
    view.innerHTML = '';
    view.appendChild(U.el('div', { class: 'card' }, [
      U.el('div', { class: 'card-body' }, [
        U.el('h3', { class: 'card-title', text: '应用启动失败' }),
        U.el('p', { class: 'muted', text: (err && err.message) || String(err) }),
        U.el('p', { class: 'muted', text: '请通过「启动.bat」打开本应用；如果仍然失败，请检查浏览器是否禁用了本地存储。' }),
        U.el('button', { class: 'btn btn-primary', text: '重新加载', onclick: function () { location.reload(); } })
      ])
    ]));
  }

  function boot() {
    bindChrome();

    STORE.init().then(function () {
      var mods = global.HDModules || {};
      Object.keys(mods).forEach(function (k) { Router.register(k, mods[k]); });
      // 保证导航顺序稳定
      Router.order = ['home', 'moments', 'weather', 'fishing', 'meals', 'weight', 'cycle', 'workout', 'ask', 'cloudview'];
      Router.register('settings', mods.settings);
      Router.register('debug', mods.debug);
      Router.start();
      // 配好 Supabase 后自动增量同步；没配就安静跳过
      if (global.HDCloud) { global.HDCloud.autoStart(); }
    }).catch(showFatal);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
