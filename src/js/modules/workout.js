/* 运动健康 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var TYPES = [
    { key: '走路', icon: '🚶' }, { key: '跑步', icon: '🏃' },
    { key: '瑜伽', icon: '🧘' }, { key: '力量训练', icon: '🏋️' },
    { key: '游泳', icon: '🏊' }, { key: '骑行', icon: '🚴' },
    { key: '拉伸', icon: '🤸' }, { key: '跳绳', icon: '🪢' },
    { key: '羽毛球', icon: '🏸' }, { key: '跳操', icon: '💃' },
    { key: '其他', icon: '✨' }
  ];
  var INTENSITY = ['轻', '中', '高'];

  function typeIcon(t) {
    for (var i = 0; i < TYPES.length; i++) { if (TYPES[i].key === t) { return TYPES[i].icon; } }
    return '✨';
  }

  function currentKg() {
    return STORE.weights.all().then(function (list) {
      if (!list || !list.length) { return null; }
      var latest = list.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
      return Number(latest.kg) || null;
    }).catch(function () { return null; });
  }

  function previewText(type, minutes, intensity, kg) {
    var kcal = HDCore.workoutKcalByType(type, minutes, intensity, kg);
    if (!kcal) { return '填好时长，热量会自己算出来'; }
    var f = HDCore.kcalToFood(kcal);
    return '预计消耗 ' + kcal + ' kcal · 相当于 ' + f.rice + ' 碗米饭，或走路 ' + f.walkMin + ' 分钟' +
      '（' + typeIcon(type) + ' ' + type + ' ' + minutes + ' 分钟 · ' + intensity + '强度 · ' + (Number(kg) || 60) + 'kg）';
  }

  function openEditor(item, kg, onSaved) {
    var d = item || {};
    var dateInput = UI.input({ type: 'date', value: d.date || HDCore.todayStr() });
    var typeSel = UI.select(TYPES.map(function (t) { return { value: t.key, label: t.icon + ' ' + t.key }; }), d.type || '跑步');
    var minInput = UI.input({ type: 'number', min: 1, max: 600, value: d.minutes || 30, placeholder: '分钟' });
    var intSel = UI.select(INTENSITY.map(function (i) { return { value: i, label: i + '强度' }; }), d.intensity || '中');
    var noteInput = UI.input({ value: d.note || '', placeholder: '可选' });
    var preview = U.el('div', { class: 'kcal-preview' });

    function update() {
      var m = Number(minInput.value) || 0;
      preview.textContent = previewText(typeSel.value, m, intSel.value, kg);
      preview.dataset.kcal = String(HDCore.workoutKcalByType(typeSel.value, m, intSel.value, kg));
    }
    [typeSel, minInput, intSel].forEach(function (el2) { el2.addEventListener('input', update); el2.addEventListener('change', update); });
    update();

    var body = U.el('div', {}, [
      UI.field('日期', dateInput),
      U.el('div', { class: 'field-row' }, [
        UI.field('运动类型', typeSel),
        UI.field('时长（分钟）', minInput)
      ]),
      UI.field('强度', intSel),
      U.el('div', { class: 'field' }, [
        U.el('span', { class: 'field-label', text: '自动计算的消耗' }),
        preview,
        U.el('span', { class: 'field-hint', text: '不用手填热量：按 MET 系数 × 强度 × 体重 × 时长算出来' })
      ]),
      UI.field('备注', noteInput)
    ]);

    UI.drawer({
      title: item ? '编辑运动记录' : '补记一次运动',
      body: body,
      onOk: function () {
        var minutes = Number(minInput.value);
        if (!minutes || minutes <= 0) { throw new Error('请填写运动时长'); }
        return STORE.workouts.save({
          id: item ? item.id : undefined,
          date: dateInput.value || HDCore.todayStr(),
          type: typeSel.value,
          minutes: minutes,
          intensity: intSel.value,
          kcal: HDCore.workoutKcalByType(typeSel.value, minutes, intSel.value, kg),
          note: noteInput.value.trim(),
          createdAt: item ? item.createdAt : new Date().toISOString()
        }).then(function () {
          UI.toast('已记录，消耗自动算好了');
          if (onSaved) { onSaved(); }
        });
      }
    });
  }

  M.workout = {
    title: '运动健康',
    icon: '🏃',
    render: function (el) {
      var today = HDCore.todayStr();
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var quick = UI.card('快速记录');
      var statsCard = UI.card('统计');
      var chartCard = UI.card('近 30 天');
      var listCard = UI.card('运动记录');

      var canvas = U.el('canvas', {});
      var statsBox = U.el('div', { class: 'stat-grid' });
      var listBody = U.el('div', {});

      // 快速记录
      var chosenType = '跑步';
      var chosenInt = '中';
      var kg = null;
      var quickPreview = U.el('div', { class: 'kcal-preview' });
      var typeRow = U.el('div', { class: 'pill-row' });
      function syncPreview() {
        quickPreview.textContent = previewText(chosenType, Number(quickMin.value) || 0, chosenInt, kg);
        quickPreview.dataset.kcal = String(HDCore.workoutKcalByType(chosenType, Number(quickMin.value) || 0, chosenInt, kg));
      }
      TYPES.forEach(function (t) {
        var b = UI.pill(t.icon + ' ' + t.key, t.key === chosenType, function () {
          chosenType = t.key;
          U.qsa('.pill', typeRow).forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          syncPreview();
        });
        typeRow.appendChild(b);
      });
      var intRow = U.el('div', { class: 'pill-row', style: { marginTop: '8px' } });
      INTENSITY.forEach(function (i) {
        var b = UI.pill(i + '强度', i === chosenInt, function () {
          chosenInt = i;
          U.qsa('.pill', intRow).forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          syncPreview();
        });
        intRow.appendChild(b);
      });
      var quickMin = UI.input({ type: 'number', min: 1, max: 600, placeholder: '时长，分钟', style: { maxWidth: '140px' } });
      quickMin.addEventListener('input', syncPreview);
      var quickSave = U.el('button', { class: 'btn btn-primary', text: '记下来' });
      syncPreview();

      quick.body.appendChild(U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '做了什么' }), typeRow]));
      quick.body.appendChild(U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '强度' }), intRow]));
      quick.body.appendChild(U.el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } }, [
        quickMin, quickSave,
        U.el('button', { class: 'btn btn-ghost', text: '详细填写', onclick: function () { openEditor(null, kg, refresh); } })
      ]));
      quick.body.appendChild(quickPreview);

      quickSave.addEventListener('click', function () {
        var m = Number(quickMin.value);
        if (!m || m <= 0) { UI.toast('填一下运动时长', 'warn'); return; }
        STORE.workouts.save({
          date: today, type: chosenType, minutes: m, intensity: chosenInt,
          kcal: HDCore.workoutKcalByType(chosenType, m, chosenInt, kg), note: ''
        }).then(function () {
          UI.toast('已记下 ' + chosenType + ' ' + m + ' 分钟');
          quickMin.value = '';
          syncPreview();
          refresh();
        }).catch(function (e) { UI.toast(e.message, 'err'); });
      });

      function refresh() {
        return Promise.all([STORE.workouts.all(), STORE.getSettings(), currentKg()]).then(function (arr) {
          var all = arr[0], s = arr[1];
          kg = arr[2];
          syncPreview();
          var week = HDCore.weekWorkouts(all, today);
          var month = HDCore.monthWorkouts(all, today);
          var streak = HDCore.streakDays(all, today);
          var weekMin = HDCore.sumBy(week, 'minutes');
          var goal = s.weeklyGoal || 150;
          var monthKcal = month.reduce(function (t, w) {
            return t + (Number(w.kcal) || HDCore.workoutKcalByType(w.type, w.minutes, w.intensity, kg));
          }, 0);

          statsBox.innerHTML = '';
          statsBox.appendChild(UI.stat('本周次数', week.length + '<span class="unit">次</span>', ''));
          statsBox.appendChild(UI.stat('本周时长', weekMin + '<span class="unit">分钟</span>',
            weekMin >= goal ? '已达成目标' : '还差 ' + (goal - weekMin) + ' 分钟'));
          statsBox.appendChild(UI.stat('本月消耗', monthKcal + '<span class="unit">kcal</span>', month.length + ' 次运动（自动折算）'));
          statsBox.appendChild(UI.stat('连续天数', streak + '<span class="unit">天</span>', streak >= 3 ? '保持得不错' : '再坚持一下'));
          statsBox.appendChild(U.el('div', { style: { gridColumn: '1 / -1' } }, [UI.progress(weekMin, goal, '本周目标 ' + goal + ' 分钟')]));

          // 近 30 天
          var days = [];
          for (var i = 29; i >= 0; i--) {
            var d = HDCore.addDays(today, -i);
            var m = HDCore.sumBy(all.filter(function (w) { return w.date === d; }), 'minutes');
            days.push({ label: i % 5 === 0 ? d.slice(8) : '', value: m });
          }
          UI.barChart(canvas, days, { height: 150, unit: '分钟', emptyText: '还没有运动数据' });

          // 列表
          listBody.innerHTML = '';
          var sorted = all.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
          if (!sorted.length) {
            listBody.appendChild(UI.empty({
              icon: '🏃', title: '还没有运动记录', desc: '哪怕散步 20 分钟，也算数',
              actionText: '记第一次', onAction: function () { openEditor(null, kg, refresh); }
            }));
            return;
          }
          var table = U.el('table', { class: 'table' }, [
            U.el('thead', {}, [U.el('tr', {}, [
              U.el('th', { text: '日期' }), U.el('th', { text: '项目' }),
              U.el('th', { class: 'num', text: '时长' }), U.el('th', { class: 'num', text: '消耗' }), U.el('th', {})
            ])]),
            U.el('tbody', {}, sorted.slice(0, 40).map(function (w) {
              return U.el('tr', {}, [
                U.el('td', { text: w.date.slice(5) + ' ' + HDCore.weekdayCN(w.date) }),
                U.el('td', { text: typeIcon(w.type) + ' ' + w.type + ' · ' + (w.intensity || '中') }),
                U.el('td', { class: 'num', text: w.minutes + ' 分' }),
                U.el('td', { class: 'num', text: (w.kcal || HDCore.workoutKcalByType(w.type, w.minutes, w.intensity, kg)) + ' kcal' }),
                U.el('td', { style: { textAlign: 'right' } }, [
                  U.el('button', { class: 'btn-link', text: '编辑', onclick: function () { openEditor(w, kg, refresh); } }),
                  U.el('button', {
                    class: 'btn-link', style: { marginLeft: '8px', color: '#a94442' }, text: '删除',
                    onclick: function () {
                      UI.confirm({ title: '删除这条运动记录？', danger: true, okText: '删除' }).then(function (ok) {
                        if (ok) { STORE.workouts.remove(w.id).then(function () { UI.toast('已删除'); refresh(); }); }
                      });
                    }
                  })
                ])
              ]);
            }))
          ]);
          listBody.appendChild(table);
        });
      }

      statsCard.body.appendChild(statsBox);
      chartCard.body.appendChild(canvas);
      listCard.body.appendChild(listBody);

      wrap.appendChild(quick.el);
      wrap.appendChild(statsCard.el);
      wrap.appendChild(chartCard.el);
      wrap.appendChild(listCard.el);
      return refresh();
    }
  };
})(window);
