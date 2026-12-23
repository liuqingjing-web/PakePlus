/* 首页：汇总面板 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var filter = 'all';

  function greeting() {
    var h = new Date().getHours();
    if (h < 6) { return '夜深了'; }
    if (h < 11) { return '早上好'; }
    if (h < 13) { return '中午好'; }
    if (h < 18) { return '下午好'; }
    if (h < 23) { return '晚上好'; }
    return '夜深了';
  }

  function dismissedToday() {
    try { return localStorage.getItem('herday.cycleDismiss') === HDCore.todayStr(); } catch (e) { return false; }
  }

  function dismissCycle() {
    try { localStorage.setItem('herday.cycleDismiss', HDCore.todayStr()); } catch (e) { }
  }

  var FEED_FILTERS = [
    { key: 'all', label: '全部' },
    { key: 'moment', label: '瞬间' },
    { key: 'fishing', label: '摸鱼' },
    { key: 'meal', label: '饮食' },
    { key: 'weight', label: '体重' },
    { key: 'cycle', label: '经期' },
    { key: 'workout', label: '运动' }
  ];

  M.home = {
    title: '首页',
    icon: '🏡',
    render: function (el) {
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var hero = U.el('div', { class: 'hero' });
      var alertBox = U.el('div', {});
      var overviewBox = U.el('div', { class: 'overview', style: { marginBottom: '18px' } });
      var noticeBox = U.el('div', {});
      var feedCard = UI.card('今天和最近');
      var feedBody = U.el('div', {});
      var feedPills = U.el('div', { class: 'pill-row' });
      var quickBox = U.el('div', { class: 'quick-row' });

      feedCard.head.appendChild(feedPills);

      function renderHero(data, weather, pred) {
        hero.innerHTML = '';
        hero.appendChild(U.el('div', { class: 'hero-greet', text: greeting() + '，今天也慢慢来' }));
        hero.appendChild(U.el('div', { class: 'hero-sub', text: HDCore.monthLabel(HDCore.todayStr()) + HDCore.todayStr().slice(8) + '日 · ' + HDCore.weekdayCN(HDCore.todayStr()) }));

        var right = [];
        if (weather && weather.data) {
          right.push(U.el('div', {
            class: 'hero-weather',
            onclick: function () { Router.go('weather'); }
          }, [
            U.el('span', { text: HDCore.weatherText(weather.data.code) }),
            U.el('span', { class: 'temp', text: HDCore.round(weather.data.temp, 0) + '℃' }),
            U.el('span', { class: 'muted', text: '· ' + HDCore.outfitAdvice(weather.data, '通勤').summary.split(' · ')[1] })
          ]));
        } else {
          right.push(U.el('div', {
            class: 'hero-weather',
            onclick: function () { Router.go('weather'); }
          }, [U.el('span', { class: 'muted', text: data.settings.city ? '天气加载中，点这里查看' : '设置城市后显示天气' })]));
        }
        if (pred && pred.phase !== 'unknown') {
          right.push(U.el('span', {
            class: 'badge', style: { padding: '6px 12px' },
            text: pred.phase === 'period' ? ('经期第 ' + pred.dayInPeriod + ' 天') :
              (pred.daysToNext > 0 ? '距下次 ' + pred.daysToNext + ' 天' : pred.phaseLabel)
          }));
        }
        hero.appendChild(U.el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px' } }, right));
      }

      function renderAlert(pred) {
        alertBox.innerHTML = '';
        var card = HDCore.cycleCard(pred, HDCore.todayStr());
        if (!card.show || dismissedToday()) { return; }
        var cls = 'cycle-card';
        if (card.kind === 'late') { cls += ' late'; }
        if (card.kind === 'period') { cls += ' period'; }
        if (card.kind === 'done') { cls += ' done'; }

        var actions = [];
        if (card.action) {
          actions.push(U.el('button', {
            class: 'btn btn-primary btn-sm', text: card.action.label,
            onclick: function () {
              if (card.action.act === 'start') {
                STORE.cycles.save({ startDate: HDCore.todayStr(), endDate: '', flow: '中', symptoms: [], note: '' })
                  .then(function () { UI.toast('已记录今天开始'); refresh(); });
              } else {
                STORE.cycles.all().then(function (list) {
                  var ongoing = list.filter(function (c) { return !c.endDate; }).sort(function (a, b) { return a.startDate < b.startDate ? 1 : -1; })[0];
                  if (!ongoing) { UI.toast('没有进行中的记录', 'warn'); return; }
                  return STORE.cycles.save(Object.assign({}, ongoing, { endDate: HDCore.todayStr() })).then(function () {
                    UI.toast('已记录结束');
                    refresh();
                  });
                });
              }
            }
          }));
        }
        actions.push(U.el('button', {
          class: 'btn btn-ghost btn-sm', text: '今天不再提示',
          onclick: function () { dismissCycle(); alertBox.innerHTML = ''; }
        }));
        if (card.kind === 'guide') {
          actions.unshift(U.el('button', {
            class: 'btn btn-primary btn-sm', text: '去记录',
            onclick: function () { Router.go('cycle'); }
          }));
        }

        alertBox.appendChild(U.el('div', { class: cls }, [
          U.el('span', { class: 'cc-icon', text: card.kind === 'period' ? '☾' : '❀' }),
          U.el('div', { class: 'cc-main' }, [
            U.el('div', { class: 'cc-title', text: card.title }),
            U.el('div', { class: 'cc-desc', text: card.desc || '' })
          ]),
          U.el('div', { style: { display: 'flex', gap: '6px' } }, actions)
        ]));
      }

      function renderOverview(data, ov) {
        overviewBox.innerHTML = '';
        var cells = [
          {
            label: '今日摸鱼', value: ov.fishCount ? ov.fishCount + ' 次' : '—',
            sub: ov.fishCount ? (ov.fishMinutes + ' 分钟 · ' + ov.fishLevel.name) : '还没摸 · 去摸一下',
            go: 'fishing'
          },
          {
            label: '今日热量', value: ov.kcal ? ov.kcal + ' kcal' : '—',
            sub: ov.kcal ? '按记录估算' : '还没记 · 去记录',
            go: 'meals'
          },
          {
            label: '体重与 BMI', value: ov.weight ? ov.weight.kg + ' kg' : '—',
            sub: ov.weight ? (ov.bmi ? 'BMI ' + ov.bmi.value + ' ' + ov.bmi.band : '未填身高') : '还没记 · 去称一下',
            go: 'weight'
          },
          {
            label: '本周运动', value: ov.weekMinutes ? ov.weekMinutes + ' 分钟' : '—',
            sub: '目标 ' + ov.weekGoal + ' 分钟 · ' + U.pct(ov.weekMinutes, ov.weekGoal) + '%',
            go: 'workout'
          }
        ];
        cells.forEach(function (c) {
          overviewBox.appendChild(U.el('div', { class: 'ov-cell', onclick: function () { Router.go(c.go); } }, [
            U.el('div', { class: 'ov-label', text: c.label }),
            U.el('div', { class: 'ov-value', text: c.value }),
            U.el('div', { class: 'ov-sub', text: c.sub })
          ]));
        });
      }

      function renderNotice(data) {
        noticeBox.innerHTML = '';
        var last = data.settings.lastExportAt ? new Date(data.settings.lastExportAt) : null;
        var needWarn = !last || (Date.now() - last.getTime()) > 7 * 86400000;
        if (!needWarn) { return; }
        var days = last ? Math.floor((Date.now() - last.getTime()) / 86400000) : null;
        noticeBox.appendChild(U.el('div', { class: 'notice-bar' }, [
          U.el('span', { class: 'grow', text: last ? ('已经 ' + days + ' 天没备份了，建议导出一份本地备份') : '还没有导出过备份，数据只存在这台电脑上' }),
          U.el('button', { class: 'btn btn-sm btn-primary', text: '去导出', onclick: function () { Router.go('settings'); } }),
          U.el('button', {
            class: 'btn btn-sm btn-ghost', text: '稍后',
            onclick: function () { noticeBox.innerHTML = ''; }
          })
        ]));
      }

      function feedRoute(type) {
        return type === 'moment' ? 'moments' : type === 'fishing' ? 'fishing'
          : type === 'meal' ? 'meals' : type === 'weight' ? 'weight'
            : type === 'cycle' ? 'cycle' : 'workout';
      }

      function feedRow(it, grouped) {
        return U.el('div', {
          class: 'feed-row' + (grouped ? ' inside' : ''), style: { cursor: 'pointer' },
          onclick: function () { Router.go(feedRoute(it.type)); }
        }, [
          U.el('span', { class: 'feed-ico', style: { background: it.color + '18', color: it.color }, text: it.icon }),
          U.el('div', { class: 'feed-main' }, [
            U.el('div', { class: 'feed-top' }, [
              U.el('span', {
                class: 'feed-label' + (grouped ? ' feed-tag' : ''),
                style: grouped
                  ? { color: it.color, background: it.color + '14' }
                  : { color: it.color },
                text: it.label
              }),
              U.el('span', { class: 'feed-time', text: it.date === HDCore.todayStr() ? it.time : HDCore.relativeDay(it.date) + ' ' + it.time })
            ]),
            U.el('div', { class: 'feed-sum', text: it.summary })
          ])
        ]);
      }

      function feedGroup(g) {
        return U.el('div', { class: 'feed-group', 'data-type': g.type }, [
          U.el('button', {
            class: 'feed-group-head', type: 'button',
            style: { background: 'linear-gradient(120deg, ' + g.color + '10, #fff)' },
            onclick: function () { Router.go(feedRoute(g.type)); }
          }, [
            U.el('span', { class: 'fg-ico', style: { background: g.color + '1a', color: g.color }, text: g.icon }),
            U.el('span', { class: 'fg-name', style: { color: g.color }, text: g.label }),
            U.el('span', { class: 'fg-count', text: g.count + ' 条' }),
            U.el('span', { class: 'fg-go', text: '→' })
          ]),
          U.el('div', { class: 'feed-group-body' }, g.items.map(function (it) { return feedRow(it, true); }))
        ]);
      }

      function renderFeed(data) {
        feedPills.innerHTML = '';
        FEED_FILTERS.forEach(function (f) {
          feedPills.appendChild(UI.pill(f.label, filter === f.key, function () {
            filter = f.key;
            renderFeed(data);
          }));
        });

        feedBody.innerHTML = '';
        var items = STORE.getFeed(data, filter, 10);
        if (!items.length) {
          feedBody.appendChild(UI.empty({
            icon: '☀', title: '今天还没记录',
            desc: '从下面选一个开始，随手记就好',
            actionText: '记一条瞬间',
            onAction: function () { if (global.HDModules.moments) { global.HDModules.moments.openEditor(null, refresh); } }
          }));
          return;
        }

        if (filter === 'all') {
          // 全部：按类型收拢，同一类只在一处出现
          STORE.groupFeed(items).forEach(function (g) {
            feedBody.appendChild(feedGroup(g));
          });
        } else {
          items.forEach(function (it) { feedBody.appendChild(feedRow(it, false)); });
        }

        feedBody.appendChild(U.el('div', { style: { textAlign: 'center', marginTop: '12px' } }, [
          U.el('button', { class: 'btn-link', text: '查看全部记录 →', onclick: function () { Router.go('moments'); } })
        ]));
      }

      function renderQuick() {
        quickBox.innerHTML = '';
        var actions = [
          { label: '记瞬间', icon: '❀', go: function () { if (global.HDModules.moments) { global.HDModules.moments.openEditor(null, refresh); } } },
          { label: '去摸鱼', icon: '🐟', go: function () { Router.go('fishing'); } },
          { label: '记饮食', icon: '◎', go: function () { Router.go('meals'); } },
          { label: '记体重', icon: '▽', go: function () { Router.go('weight', { add: 1 }); } }
        ];
        actions.forEach(function (a) {
          quickBox.appendChild(U.el('button', { class: 'quick-btn', onclick: a.go }, [
            U.el('span', { class: 'q-ico', text: a.icon }),
            U.el('span', { text: a.label })
          ]));
        });
      }

      function refresh() {
        return STORE.getData().then(function (data) {
          var ov = STORE.getOverview(data);
          var pred = STORE.getPredict(data.cycles, data.settings);
          return STORE.getWeather().catch(function () { return null; }).then(function (weather) {
            renderHero(data, weather, pred);
            renderAlert(pred);
            renderOverview(data, ov);
            renderNotice(data);
            renderFeed(data);
            renderQuick();
          });
        });
      }

      wrap.appendChild(hero);
      wrap.appendChild(alertBox);
      wrap.appendChild(overviewBox);
      wrap.appendChild(noticeBox);
      wrap.appendChild(feedCard.el);
      feedCard.body.appendChild(feedBody);
      wrap.appendChild(U.el('div', { class: 'section-title' }, [U.el('h2', { text: '快速记录' })]));
      wrap.appendChild(quickBox);

      var onChanged = function () {
        if (!document.body.contains(el)) {
          document.removeEventListener('herday:changed', onChanged);
          return;
        }
        if (document.querySelector('.drawer')) { return; }
        refresh();
      };
      document.addEventListener('herday:changed', onChanged);

      return refresh();
    }
  };
})(window);
