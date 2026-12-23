/* 摸鱼队长：记录上班时那些快乐的摸鱼时刻 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var CATS = [
    { key: '喝水补给', icon: '☕' },
    { key: '走廊散步', icon: '🌿' },
    { key: '手机时光', icon: '📱' },
    { key: '聊天八卦', icon: '💬' },
    { key: '发呆放空', icon: '🪟' },
    { key: '下午茶', icon: '🍰' },
    { key: '厕所文学', icon: '📖' },
    { key: '其他', icon: '✨' }
  ];

  var PRESETS = [
    { event: '去接一杯热水', category: '喝水补给', minutes: 5, joy: 4 },
    { event: '楼下走一圈透透气', category: '走廊散步', minutes: 10, joy: 5 },
    { event: '和同事聊两句八卦', category: '聊天八卦', minutes: 10, joy: 4 },
    { event: '看窗外发呆', category: '发呆放空', minutes: 5, joy: 3 },
    { event: '点了杯下午茶', category: '下午茶', minutes: 15, joy: 5 },
    { event: '刷了会儿手机', category: '手机时光', minutes: 8, joy: 4 }
  ];

  var JOYS = [
    { v: 1, icon: '😑', label: '一般' },
    { v: 2, icon: '🙂', label: '还行' },
    { v: 3, icon: '😄', label: '不错' },
    { v: 4, icon: '🤩', label: '很爽' },
    { v: 5, icon: '🥳', label: '起飞' }
  ];

  function catIcon(key) {
    for (var i = 0; i < CATS.length; i++) { if (CATS[i].key === key) { return CATS[i].icon; } }
    return '✨';
  }

  function joyIcon(v) {
    for (var i = 0; i < JOYS.length; i++) { if (JOYS[i].v === Number(v)) { return JOYS[i].icon; } }
    return '🙂';
  }

  function openEditor(item, onSaved) {
    var d = item || {};
    var isEdit = !!(item && item.id);
    var dateInput = UI.input({ type: 'date', value: d.date || HDCore.todayStr() });
    var eventInput = UI.input({ value: d.event || '', placeholder: '比如：去茶水间和同事聊了会儿' });
    var category = d.category || '喝水补给';
    var minutes = Number(d.minutes) || 5;
    var joy = Number(d.joy) || 4;
    var photos = (d.photos || []).slice();

    var catRow = U.el('div', { class: 'pill-row' });
    CATS.forEach(function (c) {
      var b = UI.pill(c.icon + ' ' + c.key, category === c.key, function () {
        category = c.key;
        U.qsa('.pill', catRow).forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
      });
      catRow.appendChild(b);
    });

    var minRow = U.el('div', { class: 'pill-row' });
    var minInput = UI.input({ type: 'number', min: 1, max: 240, value: minutes, style: { maxWidth: '120px' } });
    function syncMinPills() {
      U.qsa('.pill', minRow).forEach(function (x) {
        x.classList.toggle('active', Number(x.dataset.min) === Number(minInput.value));
      });
    }
    [3, 5, 10, 15, 30].forEach(function (m) {
      var b = UI.pill(m + ' 分钟', Number(minInput.value) === m, function () { minInput.value = m; syncMinPills(); });
      b.dataset.min = m;
      minRow.appendChild(b);
    });
    minInput.addEventListener('input', syncMinPills);

    var joyRow = U.el('div', { class: 'joy-row' });
    JOYS.forEach(function (j) {
      var b = U.el('button', {
        class: 'joy-btn' + (Number(j.v) === joy ? ' active' : ''),
        title: j.label,
        dataset: { joy: j.v }
      }, [U.el('span', { class: 'joy-ico', text: j.icon }), U.el('span', { class: 'joy-lbl', text: j.label })]);
      b.addEventListener('click', function () {
        joy = j.v;
        U.qsa('.joy-btn', joyRow).forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
      });
      joyRow.appendChild(b);
    });

    var noteInput = UI.input({ value: d.note || '', placeholder: '可选，记一点点细节' });

    /* 配图：拍照 / 相册，最多 3 张，压缩后存进本地库 */
    var MAX_PHOTOS = 3;
    var photoStrip = U.el('div', { class: 'fish-photos hidden' });
    var galleryInput = U.el('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
    var cameraInput = U.el('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });

    function renderPhotoStrip() {
      photoStrip.innerHTML = '';
      photoStrip.classList.toggle('hidden', !photos.length);
      photos.forEach(function (p, i) {
        photoStrip.appendChild(U.el('div', { class: 'fish-photo' }, [
          U.el('img', { src: p, alt: '摸鱼配图', onclick: function () { UI.photoView(p, '摸鱼现场'); } }),
          U.el('button', {
            class: 'fish-photo-del', type: 'button', html: '&times;', title: '移除这张',
            onclick: function () { photos.splice(i, 1); renderPhotoStrip(); }
          })
        ]));
      });
      if (photos.length) {
        photoStrip.appendChild(U.el('span', { class: 'fish-photo-tip', text: '共 ' + photos.length + ' 张，已存进这台电脑' }));
      }
    }

    function addFiles(files) {
      files = Array.prototype.slice.call(files || []);
      if (!files.length) { return; }
      var room = MAX_PHOTOS - photos.length;
      if (room <= 0) { UI.toast('最多 ' + MAX_PHOTOS + ' 张图', 'warn'); return; }
      files = files.slice(0, room);
      Promise.all(files.map(function (f) { return U.compressImage(f, 1280, 0.75); }))
        .then(function (list) {
          photos = photos.concat(list);
          renderPhotoStrip();
          UI.toast('已加 ' + list.length + ' 张图');
        })
        .catch(function (e) { UI.toast(e.message, 'err'); });
    }

    galleryInput.addEventListener('change', function () { addFiles(galleryInput.files); galleryInput.value = ''; });
    cameraInput.addEventListener('change', function () { addFiles(cameraInput.files); cameraInput.value = ''; });
    renderPhotoStrip();

    var photoTools = U.el('div', { class: 'fish-photo-tools' }, [
      U.el('button', { class: 'fish-tool', type: 'button', html: '<span>📷</span>拍照', onclick: function () { cameraInput.click(); } }),
      U.el('button', { class: 'fish-tool', type: 'button', html: '<span>🖼️</span>相册', onclick: function () { galleryInput.click(); } }),
      U.el('span', { class: 'fish-tool-tip', text: '拍下桌面、奶茶、窗外的云都可以' })
    ]);

    var body = U.el('div', {}, [
      UI.field('日期', dateInput),
      UI.field('摸到了什么', eventInput, '一句话就行，越具体越可爱'),
      U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '属于哪种摸鱼' }), catRow]),
      U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '摸了多久' }), minInput, minRow]),
      U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '快乐值' }), joyRow]),
      UI.field('备注', noteInput),
      U.el('div', { class: 'field' }, [
        U.el('span', { class: 'field-label', text: '配张图（可选）' }),
        cameraInput, galleryInput, photoStrip, photoTools
      ])
    ]);

    UI.drawer({
      title: isEdit ? '修改这次摸鱼' : '记一次摸鱼',
      subtitle: '上班已经够辛苦了，快乐要留档',
      body: body,
      okText: isEdit ? '保存' : '收下这份快乐',
      onOk: function () {
        var event = eventInput.value.trim();
        if (!event) { throw new Error('写一下这次摸了什么鱼'); }
        var m = Number(minInput.value);
        if (!m || m <= 0 || m > 240) { throw new Error('时长填 1–240 分钟'); }
        return STORE.fishing.save({
          id: isEdit ? item.id : undefined,
          date: dateInput.value || HDCore.todayStr(),
          event: event,
          category: category,
          minutes: Math.round(m),
          joy: joy,
          note: noteInput.value.trim(),
          photos: photos.slice(),
          createdAt: isEdit ? item.createdAt : new Date().toISOString()
        }).then(function () {
          UI.toast(isEdit ? '已更新' : '已记下，快乐 +1');
          if (onSaved) { onSaved(); }
        });
      }
    });
  }

  M.fishing = {
    title: '摸鱼队长',
    icon: '🐟',
    render: function (el) {
      var today = HDCore.todayStr();
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var heroCard = UI.card('今天的摸鱼战绩');
      var quickCard = UI.card('一键摸鱼');
      var statCard = UI.card('摸鱼统计');
      var chartCard = UI.card('近 14 天摸鱼时长');
      var listCard = UI.card('摸鱼日记');
      var canvas = U.el('canvas', {});
      var statBox = U.el('div', { class: 'stat-grid' });
      var listBox = U.el('div', {});
      var heroBody = heroCard.body;

      // 一键摸鱼
      var quickRow = U.el('div', { class: 'fish-quick' });
      PRESETS.forEach(function (p) {
        quickRow.appendChild(U.el('button', {
          class: 'fish-chip',
          onclick: function () {
            openEditor({
              date: today, event: p.event, category: p.category,
              minutes: p.minutes, joy: p.joy
            }, refresh);
          }
        }, [
          U.el('span', { class: 'fc-ico', text: catIcon(p.category) }),
          U.el('span', { class: 'fc-name', text: p.event }),
          U.el('span', { class: 'fc-min', text: p.minutes + ' 分钟' })
        ]));
      });
      quickCard.body.appendChild(quickRow);
      quickCard.body.appendChild(U.el('p', { class: 'small', style: { marginTop: '10px' }, text: '点一个就直接填好，确认一下就好，不用打卡也不用写报告。' }));

      function refresh() {
        return STORE.fishing.all().then(function (all) {
          var st = HDCore.fishingStats(all, today);
          var lv = st.level;

          heroBody.innerHTML = '';
          var lvBox = U.el('div', { class: 'fish-level' }, [
            U.el('div', { class: 'fl-ico', text: lv.icon }),
            U.el('div', { class: 'fl-main' }, [
              U.el('div', { class: 'fl-name', text: lv.name }),
              U.el('div', { class: 'fl-sub', text: lv.nextAt
                ? ('累计 ' + lv.total + ' 分钟，再摸 ' + lv.remain + ' 分钟升级到「' + lv.nextName + '」')
                : ('累计 ' + lv.total + ' 分钟，已经是摸鱼界的传说') })
            ]),
            U.el('div', { class: 'fl-badge', text: 'Lv.' + (lv.index + 1) })
          ]);
          heroBody.appendChild(lvBox);
          heroBody.appendChild(U.el('div', { style: { marginTop: '10px' } }, [UI.progress(lv.total - (lv.at || 0), (lv.nextAt || lv.total || 1) - (lv.at || 0), '距离下一级')]));

          var grid = U.el('div', { class: 'stat-grid', style: { marginTop: '14px' } });
          grid.appendChild(UI.stat('今天摸了', st.todayCount + '<span class="unit">次</span>', st.todayMinutes + ' 分钟'));
          grid.appendChild(UI.stat('今天快乐值', st.todayJoy ? joyIcon(Math.round(st.todayJoy)) + ' ' + st.todayJoy : '—', st.todayJoy ? '平均' : '还没开始'));
          grid.appendChild(UI.stat('本周合计', st.weekMinutes + '<span class="unit">分钟</span>', st.weekCount + ' 次'));
          grid.appendChild(UI.stat('连续摸鱼', st.streak + '<span class="unit">天</span>', st.streak >= 3 ? '稳定发挥' : '今天也来一次'));
          heroBody.appendChild(grid);
          heroBody.appendChild(U.el('div', { style: { display: 'flex', gap: '10px', marginTop: '14px', flexWrap: 'wrap' } }, [
            U.el('button', { class: 'btn btn-primary', text: '＋ 记一次摸鱼', onclick: function () { openEditor(null, refresh); } }),
            U.el('button', { class: 'btn btn-ghost', text: '看摸鱼日记', onclick: function () { listCard.el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } })
          ]));

          statBox.innerHTML = '';
          statBox.appendChild(UI.stat('本月次数', st.monthCount + '<span class="unit">次</span>', ''));
          statBox.appendChild(UI.stat('本月时长', st.monthMinutes + '<span class="unit">分钟</span>', ''));
          statBox.appendChild(UI.stat('累计时长', st.totalMinutes + '<span class="unit">分钟</span>', '全部记录'));
          statBox.appendChild(UI.stat('最常摸', st.topCategory || '—', st.categories[st.topCategory] ? st.categories[st.topCategory] + ' 次' : ''));

          // 近 14 天
          var days = [];
          for (var i = 13; i >= 0; i--) {
            var d = HDCore.addDays(today, -i);
            var min = st.list.filter(function (r) { return r.date === d; })
              .reduce(function (t, r) { return t + (Number(r.minutes) || 0); }, 0);
            days.push({ label: i % 2 === 0 ? d.slice(8) : '', value: min });
          }
          UI.barChart(canvas, days, { height: 140, unit: '分钟', color: '#f08fae', emptyText: '还没有摸鱼记录，今天开始吧' });

          // 日记
          listBox.innerHTML = '';
          var sorted = all.slice().sort(function (a, b) {
            if (a.date === b.date) { return (b.createdAt || '') > (a.createdAt || '') ? 1 : -1; }
            return a.date < b.date ? 1 : -1;
          });
          if (!sorted.length) {
            listBox.appendChild(UI.empty({
              icon: '🐟', title: '还没有摸鱼日记',
              desc: '去接杯水、发会儿呆，都算今天的小确幸',
              actionText: '记第一次', onAction: function () { openEditor(null, refresh); }
            }));
            return;
          }
          sorted.slice(0, 30).forEach(function (r) {
            var main = U.el('div', { class: 'fish-main' }, [
              U.el('div', { class: 'fish-event', text: r.event }),
              U.el('div', { class: 'fish-meta', text: HDCore.relativeDay(r.date) + ' · ' + (r.category || '其他') + ' · ' + r.minutes + ' 分钟 · 快乐 ' + joyIcon(r.joy) + (r.note ? ' · ' + r.note : '') })
            ]);
            if (r.photos && r.photos.length) {
              main.appendChild(U.el('div', { class: 'fish-shots' }, r.photos.map(function (p, i) {
                return U.el('img', {
                  class: 'fish-shot', src: p, alt: '摸鱼配图 ' + (i + 1),
                  onclick: function () { UI.photoView(p, r.event); }
                });
              })));
            }
            listBox.appendChild(U.el('div', { class: 'fish-row' + (r.photos && r.photos.length ? ' has-photo' : '') }, [
              U.el('span', { class: 'fish-ico', text: catIcon(r.category) }),
              main,
              U.el('div', { class: 'fish-actions' }, [
                U.el('button', { class: 'btn-link', text: '编辑', onclick: function () { openEditor(r, refresh); } }),
                U.el('button', {
                  class: 'btn-link', style: { color: '#a94442', marginLeft: '8px' }, text: '删除',
                  onclick: function () {
                    UI.confirm({ title: '删掉这次摸鱼记录？', danger: true, okText: '删除' }).then(function (ok) {
                      if (ok) { STORE.fishing.remove(r.id).then(function () { UI.toast('已删除'); refresh(); }); }
                    });
                  }
                })
              ])
            ]));
          });
        });
      }

      statCard.body.appendChild(statBox);
      chartCard.body.appendChild(canvas);
      listCard.body.appendChild(listBox);

      wrap.appendChild(heroCard.el);
      wrap.appendChild(quickCard.el);
      wrap.appendChild(statCard.el);
      wrap.appendChild(chartCard.el);
      wrap.appendChild(listCard.el);
      return refresh();
    }
  };

  M.fishing.openEditor = openEditor;
})(window);
