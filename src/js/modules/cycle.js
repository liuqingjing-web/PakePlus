/* 每月一访 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var FLOWS = ['少', '中', '多'];
  var SYMPTOMS = ['痛经', '腰酸', '情绪波动', '乳房胀痛', '头痛', '无'];
  var calState = null;

  function currentMonth() {
    if (calState) { return calState; }
    var t = HDCore.todayStr().split('-');
    calState = { y: Number(t[0]), m: Number(t[1]) };
    return calState;
  }

  function openEditor(item, onSaved) {
    var d = item || {};
    var startInput = UI.input({ type: 'date', value: d.startDate || HDCore.todayStr() });
    var endInput = UI.input({ type: 'date', value: d.endDate || '' });
    var flowSel = UI.select(FLOWS.map(function (f) { return { value: f, label: f }; }), d.flow || '中');
    var symptoms = (d.symptoms || []).slice();
    var symRow = U.el('div', { class: 'pill-row' });
    SYMPTOMS.forEach(function (s) {
      var b = UI.pill(s, symptoms.indexOf(s) >= 0, function () {
        var i = symptoms.indexOf(s);
        if (i >= 0) { symptoms.splice(i, 1); b.classList.remove('active'); }
        else { symptoms.push(s); b.classList.add('active'); }
      });
      symRow.appendChild(b);
    });
    var noteInput = UI.input({ value: d.note || '', placeholder: '可选' });

    var body = U.el('div', {}, [
      U.el('div', { class: 'field-row' }, [
        UI.field('开始日期', startInput),
        UI.field('结束日期', endInput, '还没结束就留空')
      ]),
      UI.field('经量', flowSel),
      U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '伴随症状（可多选）' }), symRow]),
      UI.field('备注', noteInput)
    ]);

    UI.drawer({
      title: item ? '修改经期记录' : '补记一次经期',
      body: body,
      onOk: function () {
        if (!startInput.value) { throw new Error('请选择开始日期'); }
        if (endInput.value && endInput.value < startInput.value) { throw new Error('结束日期不能早于开始日期'); }
        return STORE.cycles.save({
          id: item ? item.id : undefined,
          startDate: startInput.value,
          endDate: endInput.value || '',
          flow: flowSel.value,
          symptoms: symptoms,
          note: noteInput.value.trim(),
          createdAt: item ? item.createdAt : new Date().toISOString()
        }).then(function () {
          UI.toast(item ? '已更新' : '已记录');
          if (onSaved) { onSaved(); }
        });
      }
    });
  }

  M.cycle = {
    title: '每月一访',
    icon: '🌙',
    render: function (el) {
      var today = HDCore.todayStr();
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var statusCard = UI.card('当前状态');
      var calCard = UI.card('日历');
      var listCard = UI.card('记录');
      var listBody = U.el('div', {});
      var calBox = U.el('div', {});
      var statusBody = statusCard.body;

      function refresh() {
        return Promise.all([STORE.cycles.all(), STORE.getSettings()]).then(function (arr) {
          var cycles = arr[0], s = arr[1];
          var pred = HDCore.predictCycle(cycles, s, today);
          var card = HDCore.cycleCard(pred, today);

          statusBody.innerHTML = '';
          statusBody.appendChild(U.el('div', { class: 'cycle-top' }, [
            U.el('div', { class: 'cycle-now' }, [
              U.el('div', { class: 'muted', text: card.title || '暂无数据' }),
              U.el('div', { class: 'cycle-big' },
                [pred.nextStart ? pred.nextStart.slice(5).replace('-', ' 月 ') + ' 日' : '—']),
              U.el('div', { class: 'muted', style: { marginTop: '4px' }, text: pred.nextStart ? ('预估下次开始 · 距今天 ' + (pred.daysToNext >= 0 ? pred.daysToNext : 0) + ' 天') : '记录一次后就可能有预估' })
            ]),
            U.el('div', { class: 'cycle-actions' }, [
              U.el('button', {
                class: 'btn btn-primary', text: pred.ongoing ? '今天结束了' : '今天来了',
                onclick: function () { pred.ongoing ? endToday(refresh) : startToday(refresh); }
              }),
              U.el('button', { class: 'btn btn-ghost', text: '补记历史', onclick: function () { openEditor(null, refresh); } })
            ])
          ]));

          var grid = U.el('div', { class: 'stat-grid', style: { marginTop: '16px' } });
          grid.appendChild(UI.stat('当前阶段', pred.phaseLabel, pred.ongoing ? '第 ' + pred.dayInPeriod + ' 天' : (pred.auto ? '按最近记录预估' : '按默认周期预估')));
          grid.appendChild(UI.stat('平均周期', pred.avgCycle + '<span class="unit">天</span>', pred.auto ? '来自最近 3 次' : '设置里的默认值'));
          grid.appendChild(UI.stat('上次开始', pred.lastStart ? pred.lastStart.slice(5) : '—', pred.lastPeriodLength ? '持续 ' + pred.lastPeriodLength + ' 天' : ''));
          grid.appendChild(UI.stat('排卵窗口', pred.ovulation ? pred.ovulation.start.slice(5) + '–' + pred.ovulation.end.slice(5) : '—', '仅供参考'));
          statusBody.appendChild(grid);
          statusBody.appendChild(U.el('p', { class: 'small', style: { marginTop: '10px' }, text: '以上日期均为「预估」，实际以身体为准。周期受作息、压力影响，偶尔提前或推迟几天都正常。' }));

          renderCalendar(calBox, cycles, pred, refresh);

          listBody.innerHTML = '';
          var sorted = cycles.slice().sort(function (a, b) { return a.startDate < b.startDate ? 1 : -1; });
          if (!sorted.length) {
            listBody.appendChild(UI.empty({
              icon: '🌙', title: '还没有经期记录', desc: '记两次以上，预估会越来越准',
              actionText: '记录一次', onAction: function () { startToday(refresh); }
            }));
          } else {
            var table = U.el('table', { class: 'table' }, [
              U.el('thead', {}, [U.el('tr', {}, [
                U.el('th', { text: '开始' }), U.el('th', { text: '结束' }), U.el('th', { text: '天数' }),
                U.el('th', { text: '经量' }), U.el('th', { text: '症状' }), U.el('th', {})
              ])]),
              U.el('tbody', {}, sorted.map(function (c) {
                var days = c.endDate ? (HDCore.diffDays(c.startDate, c.endDate) + 1) : null;
                return U.el('tr', {}, [
                  U.el('td', { text: c.startDate }),
                  U.el('td', { text: c.endDate || '进行中' }),
                  U.el('td', { text: days ? days + ' 天' : HDCore.diffDays(c.startDate, today) + 1 + ' 天' }),
                  U.el('td', { text: c.flow || '—' }),
                  U.el('td', { class: 'muted', text: (c.symptoms || []).join('、') || '—' }),
                  U.el('td', { style: { textAlign: 'right' } }, [
                    U.el('button', { class: 'btn-link', text: '编辑', onclick: function () { openEditor(c, refresh); } }),
                    U.el('button', {
                      class: 'btn-link', style: { marginLeft: '8px', color: '#a94442' }, text: '删除',
                      onclick: function () {
                        UI.confirm({ title: '删除这次记录？', danger: true, okText: '删除' }).then(function (ok) {
                          if (ok) { STORE.cycles.remove(c.id).then(function () { UI.toast('已删除'); refresh(); }); }
                        });
                      }
                    })
                  ])
                ]);
              }))
            ]);
            listBody.appendChild(table);
          }
        });
      }

      function renderCalendar(container, cycles, pred, done) {
        var mon = currentMonth();
        var first = new Date(mon.y, mon.m - 1, 1);
        var startDow = first.getDay();
        var daysInMonth = new Date(mon.y, mon.m, 0).getDate();
        var todayS = HDCore.todayStr();

        var periodDays = {}, ovuDays = {};
        cycles.forEach(function (c) {
          if (!c.startDate) { return; }
          var end = c.endDate || c.startDate;
          var len = HDCore.diffDays(c.startDate, end);
          for (var i = 0; i <= Math.max(0, len); i++) {
            periodDays[HDCore.addDays(c.startDate, i)] = true;
          }
        });
        if (pred && pred.ovulation) {
          for (var ov = 0; ov < 5; ov++) { ovuDays[HDCore.addDays(pred.ovulation.start, ov)] = true; }
        }

        gridRender();

        function gridRender() {
          container.innerHTML = '';
          var grid = U.el('div', { class: 'cal-grid' });
          ['日', '一', '二', '三', '四', '五', '六'].forEach(function (d) {
            grid.appendChild(U.el('div', { class: 'cal-dow', text: d }));
          });
          for (var i = 0; i < startDow; i++) { grid.appendChild(U.el('div', {})); }
          for (var d = 1; d <= daysInMonth; d++) {
            var ds = mon.y + '-' + HDCore.pad2(mon.m) + '-' + HDCore.pad2(d);
            var cls = 'cal-cell';
            if (ds === todayS) { cls += ' today'; }
            if (periodDays[ds]) { cls += ' period-day'; }
            else if (ovuDays[ds]) { cls += ' ovu-day'; }
            if (pred && pred.nextStart === ds) { cls += ' predict-day'; }
            grid.appendChild(U.el('button', { class: cls, text: String(d), title: ds }));
          }
          container.appendChild(U.el('div', { class: 'cal' }, [
            U.el('div', { class: 'cal-head' }, [
              U.el('button', {
                class: 'icon-btn', html: '‹', onclick: function () {
                  var m = mon.m - 1, y = mon.y;
                  if (m < 1) { m = 12; y--; }
                  calState = { y: y, m: m }; gridRender();
                }
              }),
              U.el('strong', { text: mon.y + ' 年 ' + mon.m + ' 月' }),
              U.el('button', {
                class: 'icon-btn', html: '›', onclick: function () {
                  var m = mon.m + 1, y = mon.y;
                  if (m > 12) { m = 1; y++; }
                  calState = { y: y, m: m }; gridRender();
                }
              })
            ]),
            grid,
            U.el('div', { class: 'small', style: { marginTop: '10px', display: 'flex', gap: '14px', flexWrap: 'wrap' } }, [
              U.el('span', { html: '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#f7dfe6;margin-right:4px"></span>经期' }),
              U.el('span', { html: '<span style="display:inline-block;width:8px;height:8px;border-radius:2px;box-shadow:inset 0 0 0 1px #e0b6c6;margin-right:4px"></span>预估开始' }),
              U.el('span', { html: '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#f4f0f8;margin-right:4px"></span>排卵窗口' })
            ])
          ]));
        }
      }

      function startToday(done) {
        return STORE.cycles.all().then(function (list) {
          var ongoing = (list || []).filter(function (c) { return !c.endDate; })[0];
          if (ongoing) {
            UI.toast('上一次还没结束，先记录结束日期', 'warn');
            return;
          }
          return STORE.cycles.save({
            startDate: today, endDate: '', flow: '中', symptoms: [], note: ''
          }).then(function () {
            UI.toast('已记录今天开始');
            done();
          });
        });
      }

      function endToday(done) {
        return STORE.cycles.all().then(function (list) {
          var ongoing = (list || []).filter(function (c) { return !c.endDate; })
            .sort(function (a, b) { return a.startDate < b.startDate ? 1 : -1; })[0];
          if (!ongoing) { UI.toast('没有进行中的记录', 'warn'); return; }
          return STORE.cycles.save(Object.assign({}, ongoing, { endDate: today })).then(function () {
            UI.toast('已记录结束，本次 ' + (HDCore.diffDays(ongoing.startDate, today) + 1) + ' 天');
            done();
          });
        });
      }

      statusCard.head.appendChild(U.el('div', { class: 'card-extra' }, [
        U.el('button', { class: 'btn btn-ghost btn-sm', text: '修改周期参数', onclick: function () { Router.go('settings'); } })
      ]));
      listCard.body.appendChild(listBody);
      calCard.body.appendChild(calBox);

      wrap.appendChild(statusCard.el);
      wrap.appendChild(calCard.el);
      wrap.appendChild(listCard.el);
      return refresh();
    }
  };
})(window);
