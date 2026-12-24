/* 每日天气与穿搭 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var scene = '通勤';
  var comboIndex = 0;

  M.weather = {
    title: '每日天气',
    icon: '🌈',
    render: function (el) {
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var heroBox = U.el('div', {});
      var outfitCard = UI.card('今天穿什么');
      var savedCard = UI.card('穿搭存档');
      var savedBody = U.el('div', {});
      var outfitBody = outfitCard.body;

      var current = null;

      function renderHero(res) {
        heroBox.innerHTML = '';
        var d = res.data;
        var band = HDCore.weatherBand(d.temp);
        var card = U.el('div', { class: 'weather-hero' }, [
          U.el('div', {}, [
            U.el('div', { class: 'w-temp', text: HDCore.round(d.temp, 0) + '°' }),
            U.el('div', { class: 'w-desc', text: HDCore.weatherText(d.code) + ' · ' + band.label }),
            U.el('div', { class: 'w-meta', text: '最高 ' + HDCore.round(d.tmax, 0) + '° / 最低 ' + HDCore.round(d.tmin, 0) + '° · 体感 ' + HDCore.round(d.feels, 0) + '°' })
          ]),
          U.el('div', { class: 'w-right' }, [
            U.el('div', { text: d.city }),
            U.el('div', { text: '湿度 ' + HDCore.round(d.humidity, 0) + '% · 风 ' + HDCore.round(d.wind, 0) + 'km/h' }),
            U.el('div', { text: d.precipProb != null ? '降水概率 ' + HDCore.round(d.precipProb, 0) + '%' : '' }),
            U.el('div', { class: 'small', style: { marginTop: '6px' }, text: '更新于 ' + new Date(res.fetchedAt || Date.now()).toLocaleTimeString() }),
            U.el('button', { class: 'btn btn-ghost btn-sm', style: { marginTop: '8px' }, text: '刷新', onclick: function () { load(true); } })
          ])
        ]);
        heroBox.appendChild(card);

        if (res.stale || res.error) {
          heroBox.appendChild(U.el('div', { class: 'notice-bar' }, [
            U.el('span', { class: 'grow', text: res.error || '当前显示的是缓存数据' }),
            U.el('button', { class: 'btn btn-sm', text: '重试', onclick: function () { load(true); } })
          ]));
        }
      }

      function renderOutfit(weather) {
        var advice = HDCore.outfitAdvice(weather, scene);
        var combos = HDCore.outfitCombos(weather, scene);
        if (comboIndex >= combos.length) { comboIndex = 0; }
        var combo = combos[comboIndex];
        outfitBody.innerHTML = '';

        var sceneRow = U.el('div', { class: 'pill-row', style: { marginBottom: '14px' } });
        ['通勤', '居家', '休闲'].forEach(function (s) {
          sceneRow.appendChild(UI.pill(s, s === scene, function () { scene = s; comboIndex = 0; renderOutfit(weather); }));
        });
        outfitBody.appendChild(sceneRow);

        outfitBody.appendChild(U.el('div', { class: 'field-label', text: '今天给你准备了 ' + combos.length + ' 套，点一下换一套' }));
        var grid = U.el('div', { class: 'combo-grid' });
        combos.forEach(function (c, i) {
          var b = U.el('button', {
            class: 'combo-card' + (i === comboIndex ? ' active' : ''),
            dataset: { combo: c.key },
            onclick: function () { comboIndex = i; renderOutfit(weather); }
          }, [
            U.el('span', { class: 'combo-ico', text: c.icon }),
            U.el('span', { class: 'combo-name', text: c.name }),
            U.el('span', { class: 'combo-sum', text: c.layers['内搭'] + ' / ' + c.layers['外套'] }),
            U.el('span', { class: 'combo-warm', text: '保暖 ' + '●'.repeat(c.warmth) + '○'.repeat(4 - c.warmth) })
          ]);
          grid.appendChild(b);
        });
        outfitBody.appendChild(grid);

        var detail = U.el('div', { class: 'combo-detail' });
        detail.appendChild(U.el('div', { class: 'combo-detail-head' }, [
          U.el('span', { class: 'combo-detail-name', text: combo.icon + ' ' + combo.name }),
          U.el('span', { class: 'badge', text: advice.bandLabel })
        ]));
        Object.keys(combo.layers).forEach(function (k) {
          detail.appendChild(U.el('div', { class: 'outfit-layer' }, [
            U.el('div', { class: 'outfit-key', text: k }),
            U.el('div', { class: 'outfit-val', text: combo.layers[k] })
          ]));
        });
        detail.appendChild(U.el('p', { class: 'combo-reason', text: '为什么推荐这套：' + combo.reason }));
        outfitBody.appendChild(detail);

        if (advice.tips.length) {
          outfitBody.appendChild(U.el('div', { style: { marginTop: '14px' } }, [
            U.el('div', { class: 'field-label', text: '今天还要注意' }),
            U.el('ul', { class: 'tip-list' }, advice.tips.map(function (t) { return U.el('li', { text: t }); }))
          ]));
        }
        if (advice.sceneTip) {
          outfitBody.appendChild(U.el('p', { class: 'muted', style: { marginTop: '10px' }, text: advice.sceneTip }));
        }

        outfitBody.appendChild(U.el('div', { style: { display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' } }, [
          U.el('button', {
            class: 'btn btn-primary', text: '存下这套穿搭',
            onclick: function () { saveOutfit(weather, combo); }
          }),
          U.el('button', { class: 'btn btn-ghost', text: '记成一条瞬间', onclick: function () { momentsFromOutfit(combo, weather); } })
        ]));
      }

      function saveOutfit(weather, combo) {
        var noteInput = UI.input({ placeholder: '今天实际穿了什么？可以补充' });
        var items = Object.keys(combo.layers).map(function (k) { return combo.layers[k]; });
        var body = U.el('div', {}, [
          UI.field('场景', U.el('div', { class: 'badge', text: scene })),
          UI.field('这套的名字', U.el('div', { class: 'badge', text: combo.icon + ' ' + combo.name })),
          U.el('div', { class: 'field' }, [
            U.el('span', { class: 'field-label', text: '穿搭项' }),
            U.el('div', { class: 'muted', style: { lineHeight: '1.9' }, text: items.join(' / ') })
          ]),
          UI.field('补充说明', noteInput)
        ]);
        UI.drawer({
          title: '存下这套穿搭',
          subtitle: HDCore.round(weather.temp, 0) + '℃ ' + HDCore.weatherText(weather.code) + ' · ' + combo.name,
          body: body,
          onOk: function () {
            return STORE.outfits.save({
              date: HDCore.todayStr(), scene: scene, combo: combo.name, items: items,
              note: noteInput.value.trim(),
              weatherSnapshot: { temp: weather.temp, code: weather.code, text: HDCore.weatherText(weather.code) }
            }).then(function () {
              UI.toast('已存下这套穿搭');
              loadSaved();
            });
          }
        });
      }

      function momentsFromOutfit(combo, weather) {
        var text = '今天 ' + HDCore.round(weather.temp, 0) + '℃ ' + HDCore.weatherText(weather.code) +
          '，穿的是「' + combo.name + '」：' + combo.layers['内搭'] + '，' + combo.layers['外套'] + '，' + combo.layers['下装'] + '。';
        if (global.HDModules && global.HDModules.moments && global.HDModules.moments.openEditor) {
          global.HDModules.moments.openEditor({ date: HDCore.todayStr(), text: text, mood: '平静', tags: ['穿搭'], category: 'leisure' }, loadSaved);
        }
      }

      function loadSaved() {
        return Promise.all([STORE.outfits.all(), STORE.getSettings()]).then(function (arr) {
          var list = arr[0] || [];
          list.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
          savedBody.innerHTML = '';
          if (!list.length) {
            savedBody.appendChild(U.el('p', { class: 'muted', text: '还没有存过穿搭。存下来之后，明年同温度就有参考了。' }));
            return;
          }
          var table = U.el('table', { class: 'table' }, [
            U.el('thead', {}, [U.el('tr', {}, [
              U.el('th', { text: '日期' }), U.el('th', { text: '场景' }),
              U.el('th', { text: '天气' }), U.el('th', { text: '穿了什么' }), U.el('th', {})
            ])]),
            U.el('tbody', {}, list.slice(0, 15).map(function (o) {
              return U.el('tr', {}, [
                U.el('td', { text: o.date.slice(5) }),
                U.el('td', { text: o.scene }),
                U.el('td', { class: 'muted', text: o.weatherSnapshot ? HDCore.round(o.weatherSnapshot.temp, 0) + '℃ ' + (o.weatherSnapshot.text || '') : '—' }),
                U.el('td', { class: 'muted', text: (o.combo ? '【' + o.combo + '】' : '') + (o.items || []).filter(Boolean).join(' / ') + (o.note ? '（' + o.note + '）' : '') }),
                U.el('td', { style: { textAlign: 'right' } }, [
                  U.el('button', {
                    class: 'btn-link', style: { color: '#a94442' }, text: '删除',
                    onclick: function () {
                      UI.confirm({ title: '删除这条穿搭记录？', danger: true, okText: '删除' }).then(function (ok) {
                        if (ok) { STORE.outfits.remove(o.id).then(function () { UI.toast('已删除'); loadSaved(); }); }
                      });
                    }
                  })
                ])
              ]);
            }))
          ]);
          savedBody.appendChild(table);
        });
      }

      function load(force) {
        heroBox.innerHTML = '';
        heroBox.appendChild(UI.skeleton(3));
        outfitBody.innerHTML = '';
        outfitBody.appendChild(UI.skeleton(4));

        return STORE.getWeather(force).then(function (res) {
          current = res.data;
          renderHero(res);
          renderOutfit(res.data);
          return loadSaved();
        }).catch(function (e) {
          heroBox.innerHTML = '';
          heroBox.appendChild(U.el('div', { class: 'card' }, [
            U.el('div', { class: 'card-body' }, [
              U.el('h3', { class: 'card-title', text: '暂时拿不到天气' }),
              U.el('p', { class: 'muted', style: { marginTop: '6px' }, text: e.message || '网络不可用' }),
              U.el('div', { style: { display: 'flex', gap: '8px', marginTop: '14px' } }, [
                U.el('button', { class: 'btn btn-primary', text: '重试', onclick: function () { load(true); } }),
                U.el('button', { class: 'btn btn-ghost', text: '换城市', onclick: function () { Router.go('settings'); } })
              ])
            ])
          ]));
          outfitBody.innerHTML = '';
          outfitBody.appendChild(U.el('p', { class: 'muted', text: '拿到天气后才能给穿搭建议。' }));
        });
      }

      wrap.appendChild(heroBox);
      wrap.appendChild(outfitCard.el);
      savedCard.body.appendChild(savedBody);
      wrap.appendChild(savedCard.el);

      return load(false);
    }
  };
})(window);
