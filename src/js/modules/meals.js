/* 饮食管理 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var MEAL_TYPES = ['早餐', '午餐', '晚餐', '加餐'];
  var MEAL_ICONS = { '早餐': '🌅', '午餐': '🍚', '晚餐': '🌙', '加餐': '🍪' };
  var MEAL_HINTS = { '早餐': '一天的开始', '午餐': '好好吃饱', '晚餐': '清淡一点', '加餐': '小零食也算' };

  function allTags() {
    var tags = ['全部'];
    (global.FOODS || []).forEach(function (f) {
      if (f.tag && tags.indexOf(f.tag) < 0) { tags.push(f.tag); }
    });
    return tags;
  }

  function openAdd(type, date, existing, onSaved) {
    var picked = [];        // {name, unit, perKcal, qty, custom, original}
    var query = '';
    var activeTag = '全部';

    var searchInput = UI.input({ placeholder: '搜一下食物名，如 米饭、牛肉面', style: { marginBottom: '10px' } });
    var tagRow = U.el('div', { class: 'pill-row' });
    var foodGrid = U.el('div', { class: 'food-grid' });
    var pickedBox = U.el('div', { class: 'picked-box' });
    var pickedTotal = U.el('div', { class: 'picked-total' });
    var timeInput = UI.input({ type: 'time', value: existing && existing.time ? existing.time : HDCore.nowTime() });
    var noteInput = UI.input({ value: '', placeholder: '可选' });

    var customInput = UI.input({ placeholder: '没找到？直接写名字，如 手抓饼' });
    var customPreview = U.el('div', { class: 'custom-preview', text: '输入名字后会自动估算热量和份量单位' });
    var customUnit = '份', customPer = 0;

    function filtered() {
      return (global.FOODS || []).filter(function (f) {
        if (activeTag !== '全部' && f.tag !== activeTag) { return false; }
        if (query && f.name.indexOf(query) < 0) { return false; }
        return true;
      });
    }

    function renderTags() {
      tagRow.innerHTML = '';
      allTags().forEach(function (t) {
        tagRow.appendChild(UI.pill(t, activeTag === t, function () {
          activeTag = t;
          renderTags();
          renderFoods();
        }));
      });
    }

    function renderFoods() {
      foodGrid.innerHTML = '';
      var list = filtered();
      if (!list.length) {
        foodGrid.appendChild(U.el('div', { class: 'muted', style: { padding: '10px 2px' }, text: '没找到，用下面的自定义添加' }));
        return;
      }
      list.forEach(function (f) {
        foodGrid.appendChild(U.el('button', {
          class: 'food-chip', dataset: { food: f.name },
          onclick: function () { addFood(f); }
        }, [
          U.el('span', { class: 'fc-n', text: f.name }),
          U.el('span', { class: 'fc-k', text: f.kcal + ' kcal' }),
          U.el('span', { class: 'fc-p', text: f.portion })
        ]));
      });
    }

    function addFood(f) {
      var unit = HDCore.parsePortion(f.portion).unit;
      var same = picked.filter(function (p) { return p.name === f.name && !p.custom; })[0];
      if (same) { same.qty += 0.5; }
      else { picked.push({ name: f.name, unit: unit, perKcal: f.kcal, qty: 1, custom: false, original: f.portion }); }
      renderPicked();
    }

    function addCustom() {
      var name = customInput.value.trim();
      if (!name) { throw new Error('先写食物名字'); }
      var est = HDCore.estimateKcal(name, null, 1);
      var same = picked.filter(function (p) { return p.name === name; })[0];
      if (same) { same.qty += 0.5; }
      else { picked.push({ name: name, unit: est.unit, perKcal: est.per, qty: 1, custom: true, original: est.basis }); }
      customInput.value = '';
      customPreview.textContent = '输入名字后会自动估算热量和份量单位';
      renderPicked();
    }

    function renderPicked() {
      pickedBox.innerHTML = '';
      if (!picked.length) {
        pickedBox.appendChild(U.el('div', { class: 'muted', style: { padding: '6px 0' }, text: '还没选，点上面的食物卡片就行' }));
        pickedTotal.textContent = '合计 0 kcal';
        return;
      }
      var total = 0;
      picked.forEach(function (p, i) {
        var kcal = Math.round(p.perKcal * p.qty);
        total += kcal;
        pickedBox.appendChild(U.el('div', { class: 'pick-row' }, [
          U.el('div', { class: 'pick-main' }, [
            U.el('div', { class: 'pick-name' }, [
              p.name,
              p.custom ? U.el('span', { class: 'badge', style: { marginLeft: '6px' }, text: '估算' }) : null
            ]),
            U.el('div', { class: 'pick-sub', text: kcal + ' kcal · ' + p.qty + ' ' + p.unit })
          ]),
          U.el('div', { class: 'stepper' }, [
            U.el('button', {
              class: 'step-btn', html: '−', title: '减半份',
              onclick: function () {
                p.qty = Math.max(0.5, Math.round((p.qty - 0.5) * 2) / 2);
                renderPicked();
              }
            }),
            U.el('span', { class: 'step-qty', text: String(p.qty) }),
            U.el('button', {
              class: 'step-btn', html: '＋', title: '加半份',
              onclick: function () { p.qty = Math.round((p.qty + 0.5) * 2) / 2; renderPicked(); }
            })
          ]),
          U.el('button', {
            class: 'btn-link', style: { color: '#a94442', marginLeft: '8px' }, text: '删',
            onclick: function () { picked.splice(i, 1); renderPicked(); }
          })
        ]));
      });
      pickedTotal.textContent = '合计 ' + total + ' kcal';
    }

    searchInput.addEventListener('input', U.debounce(function () {
      query = searchInput.value.trim();
      renderFoods();
    }, 150));

    customInput.addEventListener('input', U.debounce(function () {
      var name = customInput.value.trim();
      if (!name) { customPreview.textContent = '输入名字后会自动估算热量和份量单位'; return; }
      var est = HDCore.estimateKcal(name, null, 1);
      customUnit = est.unit; customPer = est.per;
      customPreview.textContent = est.basis + '（可点「加入」后加减份量）';
    }, 200));

    var body = U.el('div', {}, [
      U.el('div', { class: 'field' }, [
        U.el('span', { class: 'field-label', text: '从常见食物里选（点一下就加进去）' }),
        searchInput, tagRow, foodGrid
      ]),
      U.el('div', { class: 'field' }, [
        U.el('span', { class: 'field-label', text: '已选' }),
        pickedBox, pickedTotal
      ]),
      U.el('div', { class: 'field' }, [
        U.el('span', { class: 'field-label', text: '找不到？自己加一个' }),
        U.el('div', { style: { display: 'flex', gap: '8px' } }, [
          customInput,
          U.el('button', {
            class: 'btn btn-ghost', text: '加入',
            onclick: function () {
              try { addCustom(); } catch (e) { UI.toast(e.message, 'warn'); }
            }
          })
        ]),
        customPreview
      ]),
      U.el('div', { class: 'field-row' }, [UI.field('时间', timeInput)]),
      UI.field('备注', noteInput)
    ]);

    renderTags();
    renderFoods();
    renderPicked();

    UI.drawer({
      title: '给' + type + '加点什么',
      subtitle: '热量和份量自动算，份量用 + − 调整',
      body: body,
      wide: true,
      okText: '添加',
      onOk: function () {
        if (!picked.length) { throw new Error('先选一样食物'); }
        var items = picked.map(function (p) {
          return {
            name: p.name,
            unit: p.unit,
            qty: p.qty,
            portion: p.qty + ' ' + p.unit,
            kcal: Math.round(p.perKcal * p.qty),
            estimated: !!p.custom
          };
        });
        return STORE.byDate('meals', date).then(function (list) {
          var rec = (list || []).filter(function (m) { return m.type === type; })[0];
          if (rec) {
            var merged = (rec.items || []).concat(items);
            return STORE.meals.save(Object.assign({}, rec, { items: merged, time: timeInput.value }));
          }
          return STORE.meals.save({
            date: date, type: type, items: items, time: timeInput.value,
            note: noteInput.value.trim(), photo: ''
          });
        }).then(function () {
          UI.toast('已添加 ' + items.length + ' 样');
          if (onSaved) { onSaved(); }
        });
      }
    });
  }

  M.meals = {
    title: '饮食管理',
    icon: '🍰',
    render: function (el) {
      var today = HDCore.todayStr();
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var summary = UI.card('今天吃了什么');
      var detail = U.el('div', {});
      var chartCard = UI.card('近 7 天热量');
      var canvas = U.el('canvas', {});
      var historyCard = UI.card('最近几天');

      function refresh() {
        return STORE.meals.all().then(function (all) {
          var todays = all.filter(function (m) { return m.date === today; });
          var total = HDCore.mealsTotal(todays);
          var byType = HDCore.mealsByType(todays);

          summary.body.innerHTML = '';
          summary.body.appendChild(U.el('div', { style: { display: 'flex', alignItems: 'baseline', gap: '10px' } }, [
            U.el('div', { style: { fontSize: '34px', fontWeight: '300', letterSpacing: '-1px' } }, [String(total)]),
            U.el('div', { class: 'muted', text: 'kcal · 今日合计' })
          ]));
          summary.body.appendChild(U.el('div', { class: 'stat-grid', style: { marginTop: '12px' } },
            MEAL_TYPES.map(function (t) { return UI.stat(t, (byType[t] || 0) + '<span class="unit">kcal</span>', MEAL_HINTS[t]); })));
          summary.body.appendChild(U.el('p', { class: 'small', style: { marginTop: '12px' }, text: '热量为估算，仅供参考；这里不做营养配比分析。' }));

          detail.innerHTML = '';
          MEAL_TYPES.forEach(function (type) {
            var rec = todays.filter(function (m) { return m.type === type; })[0];
            var items = (rec && rec.items) || [];
            var block = U.el('div', { style: { borderBottom: '1px solid var(--line)', padding: '12px 0' } }, [
              U.el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } }, [
                U.el('div', {}, [
                  U.el('span', { class: 'meal-ico', text: MEAL_ICONS[type] || '🍽' }),
                  U.el('strong', { text: type }),
                  U.el('span', { class: 'muted', style: { marginLeft: '8px' }, text: items.length ? items.length + ' 样 · ' + HDCore.mealTotal(rec) + ' kcal' : '还没记' })
                ]),
                U.el('div', { style: { display: 'flex', gap: '6px' } }, [
                  U.el('button', {
                    class: 'btn btn-ghost btn-sm', text: '复制昨日',
                    onclick: function () { copyYesterday(type, refresh); }
                  }),
                  U.el('button', {
                    class: 'btn btn-ghost btn-sm', text: '+ 添加',
                    onclick: function () { openAdd(type, today, rec, refresh); }
                  })
                ])
              ])
            ]);

            if (items.length) {
              var list = U.el('div', { style: { marginTop: '8px' } });
              items.forEach(function (it, idx) {
                list.appendChild(U.el('div', { class: 'list-row', style: { padding: '6px 0' } }, [
                  U.el('div', { class: 'list-main' }, [
                    U.el('div', { class: 'list-title', text: it.name }),
                    U.el('div', { class: 'list-sub', text: (it.portion || '') + (it.kcal ? ' · ' + it.kcal + ' kcal' : '') })
                  ]),
                  U.el('div', { class: 'list-actions', style: { opacity: 1 } }, [
                    U.el('button', {
                      class: 'btn-link', style: { color: '#a94442' }, text: '删除',
                      onclick: function () {
                        var next = items.slice();
                        next.splice(idx, 1);
                        var p = next.length
                          ? STORE.meals.save(Object.assign({}, rec, { items: next }))
                          : STORE.meals.remove(rec.id);
                        p.then(function () { UI.toast('已删除'); refresh(); });
                      }
                    })
                  ])
                ]));
              });
              block.appendChild(list);
            } else {
              block.appendChild(U.el('p', { class: 'small', style: { marginTop: '6px' }, text: '点「+ 添加」记录这一餐' }));
            }
            detail.appendChild(block);
          });

          // 近 7 天
          var days = [], i;
          for (i = 6; i >= 0; i--) {
            var d = HDCore.addDays(today, -i);
            var kcal = HDCore.mealsTotal(all.filter(function (m) { return m.date === d; }));
            days.push({ label: d.slice(8) + '日', value: kcal });
          }
          UI.barChart(canvas, days, { height: 150, color: '#3aa675', emptyText: '还没有饮食记录' });

          // 历史
          historyCard.body.innerHTML = '';
          var dates = {};
          all.forEach(function (m) { dates[m.date] = true; });
          var dateList = Object.keys(dates).filter(function (d) { return d !== today; }).sort().reverse().slice(0, 10);
          if (!dateList.length) {
            historyCard.body.appendChild(U.el('p', { class: 'muted', text: '还没有更早的记录' }));
          } else {
            var table = U.el('table', { class: 'table' }, [
              U.el('thead', {}, [U.el('tr', {}, [
                U.el('th', { text: '日期' }), U.el('th', { text: '早' }), U.el('th', { text: '午' }),
                U.el('th', { text: '晚' }), U.el('th', { text: '加餐' }), U.el('th', { class: 'num', text: '合计' })
              ])]),
              U.el('tbody', {}, dateList.map(function (d) {
                var ms = all.filter(function (m) { return m.date === d; });
                var bt = HDCore.mealsByType(ms);
                return U.el('tr', {}, [
                  U.el('td', { text: d.slice(5) }),
                  U.el('td', { text: bt['早餐'] || 0 }),
                  U.el('td', { text: bt['午餐'] || 0 }),
                  U.el('td', { text: bt['晚餐'] || 0 }),
                  U.el('td', { text: bt['加餐'] || 0 }),
                  U.el('td', { class: 'num', text: HDCore.mealsTotal(ms) })
                ]);
              }))
            ]);
            historyCard.body.appendChild(table);
          }
        });
      }

      function copyYesterday(type, done) {
        var y = HDCore.addDays(today, -1);
        STORE.byDate('meals', y).then(function (list) {
          var rec = (list || []).filter(function (m) { return m.type === type; })[0];
          if (!rec || !(rec.items || []).length) {
            UI.toast('昨天没有记录' + type, 'warn');
            return;
          }
          return STORE.byDate('meals', today).then(function (todays) {
            var exist = (todays || []).filter(function (m) { return m.type === type; })[0];
            if (exist) {
              return STORE.meals.save(Object.assign({}, exist, { items: (exist.items || []).concat(rec.items) }));
            }
            return STORE.meals.save({ date: today, type: type, items: rec.items.slice(), time: rec.time || '', note: '' });
          }).then(function () {
            UI.toast('已复制昨天的' + type);
            done();
          });
        });
      }

      summary.head.appendChild(U.el('div', { class: 'card-extra' }, [
        U.el('button', { class: 'btn btn-ghost btn-sm', text: '补记前一天的', onclick: function () { openAdd('午餐', HDCore.addDays(today, -1), null, refresh); } })
      ]));

      wrap.appendChild(summary.el);
      wrap.appendChild(U.el('div', { class: 'card' }, [U.el('div', { class: 'card-body' }, [detail])]));
      wrap.appendChild(chartCard.el);
      chartCard.body.appendChild(canvas);
      wrap.appendChild(historyCard.el);
      return refresh();
    }
  };
})(window);
