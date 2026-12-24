/* 云端数据：把 Supabase 的中文视图 hd_view / hd_stats_view 在本机页面里只读展示 + 导出 CSV
 * 定位：验收 / 对账用。本机 IndexedDB 仍是主库，这里只读云端，不改任何数据。
 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};
  var CC = global.HDCloudCore;

  var LIMIT = 300;

  function nowText(iso) {
    if (!iso) { return '还没同步过'; }
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return '还没同步过'; }
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // 取 SQL 全文：只用内联常量（js/data/sql-embed.js）。
  // 打包成手机 APP 后包根就是 app/ 这一层，任何回到上层目录的相对请求都会 404，所以不留文件兜底。
  function readSql(name) {
    if (global.HD_SQL && global.HD_SQL[name]) { return Promise.resolve(global.HD_SQL[name]); }
    return Promise.reject(new Error('内联 SQL 没加载到（js/data/sql-embed.js 缺失），先跑 node tests/gen-sql-embed.js 再打包'));
  }

  // 复制 views.sql：和设置页复制建表 SQL 一个思路，失败就提示手动复制
  function copyViewsSql(onDone) {
    readSql('views').then(function (sql) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(sql).then(function () {
          UI.toast('视图 SQL 已复制，去 Supabase SQL Editor 粘贴执行');
          if (onDone) { onDone(true); }
        });
      }
      throw new Error('浏览器不允许自动复制，请打开 app/supabase/views.sql 手动复制');
    }).catch(function (e) {
      UI.toast(e.message, 'warn');
      if (onDone) { onDone(false); }
    });
  }

  M.cloudview = {
    title: '云端数据',
    icon: '🗂️',
    render: function (el) {
      var wrap = U.el('div', { class: 'cloudview' });
      el.appendChild(wrap);

      var state = { rows: [], stats: [], module: '全部', keyword: '', loadedAt: null, loading: false };

      var intro = UI.card('这里看的是云端那份');
      intro.body.appendChild(U.el('p', {
        class: 'muted',
        html: '数据以本机为准，云端是备份。这一页<b>只读</b>：从 Supabase 的中文视图 <code>hd_view</code> 取数，按模块筛选、按关键字搜、一键导出 CSV（Excel 能直接打开）。'
      }));
      var statRow = U.el('div', { class: 'cloudview-stats' });
      intro.body.appendChild(statRow);
      wrap.appendChild(intro.el);

      var tableCard = UI.card('记录明细');
      var toolbar = U.el('div', { class: 'cloudview-toolbar' });
      var moduleSel = UI.select([{ value: '全部', label: '全部模块' }], '全部', { class: 'input cloudview-select' });
      var kwInput = UI.input({ placeholder: '搜摘要 / 日期 / 数字…', class: 'input cloudview-search' });
      var refreshBtn = U.el('button', { class: 'btn btn-ghost', text: '刷新' });
      var csvBtn = U.el('button', { class: 'btn btn-primary', text: '导出 CSV' });
      var sqlBtn = U.el('button', { class: 'btn-link', text: '复制视图 SQL' });
      toolbar.appendChild(moduleSel);
      toolbar.appendChild(kwInput);
      toolbar.appendChild(refreshBtn);
      toolbar.appendChild(csvBtn);
      toolbar.appendChild(sqlBtn);
      tableCard.body.appendChild(toolbar);

      var tableBox = U.el('div', { class: 'cloudview-tablebox' });
      var footNote = U.el('div', { class: 'cloudview-foot muted' });
      tableCard.body.appendChild(tableBox);
      tableCard.body.appendChild(footNote);
      wrap.appendChild(tableCard.el);

      /* ---------- 渲染 ---------- */

      function renderStats() {
        statRow.innerHTML = '';
        var totalRow = state.stats.filter(function (r) { return r && r['模块'] === '合计'; })[0];
        var cloudTotal = totalRow ? Number(totalRow['条数']) || 0 : null;
        var pending = state.rows.length;
        statRow.appendChild(UI.stat('云端总条数', cloudTotal == null ? '—' : String(cloudTotal), '来自 hd_stats_view'));
        statRow.appendChild(UI.stat('本次读取', String(pending), '最多 ' + LIMIT + ' 条明细'));
        statRow.appendChild(UI.stat('筛选后', String(CC.filterRows(state.rows, state).length), state.module === '全部' ? '全部模块' : state.module));
        statRow.appendChild(UI.stat('读取时间', nowText(state.loadedAt), '点「刷新」重新取'));
      }

      function renderTable() {
        tableBox.innerHTML = '';
        var rows = CC.filterRows(state.rows, state);
        if (!state.rows.length) {
          tableBox.appendChild(UI.empty({
            icon: '☁️',
            title: '云端还没有记录',
            desc: '先在各个模块里记两条，同步后这里就有了',
            actionText: '去看看首页',
            onAction: function () { Router.go('home'); }
          }));
          footNote.textContent = '';
          return;
        }
        if (!rows.length) {
          tableBox.appendChild(UI.empty({ icon: '🔍', title: '没搜到', desc: '换个关键字，或把模块切回「全部」' }));
          footNote.textContent = '';
          return;
        }

        var table = U.el('table', { class: 'cloudview-table' });
        var thead = U.el('thead');
        var htr = U.el('tr');
        CC.VIEW_COLUMNS.forEach(function (c) { htr.appendChild(U.el('th', { text: c })); });
        thead.appendChild(htr);
        table.appendChild(thead);

        var tbody = U.el('tbody');
        rows.forEach(function (r) {
          var tr = U.el('tr', { class: r['已删除'] ? 'is-deleted' : '' });
          CC.VIEW_COLUMNS.forEach(function (c) {
            var v = r[c];
            var td = U.el('td', { class: 'cv-' + c });
            if (c === '模块') {
              td.appendChild(U.el('span', { class: 'cv-module', text: CC.cellText(v) }));
            } else if (c === '已删除') {
              td.appendChild(v ? UI.badge('已删除', '#ff8fa3') : U.el('span', { class: 'muted', text: '—' }));
            } else if (c === '照片数') {
              var n = Number(v) || 0;
              td.appendChild(U.el('span', { class: n ? 'cv-photo' : 'muted', text: n ? '📷 ' + n : '—' }));
            } else if (c === '摘要') {
              td.appendChild(U.el('span', { class: 'cv-summary', title: CC.cellText(v), text: CC.cellText(v) }));
            } else {
              td.textContent = CC.cellText(v);
            }
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        tableBox.appendChild(table);

        var shown = rows.length;
        footNote.textContent = '当前显示 ' + shown + ' 条 / 云端读到 ' + state.rows.length + ' 条'
          + (state.rows.length >= LIMIT ? '（最多读 ' + LIMIT + ' 条，更早的请看 Supabase）' : '')
          + '；照片只在本机，云端只存张数。';
      }

      function renderAll() {
        // 模块下拉跟着数据走，但保留当前选择
        var list = CC.moduleList(state.rows);
        var opts = [{ value: '全部', label: '全部模块' }].concat(list.map(function (m) { return { value: m, label: m }; }));
        moduleSel.innerHTML = '';
        opts.forEach(function (o) {
          var opt = U.el('option', { value: o.value, text: o.label });
          if (o.value === state.module) { opt.selected = true; }
          moduleSel.appendChild(opt);
        });
        if (state.module !== '全部' && list.indexOf(state.module) < 0) {
          state.module = '全部';
          moduleSel.value = '全部';
        }
        renderStats();
        renderTable();
      }

      function showError(e) {
        tableBox.innerHTML = '';
        var card = U.el('div', { class: 'cloudview-error' }, [
          U.el('div', { class: 'cv-err-title', text: '没能读到云端数据' }),
          U.el('div', { class: 'cv-err-msg', text: e.message || String(e) })
        ]);
        var actions = U.el('div', { class: 'cloudview-actions' });
        if (e.code === 'VIEW_MISSING') {
          actions.appendChild(U.el('button', { class: 'btn btn-primary', text: '复制视图 SQL', onclick: function () { copyViewsSql(); } }));
        }
        actions.appendChild(U.el('button', { class: 'btn btn-ghost', text: '重新读取', onclick: function () { load(); } }));
        actions.appendChild(U.el('button', { class: 'btn-link', text: '去设置检查连接', onclick: function () { Router.go('settings'); } }));
        card.appendChild(actions);
        tableBox.appendChild(card);
      }

      function setBusy(busy) {
        state.loading = busy;
        refreshBtn.disabled = busy;
        csvBtn.disabled = busy;
        if (busy) {
          tableBox.innerHTML = '';
          tableBox.appendChild(UI.skeleton(4));
        }
      }

      function load() {
        if (state.loading) { return Promise.resolve(); }
        return HDCloud.getConfig().then(function (cfg) {
          if (!HDCloud.isConfigured(cfg)) {
            tableBox.innerHTML = '';
            tableBox.appendChild(UI.empty({
              icon: '🔌',
              title: '还没连上 Supabase',
              desc: '先在设置里填项目地址和 Key，连上以后这里就能看云端表格了',
              actionText: '去设置',
              onAction: function () { Router.go('settings'); }
            }));
            state.rows = [];
            state.stats = [];
            renderAll();
            return;
          }
          setBusy(true);
          return Promise.all([HDCloud.viewRows(LIMIT), HDCloud.viewStats().catch(function () { return []; })])
            .then(function (res) {
              state.rows = res[0] || [];
              state.stats = res[1] || [];
              state.loadedAt = new Date().toISOString();
              setBusy(false);
              renderAll();
            })
            .catch(function (e) {
              setBusy(false);
              showError(e);
              renderStats();
            });
        });
      }

      /* ---------- 交互 ---------- */
      moduleSel.addEventListener('change', function () {
        state.module = moduleSel.value;
        renderAll();
      });
      kwInput.addEventListener('input', U.debounce(function () {
        state.keyword = kwInput.value;
        renderAll();
      }, 160));
      refreshBtn.addEventListener('click', function () { load(); });
      sqlBtn.addEventListener('click', function () { copyViewsSql(); });
      csvBtn.addEventListener('click', function () {
        var rows = CC.filterRows(state.rows, state);
        if (!rows.length) { UI.toast('当前没有可导出的行', 'warn'); return; }
        var csv = CC.toCSV(rows);
        U.downloadText(CC.csvFileName(new Date(), state.module), csv, 'text/csv;charset=utf-8');
        UI.toast('已导出 ' + rows.length + ' 条到 CSV');
      });

      load();
    }
  };
})(window);
