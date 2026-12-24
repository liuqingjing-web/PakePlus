/* 诊断与验收数据构造 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  M.debug = {
    title: '诊断面板',
    icon: '🧪',
    render: function (el) {
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var statsCard = UI.card('各表记录数');
      var statsBody = U.el('div', {});
      var toolCard = UI.card('验收数据构造');
      var resultBox = U.el('div', { class: 'muted', style: { marginTop: '10px' } });

      function loadStats() {
        return STORE.debugStats().then(function (list) {
          statsBody.innerHTML = '';
          var table = U.el('table', { class: 'table' }, [
            U.el('thead', {}, [U.el('tr', {}, [
              U.el('th', { text: '数据表' }), U.el('th', { class: 'num', text: '记录数' })
            ])]),
            U.el('tbody', {}, list.map(function (s) {
              return U.el('tr', {}, [
                U.el('td', { text: s.table }),
                U.el('td', { class: 'num', text: String(s.count) })
              ]);
            }))
          ]);
          statsBody.appendChild(table);
        });
      }

      function act(label, kind, desc) {
        return U.el('div', { class: 'setting-row' }, [
          U.el('div', {}, [
            U.el('div', { class: 'setting-label', text: label }),
            U.el('div', { class: 'setting-desc', text: desc })
          ]),
          U.el('button', {
            class: 'btn btn-ghost btn-sm', text: '生成',
            onclick: function () {
              STORE.seedDemo(kind).then(function () {
                resultBox.textContent = '已写入：' + label;
                UI.toast('已生成');
                loadStats();
              }).catch(function (e) { UI.toast(e.message, 'err'); });
            }
          })
        ]);
      }

      toolCard.body.appendChild(act('两套天气（5℃ 寒冷 / 32℃ 炎热）', 'weather', '用于验收穿搭建议是否随温度变化'));
      toolCard.body.appendChild(act('经期 D-3 场景', 'cycle', '下次预估在 3 天内，首页应出现提醒卡'));
      toolCard.body.appendChild(act('经期进行中', 'ongoing', '首页应显示「经期第 N 天」'));
      toolCard.body.appendChild(act('10 条动态', 'feed', '用于验收首页动态流上限 10 条'));
      toolCard.body.appendChild(act('压测数据（瞬间 500 + 体重 100）', 'bulk', '用于验收首页加载性能'));
      toolCard.body.appendChild(resultBox);

      var clearCard = UI.card('清空全部数据');
      clearCard.el.classList.add('danger-zone');
      clearCard.body.appendChild(U.el('p', { class: 'muted', style: { marginBottom: '12px' }, text: '与设置页的清空功能一致，需要输入确认文字。' }));
      clearCard.body.appendChild(U.el('button', {
        class: 'btn btn-danger', text: '清空',
        onclick: function () {
          UI.prompt({ title: '确认清空', text: '请输入 <b>清空全部数据</b>：' }).then(function (v) {
            if (v == null) { return; }
            if (v.trim() !== '清空全部数据') { UI.toast('输入不匹配', 'warn'); return; }
            STORE.clearAllData().then(function () { UI.toast('已清空'); location.reload(); });
          });
        }
      }));

      var aboutCard = UI.card('运行信息');
      aboutCard.body.appendChild(U.el('div', { class: 'muted', style: { lineHeight: '2' }, html:
        '应用版本：v' + STORE.APP_VERSION + '<br>' +
        '数据库：herday / v' + DB.VERSION + '<br>' +
        '在线状态：' + (U.online() ? '在线' : '离线') + '<br>' +
        '存储来源：' + location.origin
      }));

      wrap.appendChild(statsCard.el);
      statsCard.body.appendChild(statsBody);
      wrap.appendChild(toolCard.el);
      wrap.appendChild(clearCard.el);
      wrap.appendChild(aboutCard.el);
      return loadStats();
    }
  };
})(window);
