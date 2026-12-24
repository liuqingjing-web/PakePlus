/* 体重管理 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var range = 30;

  function openEditor(item, settings, onSaved) {
    var d = item || {};
    var dateInput = UI.input({ type: 'date', value: d.date || HDCore.todayStr() });
    var kgInput = UI.input({ type: 'number', step: 0.1, min: 20, max: 200, value: d.kg || '', placeholder: '如 53.6' });
    var heightInput = UI.input({ type: 'number', min: 120, max: 220, value: settings.height || '', placeholder: '如 165' });
    var noteInput = UI.input({ value: d.note || '', placeholder: '可选，如 早上空腹' });

    var body = U.el('div', {}, [
      UI.field('日期', dateInput),
      UI.field('体重（kg）', kgInput),
      UI.field('身高（cm）', heightInput, '填一次就记住，用来算 BMI 和推荐能量'),
      UI.field('备注', noteInput)
    ]);

    UI.drawer({
      title: item ? '修改这条记录' : '记录体重',
      body: body,
      onOk: function () {
        var kg = Number(kgInput.value);
        if (!kg || kg < 20 || kg > 200) { throw new Error('请填写 20–200 之间的体重'); }
        var h = Number(heightInput.value);
        if (heightInput.value !== '' && (!h || h < 120 || h > 220)) { throw new Error('身高请填 120–220 cm'); }
        var date = dateInput.value || HDCore.todayStr();
        var saveHeight = function () {
          if (!h) { return Promise.resolve(); }
          return STORE.saveSettings({ height: h });
        };
        return saveHeight().then(function () {
          return STORE.byDate('weights', date);
        }).catch(function () { return []; }).then(function (same) {
          var dup = (same || []).filter(function (w) { return !item || w.id !== item.id; })[0];
          var save = function () {
            return STORE.weights.save({
              id: item ? item.id : (dup ? dup.id : undefined),
              date: date, kg: Math.round(kg * 10) / 10, note: noteInput.value.trim(),
              createdAt: (item ? item.createdAt : (dup ? dup.createdAt : new Date().toISOString()))
            }).then(function () {
              UI.toast('已记录 ' + date + ' 的体重');
              if (onSaved) { onSaved(); }
            });
          };
          if (dup) {
            return UI.confirm({
              title: '这一天已经记过了',
              text: '这一天已记录 ' + dup.kg + ' kg，是否用 ' + kg + ' kg 覆盖？',
              okText: '覆盖'
            }).then(function (ok) {
              if (!ok) { throw new Error('已取消'); }
              return save();
            });
          }
          return save();
        });
      }
    });
  }

  M.weight = {
    title: '体重管理',
    icon: '⚖️',
    render: function (el, params) {
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var heroCard = UI.card('当前状态');
      var bodyCard = UI.card('身体数据');
      bodyCard.el.classList.add('body-card');
      var planCard = UI.card('按 BMI 推荐吃什么');
      var chartCard = UI.card('趋势');
      var listCard = UI.card('历史记录');
      var canvas = U.el('canvas', {});
      var rangeRow = U.el('div', { class: 'card-extra' });
      var listBody = U.el('div', {});
      var heroBody = heroCard.body;
      var planBody = planCard.body;

      var heightInput = UI.input({ type: 'number', min: 120, max: 220, placeholder: '身高 cm，如 165' });
      var targetInput = UI.input({ type: 'number', min: 30, max: 200, step: 0.1, placeholder: '目标体重 kg' });
      bodyCard.body.appendChild(U.el('div', { class: 'field-row' }, [
        UI.field('身高（cm）', heightInput),
        UI.field('目标体重（kg）', targetInput)
      ]));
      bodyCard.body.appendChild(U.el('div', { style: { display: 'flex', gap: '8px', marginTop: '4px' } }, [
        U.el('button', {
          class: 'btn btn-primary', text: '保存身体数据',
          onclick: function () {
            var h = Number(heightInput.value), t = Number(targetInput.value);
            if (heightInput.value !== '' && (!h || h < 120 || h > 220)) { UI.toast('身高请填 120–220 cm', 'warn'); return; }
            if (targetInput.value !== '' && (!t || t < 30 || t > 200)) { UI.toast('目标体重请填 30–200 kg', 'warn'); return; }
            STORE.saveSettings({ height: h || null, targetWeight: t || null }).then(function () {
              UI.toast('已保存');
              refresh();
            });
          }
        }),
        U.el('button', { class: 'btn btn-ghost', text: '去饮食记录', onclick: function () { Router.go('meals'); } })
      ]));
      bodyCard.body.appendChild(U.el('p', { class: 'small', style: { marginTop: '8px' }, text: '身高只存一份，所有 BMI 和推荐能量都用它算。' }));

      function renderPlan(box, stats, b, s, meals) {
        box.innerHTML = '';
        if (!stats) {
          box.appendChild(UI.empty({ icon: '🍚', title: '先记一次体重', desc: '有了体重和身高，才能按 BMI 推荐吃什么' }));
          return;
        }
        if (!b) {
          box.appendChild(UI.empty({
            icon: '📏', title: '还差一个身高',
            desc: '在上面填一下身高，马上给你算出 BMI、建议能量和菜谱',
            actionText: '填身高', onAction: function () { heightInput.focus(); }
          }));
          return;
        }

        var plan = HDCore.dietPlan(b.band, stats.latest.kg);
        var today = HDCore.todayStr();
        var todayKcal = HDCore.mealsTotal((meals || []).filter(function (m) { return m.date === today; }));

        box.appendChild(U.el('div', { class: 'stat-grid' }, [
          UI.stat('BMI 区间', b.band, 'BMI ' + b.value, b.color),
          UI.stat('建议每天', plan.target + '<span class="unit">kcal</span>', plan.min + '–' + plan.max + ' kcal'),
          UI.stat('今日已摄入', todayKcal + '<span class="unit">kcal</span>', '来自饮食管理'),
          UI.stat('还剩', (plan.target - todayKcal > 0 ? (plan.target - todayKcal) + ' kcal' : '超出 ' + (todayKcal - plan.target) + ' kcal'),
            todayKcal ? '按今天记录算' : '今天还没记饮食')
        ]));
        box.appendChild(U.el('div', { style: { marginTop: '10px' } }, [
          UI.progress(todayKcal, plan.target, '今日摄入 / 建议')
        ]));
        box.appendChild(U.el('p', { class: 'small', style: { marginTop: '6px' }, text: plan.note }));

        var groups = HDCore.pickRecipes(global.RECIPES || [], b.band, 2);
        var list = U.el('div', { class: 'recipe-list' });
        groups.forEach(function (g) {
          var row = U.el('div', { class: 'recipe-row' }, [
            U.el('div', { class: 'recipe-meal', text: g.meal })
          ]);
          if (!g.options.length) {
            row.appendChild(U.el('div', { class: 'muted small', text: '这个区间暂时没有推荐' }));
          }
          g.options.forEach(function (r) {
            row.appendChild(U.el('div', { class: 'recipe-item' }, [
              U.el('div', { class: 'ri-main' }, [
                U.el('div', { class: 'ri-name', text: r.name }),
                U.el('div', { class: 'ri-desc', text: r.desc })
              ]),
              U.el('span', { class: 'ri-kcal', text: r.kcal + ' kcal' })
            ]));
          });
          list.appendChild(row);
        });
        box.appendChild(U.el('div', { class: 'field-label', style: { marginTop: '14px' }, text: '按你的 BMI 挑的一日搭配（可参考，不必照做）' }));
        box.appendChild(list);
      }

      function drawChart(weights) {
        var today = HDCore.todayStr();
        var from = HDCore.addDays(today, -range);
        var points = weights.filter(function (w) { return w.date >= from; })
          .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
          .map(function (w) { return { label: w.date.slice(5).replace('-', '/'), value: Number(w.kg) }; });
        return STORE.getSettings().then(function (s) {
          UI.lineChart(canvas, points, {
            unit: '', target: s.targetWeight || null,
            emptyText: '记录两次以上就能看到趋势'
          });
        });
      }

      [7, 30, 90].forEach(function (r) {
        rangeRow.appendChild(UI.pill(r + ' 天', range === r, function () {
          range = r;
          Router.render();
        }));
      });

      function refresh() {
        return Promise.all([STORE.weights.all(), STORE.getSettings(), STORE.meals.all()]).then(function (arr) {
          var weights = arr[0], s = arr[1], meals = arr[2];
          var stats = HDCore.weightStats(weights, HDCore.todayStr());
          var b = stats ? HDCore.bmi(stats.latest.kg, s.height) : null;

          if (document.activeElement !== heightInput) { heightInput.value = s.height || ''; }
          if (document.activeElement !== targetInput) { targetInput.value = s.targetWeight || ''; }

          renderPlan(planBody, stats, b, s, meals);

          heroBody.innerHTML = '';
          if (!stats) {
            heroBody.appendChild(UI.empty({
              icon: '⚖️', title: '还没有体重记录',
              desc: s.height ? '每天固定时间称一次，趋势更准' : '先到设置里填身高，才能算 BMI',
              actionText: '记录第一次',
              onAction: function () { openEditor(null, s, refresh); }
            }));
          } else {
            var progress = HDCore.weightProgress(stats.latest.kg, s.targetWeight);
            var grid = U.el('div', { class: 'stat-grid' });
            grid.appendChild(UI.stat('最新体重', stats.latest.kg + '<span class="unit">kg</span>', stats.latest.date));
            grid.appendChild(UI.stat('BMI', b ? b.value : '—', b ? b.band + '（18.5–23.9 正常）' : '未填身高', b ? b.color : null));
            grid.appendChild(UI.stat('近 7 天', stats.change7 == null ? '—' : (stats.change7 > 0 ? '+' : '') + stats.change7 + ' kg',
              stats.change7 == null ? '无对比数据' : (stats.change7 < 0 ? '在下降' : stats.change7 > 0 ? '在上升' : '持平')));
            grid.appendChild(UI.stat('距目标', progress ? (progress.reached ? '已达成' : Math.abs(progress.gap) + ' kg') : '—',
              s.targetWeight ? '目标 ' + s.targetWeight + ' kg' : '未设置目标'));
            heroBody.appendChild(grid);

            var actions = U.el('div', { style: { display: 'flex', gap: '10px', marginTop: '14px' } }, [
              U.el('button', { class: 'btn btn-primary', text: '记录今天的体重', onclick: function () { openEditor(null, s, refresh); } }),
              U.el('button', { class: 'btn btn-ghost', text: '设置身高/目标', onclick: function () { Router.go('settings'); } })
            ]);
            heroBody.appendChild(actions);

            if (!s.height) {
              heroBody.appendChild(U.el('div', { class: 'notice-bar', style: { marginTop: '14px', marginBottom: 0 } }, [
                U.el('span', { class: 'grow', text: '还没有填身高，BMI 无法计算' }),
                U.el('button', { class: 'btn btn-sm', text: '去填', onclick: function () { Router.go('settings'); } })
              ]));
            }
          }

          drawChart(weights);

          listBody.innerHTML = '';
          var sorted = weights.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
          if (!sorted.length) {
            listBody.appendChild(U.el('p', { class: 'muted', text: '暂无记录' }));
          } else {
            var table = U.el('table', { class: 'table' }, [
              U.el('thead', {}, [U.el('tr', {}, [
                U.el('th', { text: '日期' }), U.el('th', { class: 'num', text: '体重' }),
                U.el('th', { class: 'num', text: 'BMI' }), U.el('th', { text: '备注' }), U.el('th', {})
              ])]),
              U.el('tbody', {}, sorted.slice(0, 40).map(function (w) {
                var wb = HDCore.bmi(w.kg, s.height);
                return U.el('tr', {}, [
                  U.el('td', { text: w.date.slice(5) + ' ' + HDCore.weekdayCN(w.date) }),
                  U.el('td', { class: 'num', text: w.kg + ' kg' }),
                  U.el('td', { class: 'num', text: wb ? wb.value : '—', style: wb ? { color: wb.color } : {} }),
                  U.el('td', { class: 'muted', text: w.note || '' }),
                  U.el('td', { style: { textAlign: 'right' } }, [
                    U.el('button', { class: 'btn-link', text: '编辑', onclick: function () { openEditor(w, s, refresh); } }),
                    U.el('button', {
                      class: 'btn-link', style: { marginLeft: '8px', color: '#a94442' }, text: '删除',
                      onclick: function () {
                        UI.confirm({ title: '删除这条体重记录？', danger: true, okText: '删除' }).then(function (ok) {
                          if (ok) { STORE.weights.remove(w.id).then(function () { UI.toast('已删除'); refresh(); }); }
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

      chartCard.body.appendChild(canvas);
      chartCard.head.appendChild(rangeRow);
      listCard.body.appendChild(listBody);

      wrap.appendChild(heroCard.el);
      wrap.appendChild(bodyCard.el);
      wrap.appendChild(planCard.el);
      wrap.appendChild(chartCard.el);
      wrap.appendChild(listCard.el);
      return refresh().then(function () {
        // 从首页快捷入口进来时（#/weight?add=1）直接打开记录浮层
        if (params && params.add) {
          return STORE.getSettings().then(function (s) { openEditor(null, s, refresh); });
        }
      });
    }
  };

  M.weight.openEditor = openEditor;
})(window);
